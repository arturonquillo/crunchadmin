import { prisma } from "@/lib/prisma";
import {
  GBP_ACCESS_REQUEST_URL,
  GOOGLE_GBP_SCOPES,
  googleSetupHints,
  isGoogleConfigured,
} from "@/lib/google-reviews/config";
import {
  exchangeCodeForTokens,
  fetchGoogleUserInfo,
  formatGbpError,
  formatLocationAddress,
  GoogleApiError,
  isQuotaOrAccessError,
  listAccounts,
  listLocations,
  listReviews,
  putReviewReply,
  refreshAccessToken,
  starRatingToInt,
  toReviewsLocationParent,
} from "@/lib/google-reviews/client";
import {
  MOCK_LOCATIONS,
  MOCK_REVIEWS,
  mockConnectionIds,
} from "@/lib/google-reviews/mock-data";
import { suggestAutoReply, suggestReviewReplies } from "@/lib/google-reviews/suggest";
import type {
  GoogleLocationDto,
  GoogleReviewDto,
  ReviewStatus,
  ReviewsConnectionStatus,
  ReviewsListPayload,
} from "@/lib/google-reviews/types";

function mapLocation(l: {
  id: string;
  locationName: string;
  title: string;
  address: string | null;
  placeId: string | null;
  isSelected: boolean;
}): GoogleLocationDto {
  return {
    id: l.id,
    locationName: l.locationName,
    title: l.title,
    address: l.address,
    placeId: l.placeId,
    isSelected: l.isSelected,
  };
}

function parseDrafts(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json) as unknown;
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
    if (v && typeof v === "object" && Array.isArray((v as { drafts?: unknown }).drafts)) {
      return ((v as { drafts: unknown[] }).drafts).filter(
        (x): x is string => typeof x === "string"
      );
    }
  } catch {
    /* ignore */
  }
  return [];
}

function mapReview(
  r: {
    id: string;
    reviewName: string;
    reviewerName: string | null;
    starRating: number;
    comment: string | null;
    reviewCreateTime: Date | null;
    status: string;
    replyComment: string | null;
    replyUpdateTime: Date | null;
    draftsJson: string | null;
    selectedDraft: string | null;
    lastError: string | null;
    repliedVia: string | null;
  },
  locationTitle: string
): GoogleReviewDto {
  return {
    id: r.id,
    reviewName: r.reviewName,
    reviewerName: r.reviewerName,
    starRating: r.starRating,
    comment: r.comment,
    reviewCreateTime: r.reviewCreateTime?.toISOString() ?? null,
    status: r.status as ReviewStatus,
    replyComment: r.replyComment,
    replyUpdateTime: r.replyUpdateTime?.toISOString() ?? null,
    drafts: parseDrafts(r.draftsJson),
    selectedDraft: r.selectedDraft,
    lastError: r.lastError,
    repliedVia: r.repliedVia,
    locationTitle,
  };
}

export async function getConnectionStatus(): Promise<ReviewsConnectionStatus> {
  const configured = isGoogleConfigured();
  const conn = await prisma.googleConnection.findFirst({
    include: { locations: { orderBy: { title: "asc" } } },
  });
  if (!conn) {
    return {
      configured,
      connected: false,
      mock: false,
      googleEmail: null,
      googleName: null,
      scopes: null,
      autoReplyEnabled: false,
      lastAutoReplyAt: null,
      selectedLocation: null,
      locations: [],
      setupHints: configured ? [] : googleSetupHints(),
      gbpAccessBlocked: false,
      gbpAccessRequestUrl: GBP_ACCESS_REQUEST_URL,
      discoveryWarning: null,
    };
  }
  const locations = conn.locations.map(mapLocation);
  const noLocations = locations.length === 0 && !conn.isMock;
  return {
    configured,
    connected: true,
    mock: conn.isMock,
    googleEmail: conn.googleEmail,
    googleName: conn.googleName,
    scopes: conn.scopes,
    autoReplyEnabled: conn.autoReplyEnabled,
    lastAutoReplyAt: conn.lastAutoReplyAt?.toISOString() ?? null,
    selectedLocation: locations.find((l) => l.isSelected) || locations[0] || null,
    locations,
    setupHints: configured || conn.isMock ? [] : googleSetupHints(),
    // Heuristic: real OAuth with zero locations usually means discovery hit 429/403.
    gbpAccessBlocked: noLocations,
    gbpAccessRequestUrl: GBP_ACCESS_REQUEST_URL,
    discoveryWarning: noLocations
      ? "Cuenta Google conectada, pero no hay ubicaciones (suele ser cuota 0 / Basic API Access pendiente)."
      : null,
  };
}

async function requireConnection() {
  const conn = await prisma.googleConnection.findFirst({
    include: { locations: true },
  });
  if (!conn) throw new Error("Conectá Google Reviews primero");
  return conn;
}

async function getValidAccessToken(conn: {
  id: string;
  accessToken: string;
  refreshToken: string | null;
  tokenExpiresAt: Date | null;
  isMock: boolean;
}): Promise<string> {
  if (conn.isMock) return conn.accessToken;
  const expires = conn.tokenExpiresAt?.getTime() ?? 0;
  const soon = Date.now() + 60_000;
  if (expires > soon || !conn.refreshToken) return conn.accessToken;
  try {
    const refreshed = await refreshAccessToken(conn.refreshToken);
    const tokenExpiresAt =
      refreshed.expires_in != null
        ? new Date(Date.now() + refreshed.expires_in * 1000)
        : null;
    await prisma.googleConnection.update({
      where: { id: conn.id },
      data: {
        accessToken: refreshed.access_token,
        tokenExpiresAt,
        ...(refreshed.refresh_token
          ? { refreshToken: refreshed.refresh_token }
          : {}),
      },
    });
    return refreshed.access_token;
  } catch {
    return conn.accessToken;
  }
}

export type ConnectOAuthResult = {
  connectionId: string;
  locationsCount: number;
  discoveryWarning: string | null;
  gbpAccessBlocked: boolean;
};

/**
 * Persist OAuth tokens even if Account Management / locations return 429.
 * Previously a 429 on accounts.list aborted before saving → UI stuck on connect.
 */
export async function connectWithOAuthCode(code: string): Promise<ConnectOAuthResult> {
  if (!isGoogleConfigured()) {
    throw new Error("Google no configurado: faltan GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET");
  }
  const tokens = await exchangeCodeForTokens(code);
  const me = await fetchGoogleUserInfo(tokens.access_token);

  const locationsFlat: {
    locationName: string;
    title: string;
    address: string | null;
    placeId: string | null;
  }[] = [];
  let discoveryWarning: string | null = null;
  let gbpAccessBlocked = false;

  try {
    // Single pass, no retries — 429 means stop.
    const accounts = await listAccounts(tokens.access_token);
    for (const account of accounts.slice(0, 5)) {
      try {
        const locs = await listLocations(tokens.access_token, account.name);
        for (const loc of locs) {
          locationsFlat.push({
            locationName: toReviewsLocationParent(loc.name),
            title: loc.title || loc.name,
            address: formatLocationAddress(loc),
            placeId: loc.metadata?.placeId || null,
          });
        }
      } catch (e) {
        if (isQuotaOrAccessError(e)) {
          gbpAccessBlocked = true;
          discoveryWarning =
            e instanceof GoogleApiError
              ? formatGbpError(e)
              : "Cuota GBP al listar ubicaciones (429/403).";
          break;
        }
        throw e;
      }
    }
  } catch (e) {
    if (isQuotaOrAccessError(e)) {
      gbpAccessBlocked = true;
      discoveryWarning =
        e instanceof GoogleApiError
          ? formatGbpError(e)
          : "Cuota GBP al listar cuentas (429/403).";
    } else {
      throw e;
    }
  }

  await prisma.googleReview.deleteMany({});
  await prisma.googleLocation.deleteMany({});
  await prisma.googleConnection.deleteMany({});

  const expiresAt =
    tokens.expires_in != null
      ? new Date(Date.now() + tokens.expires_in * 1000)
      : null;

  const conn = await prisma.googleConnection.create({
    data: {
      googleUserId: me.id,
      googleEmail: me.email || null,
      googleName: me.name || null,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || null,
      tokenExpiresAt: expiresAt,
      scopes: tokens.scope || GOOGLE_GBP_SCOPES.join(" "),
      isMock: false,
      locations: {
        create: locationsFlat.map((l, i) => ({
          locationName: l.locationName,
          title: l.title,
          address: l.address,
          placeId: l.placeId,
          isSelected: i === 0,
        })),
      },
    },
    include: { locations: true },
  });

  if (gbpAccessBlocked && !discoveryWarning) {
    discoveryWarning =
      "Cuenta conectada sin ubicaciones — pedí Basic API Access (cuota 0 → 429).";
  }

  return {
    connectionId: conn.id,
    locationsCount: conn.locations.length,
    discoveryWarning,
    gbpAccessBlocked,
  };
}

/** Re-run account/location discovery for an existing real connection. */
export async function refreshLocationsDiscovery(): Promise<{
  locationsCount: number;
  discoveryWarning: string | null;
  gbpAccessBlocked: boolean;
}> {
  const conn = await requireConnection();
  if (conn.isMock) {
    return { locationsCount: conn.locations.length, discoveryWarning: null, gbpAccessBlocked: false };
  }
  const token = await getValidAccessToken(conn);
  const locationsFlat: {
    locationName: string;
    title: string;
    address: string | null;
    placeId: string | null;
  }[] = [];
  try {
    const accounts = await listAccounts(token);
    for (const account of accounts.slice(0, 5)) {
      const locs = await listLocations(token, account.name);
      for (const loc of locs) {
        locationsFlat.push({
          locationName: toReviewsLocationParent(loc.name),
          title: loc.title || loc.name,
          address: formatLocationAddress(loc),
          placeId: loc.metadata?.placeId || null,
        });
      }
    }
  } catch (e) {
    if (isQuotaOrAccessError(e)) {
      return {
        locationsCount: 0,
        gbpAccessBlocked: true,
        discoveryWarning:
          e instanceof GoogleApiError
            ? formatGbpError(e)
            : "Cuota GBP (429/403) al refrescar ubicaciones.",
      };
    }
    throw e;
  }

  await prisma.googleReview.deleteMany({});
  await prisma.googleLocation.deleteMany({ where: { connectionId: conn.id } });
  for (let i = 0; i < locationsFlat.length; i++) {
    const l = locationsFlat[i];
    await prisma.googleLocation.create({
      data: {
        connectionId: conn.id,
        locationName: l.locationName,
        title: l.title,
        address: l.address,
        placeId: l.placeId,
        isSelected: i === 0,
      },
    });
  }
  return {
    locationsCount: locationsFlat.length,
    discoveryWarning: null,
    gbpAccessBlocked: false,
  };
}

export async function connectMock() {
  const ids = mockConnectionIds();
  await prisma.googleReview.deleteMany({});
  await prisma.googleLocation.deleteMany({});
  await prisma.googleConnection.deleteMany({});

  const conn = await prisma.googleConnection.create({
    data: {
      googleUserId: ids.googleUserId,
      googleEmail: ids.googleEmail,
      googleName: ids.googleName,
      accessToken: ids.accessToken,
      refreshToken: ids.refreshToken,
      scopes: GOOGLE_GBP_SCOPES.join(" "),
      isMock: true,
      locations: {
        create: MOCK_LOCATIONS.map((l) => ({
          locationName: l.locationName,
          title: l.title,
          address: l.address,
          placeId: l.placeId,
          isSelected: l.isSelected,
        })),
      },
    },
    include: { locations: true },
  });

  const selected = conn.locations.find((l) => l.isSelected) || conn.locations[0];
  if (selected) {
    for (const seed of MOCK_REVIEWS) {
      const created = new Date(Date.now() - seed.daysAgo * 86400000);
      await prisma.googleReview.create({
        data: {
          locationId: selected.id,
          reviewName: seed.reviewName,
          reviewerName: seed.reviewerName,
          starRating: seed.starRating,
          comment: seed.comment,
          reviewCreateTime: created,
          status: seed.replyComment ? "REPLIED" : "UNREPLIED",
          replyComment: seed.replyComment || null,
          replyUpdateTime: seed.replyComment ? created : null,
          repliedVia: seed.replyComment ? "MANUAL" : null,
        },
      });
    }
  }
  return conn;
}

export async function disconnectGoogle() {
  await prisma.googleReview.deleteMany({});
  await prisma.googleLocation.deleteMany({});
  await prisma.googleConnection.deleteMany({});
}

export async function selectLocation(locationName: string) {
  const conn = await requireConnection();
  const target = await prisma.googleLocation.findFirst({
    where: { connectionId: conn.id, locationName },
  });
  if (!target) throw new Error("Ubicación no encontrada");
  await prisma.googleLocation.updateMany({
    where: { connectionId: conn.id },
    data: { isSelected: false },
  });
  await prisma.googleLocation.update({
    where: { id: target.id },
    data: { isSelected: true },
  });
  return mapLocation({ ...target, isSelected: true });
}

export async function setAutoReplyEnabled(enabled: boolean) {
  const conn = await requireConnection();
  const updated = await prisma.googleConnection.update({
    where: { id: conn.id },
    data: { autoReplyEnabled: enabled },
  });
  return { autoReplyEnabled: updated.autoReplyEnabled };
}

async function selectedLocationOrThrow() {
  const conn = await requireConnection();
  const loc =
    conn.locations.find((l) => l.isSelected) || conn.locations[0] || null;
  if (!loc) throw new Error("No hay ubicación Google seleccionada");
  return { conn, loc };
}

export async function syncReviews(): Promise<ReviewsListPayload> {
  let conn = await requireConnection();
  if (!conn.isMock && conn.locations.length === 0) {
    const discovery = await refreshLocationsDiscovery();
    if (discovery.gbpAccessBlocked) {
      throw new Error(
        discovery.discoveryWarning ||
          "Cuota GBP 429 — pedí Basic API Access antes de sincronizar."
      );
    }
    conn = await requireConnection();
  }
  const loc =
    conn.locations.find((l) => l.isSelected) || conn.locations[0] || null;
  if (!loc) throw new Error("No hay ubicación Google seleccionada");

  if (conn.isMock) {
    // Re-seed missing mock rows if wiped; otherwise return current list.
    const existing = await prisma.googleReview.count({ where: { locationId: loc.id } });
    if (existing === 0) {
      for (const seed of MOCK_REVIEWS) {
        const created = new Date(Date.now() - seed.daysAgo * 86400000);
        await prisma.googleReview.create({
          data: {
            locationId: loc.id,
            reviewName: seed.reviewName,
            reviewerName: seed.reviewerName,
            starRating: seed.starRating,
            comment: seed.comment,
            reviewCreateTime: created,
            status: seed.replyComment ? "REPLIED" : "UNREPLIED",
            replyComment: seed.replyComment || null,
            replyUpdateTime: seed.replyComment ? created : null,
            repliedVia: seed.replyComment ? "MANUAL" : null,
          },
        });
      }
    }
    return listReviewsCached();
  }

  const token = await getValidAccessToken(conn);
  const remote = await listReviews(token, loc.locationName);

  for (const rev of remote) {
    const stars = starRatingToInt(rev.starRating);
    const hasReply = Boolean(rev.reviewReply?.comment);
    const existing = await prisma.googleReview.findUnique({
      where: {
        locationId_reviewName: {
          locationId: loc.id,
          reviewName: rev.name,
        },
      },
    });

    const base = {
      reviewerName: rev.reviewer?.displayName || null,
      starRating: stars || 1,
      comment: rev.comment || null,
      reviewCreateTime: rev.createTime ? new Date(rev.createTime) : null,
      replyComment: rev.reviewReply?.comment || null,
      replyUpdateTime: rev.reviewReply?.updateTime
        ? new Date(rev.reviewReply.updateTime)
        : null,
    };

    if (!existing) {
      await prisma.googleReview.create({
        data: {
          locationId: loc.id,
          reviewName: rev.name,
          ...base,
          status: hasReply ? "REPLIED" : "UNREPLIED",
          repliedVia: hasReply ? "MANUAL" : null,
        },
      });
    } else {
      // Don't overwrite local DRAFTING/FAILED unless Google already has a reply.
      const nextStatus = hasReply
        ? "REPLIED"
        : existing.status === "REPLIED"
          ? "UNREPLIED"
          : existing.status;
      await prisma.googleReview.update({
        where: { id: existing.id },
        data: {
          ...base,
          status: nextStatus,
          ...(hasReply && !existing.repliedVia ? { repliedVia: "MANUAL" } : {}),
        },
      });
    }
  }

  return listReviewsCached();
}

export async function listReviewsCached(): Promise<ReviewsListPayload> {
  const { conn, loc } = await selectedLocationOrThrow();
  const rows = await prisma.googleReview.findMany({
    where: { locationId: loc.id },
    orderBy: [{ reviewCreateTime: "desc" }, { createdAt: "desc" }],
  });
  const reviews = rows.map((r) => mapReview(r, loc.title));
  return {
    locationName: loc.locationName,
    locationTitle: loc.title,
    mock: conn.isMock,
    reviews,
    unrepliedCount: reviews.filter((r) => r.status === "UNREPLIED" || r.status === "FAILED" || r.status === "DRAFTING").length,
  };
}

export async function generateDraftsForReview(reviewId: string) {
  const review = await prisma.googleReview.findUnique({
    where: { id: reviewId },
    include: { location: true },
  });
  if (!review) throw new Error("Reseña no encontrada");
  const drafts = await suggestReviewReplies({
    reviewerName: review.reviewerName,
    starRating: review.starRating,
    comment: review.comment,
    locationTitle: review.location.title,
    count: 3,
  });
  const updated = await prisma.googleReview.update({
    where: { id: review.id },
    data: {
      draftsJson: JSON.stringify({ drafts, generatedAt: new Date().toISOString() }),
      status: review.status === "REPLIED" ? review.status : "DRAFTING",
      selectedDraft: null,
      lastError: null,
    },
  });
  return mapReview(updated, review.location.title);
}

export async function publishReply(opts: {
  reviewId: string;
  draftIndex?: number;
  customText?: string;
  via?: "MANUAL" | "AUTO" | "HABLAR";
}) {
  const review = await prisma.googleReview.findUnique({
    where: { id: opts.reviewId },
    include: { location: { include: { connection: true } } },
  });
  if (!review) throw new Error("Reseña no encontrada");

  const drafts = parseDrafts(review.draftsJson);
  let comment = (opts.customText || "").trim();
  if (!comment && opts.draftIndex != null && drafts[opts.draftIndex]) {
    comment = drafts[opts.draftIndex];
  }
  if (!comment && review.selectedDraft) comment = review.selectedDraft;
  if (!comment) throw new Error("Elegí un borrador o escribí una respuesta");

  const conn = review.location.connection;
  const via = opts.via || "MANUAL";

  if (!conn.isMock) {
    try {
      const token = await getValidAccessToken(conn);
      const reply = await putReviewReply(token, review.reviewName, comment);
      const updated = await prisma.googleReview.update({
        where: { id: review.id },
        data: {
          status: "REPLIED",
          replyComment: reply.comment || comment,
          replyUpdateTime: reply.updateTime
            ? new Date(reply.updateTime)
            : new Date(),
          selectedDraft: comment,
          repliedVia: via,
          lastError: null,
        },
      });
      return mapReview(updated, review.location.title);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error al publicar";
      await prisma.googleReview.update({
        where: { id: review.id },
        data: { status: "FAILED", lastError: msg.slice(0, 400) },
      });
      throw e;
    }
  }

  const updated = await prisma.googleReview.update({
    where: { id: review.id },
    data: {
      status: "REPLIED",
      replyComment: comment,
      replyUpdateTime: new Date(),
      selectedDraft: comment,
      repliedVia: via,
      lastError: null,
    },
  });
  return mapReview(updated, review.location.title);
}

export async function skipReview(reviewId: string) {
  const review = await prisma.googleReview.update({
    where: { id: reviewId },
    data: { status: "SKIPPED" },
    include: { location: true },
  });
  return mapReview(review, review.location.title);
}

/**
 * End-of-day auto-reply for unanswered reviews (America/Maceio cron).
 * Varied humanized Portuguese replies — not a single template.
 */
export async function runAutoReplyJob(): Promise<{
  processed: number;
  replied: number;
  skipped: number;
  errors: string[];
  mock: boolean;
}> {
  const conn = await prisma.googleConnection.findFirst({
    include: { locations: true },
  });
  if (!conn) {
    return { processed: 0, replied: 0, skipped: 0, errors: ["Sin conexión Google"], mock: false };
  }
  if (!conn.autoReplyEnabled) {
    return {
      processed: 0,
      replied: 0,
      skipped: 0,
      errors: ["Auto-respuesta pausada"],
      mock: conn.isMock,
    };
  }

  const loc =
    conn.locations.find((l) => l.isSelected) || conn.locations[0] || null;
  if (!loc) {
    return {
      processed: 0,
      replied: 0,
      skipped: 0,
      errors: ["Sin ubicación"],
      mock: conn.isMock,
    };
  }

  // Refresh cache first when live.
  if (!conn.isMock) {
    try {
      await syncReviews();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "sync failed";
      return {
        processed: 0,
        replied: 0,
        skipped: 0,
        errors: [`Sync: ${msg}`],
        mock: false,
      };
    }
  }

  const pending = await prisma.googleReview.findMany({
    where: {
      locationId: loc.id,
      status: { in: ["UNREPLIED", "FAILED", "DRAFTING"] },
      replyComment: null,
    },
    orderBy: { reviewCreateTime: "asc" },
    take: 25,
  });

  let replied = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const rev of pending) {
    try {
      // Skip empty 3★ with no comment? Still reply briefly.
      const text = await suggestAutoReply({
        reviewerName: rev.reviewerName,
        starRating: rev.starRating,
        comment: rev.comment,
        locationTitle: loc.title,
      });
      await prisma.googleReview.update({
        where: { id: rev.id },
        data: {
          draftsJson: JSON.stringify({
            drafts: [text],
            generatedAt: new Date().toISOString(),
            source: "auto",
          }),
          selectedDraft: text,
        },
      });
      await publishReply({ reviewId: rev.id, customText: text, via: "AUTO" });
      replied += 1;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "error";
      errors.push(`${rev.id}: ${msg}`);
      skipped += 1;
    }
  }

  await prisma.googleConnection.update({
    where: { id: conn.id },
    data: { lastAutoReplyAt: new Date() },
  });

  return {
    processed: pending.length,
    replied,
    skipped,
    errors,
    mock: conn.isMock,
  };
}
