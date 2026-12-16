import {
  getGoogleClientId,
  getGoogleClientSecret,
  getGoogleRedirectUri,
  GOOGLE_GBP_SCOPES,
} from "@/lib/google-reviews/config";

export class GoogleApiError extends Error {
  status: number;
  body: string;
  service: string;
  path: string;
  constructor(
    message: string,
    status: number,
    body: string,
    service = "",
    path = ""
  ) {
    super(message);
    this.status = status;
    this.body = body;
    this.service = service;
    this.path = path;
  }
}

function classifyGbpUrl(url: string): { service: string; path: string } {
  try {
    const u = new URL(url);
    const host = u.hostname;
    let service = host;
    if (host.includes("accountmanagement")) service = "Account Management";
    else if (host.includes("businessinformation")) service = "Business Information";
    else if (host.includes("businessprofilereviews")) service = "Business Profile Reviews";
    else if (host.includes("mybusiness.googleapis")) service = "Google My Business (legacy)";
    return { service, path: u.pathname };
  } catch {
    return { service: "GBP", path: "" };
  }
}

/** Human message for UI; never include tokens or full response bodies. */
export function formatGbpError(err: GoogleApiError): string {
  if (err.status === 429) {
    return (
      `Cuota GBP agotada o sin acceso aprobado (HTTP 429) en ${err.service || "GBP"}. ` +
      `OAuth puede estar OK, pero Google bloquea Account Management / Reviews hasta Basic API Access. ` +
      `Pedí acceso: https://developers.google.com/my-business/content/prereqs#request-access`
    );
  }
  if (err.status === 403) {
    return `Permiso denegado (HTTP 403) en ${err.service || "GBP"}. Revisá scopes business.manage y rol en Business Profile.`;
  }
  return `Error GBP ${err.status} en ${err.service || "API"}${err.path ? ` (${err.path})` : ""}`;
}

export function isQuotaOrAccessError(err: unknown): boolean {
  return err instanceof GoogleApiError && (err.status === 429 || err.status === 403);
}

export function oauthDialogUrl(state: string): string {
  const clientId = getGoogleClientId();
  if (!clientId) throw new Error("GOOGLE_CLIENT_ID ausente");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGoogleRedirectUri(),
    response_type: "code",
    scope: GOOGLE_GBP_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  id_token?: string;
};

async function postForm(url: string, body: Record<string, string>) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new GoogleApiError(`Google token error ${res.status}`, res.status, text);
  }
  return JSON.parse(text) as TokenResponse;
}

export async function exchangeCodeForTokens(code: string): Promise<TokenResponse> {
  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();
  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth no configurado");
  }
  return postForm("https://oauth2.googleapis.com/token", {
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: getGoogleRedirectUri(),
    grant_type: "authorization_code",
  });
}

export async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();
  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth no configurado");
  }
  return postForm("https://oauth2.googleapis.com/token", {
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<{
  id: string;
  email?: string;
  name?: string;
}> {
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new GoogleApiError(`userinfo ${res.status}`, res.status, text);
  }
  const data = JSON.parse(text) as { id: string; email?: string; name?: string };
  return data;
}

async function gbpGet<T>(url: string, accessToken: string): Promise<T> {
  const { service, path } = classifyGbpUrl(url);
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const text = await res.text();
  if (!res.ok) {
    // Soften: never retry from here; callers must not loop on 429.
    throw new GoogleApiError(
      formatGbpError(
        new GoogleApiError(`GBP GET ${res.status}`, res.status, text, service, path)
      ),
      res.status,
      text.slice(0, 500),
      service,
      path
    );
  }
  return (text ? JSON.parse(text) : {}) as T;
}

async function gbpPatch<T>(
  url: string,
  accessToken: string,
  body: unknown
): Promise<T> {
  const { service, path } = classifyGbpUrl(url);
  const res = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new GoogleApiError(
      formatGbpError(
        new GoogleApiError(`GBP PATCH ${res.status}`, res.status, text, service, path)
      ),
      res.status,
      text.slice(0, 500),
      service,
      path
    );
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export type GbpAccount = { name: string; accountName?: string; type?: string };
export type GbpLocation = {
  name: string;
  title?: string;
  storefrontAddress?: { addressLines?: string[]; locality?: string };
  metadata?: { placeId?: string };
};

export type GbpReview = {
  name: string;
  reviewId?: string;
  reviewer?: { displayName?: string; profilePhotoUri?: string; profilePhotoUrl?: string };
  /** v1alpha: integer 1–5; legacy v4 used ONE…FIVE enums */
  starRating?: string | number;
  comment?: string;
  createTime?: string;
  updateTime?: string;
  reviewReply?: { name?: string; comment?: string; updateTime?: string };
};

const STAR_MAP: Record<string, number> = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
};

export function starRatingToInt(raw?: string | number | null): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.min(5, Math.max(1, raw));
  if (!raw) return 0;
  const key = String(raw).toUpperCase();
  if (STAR_MAP[key]) return STAR_MAP[key];
  const n = Number(raw);
  return Number.isFinite(n) ? Math.min(5, Math.max(1, n)) : 0;
}

/**
 * Reviews API v1alpha parents are `locations/{locationId}` (no account prefix).
 * Business Information may return either form; normalize before reviews calls.
 */
export function toReviewsLocationParent(locationName: string): string {
  const raw = locationName.trim().replace(/^\/+/, "");
  const m = raw.match(/(locations\/[^/]+)/);
  if (m) return m[1];
  if (raw.startsWith("locations/")) return raw;
  return `locations/${raw}`;
}

/** Ensure review resource is `locations/.../reviews/...` (drop accounts/ if present). */
export function toReviewsReviewName(reviewName: string): string {
  const raw = reviewName.trim().replace(/^\/+/, "");
  const m = raw.match(/(locations\/[^/]+\/reviews\/[^/]+)/);
  if (m) return m[1];
  return raw;
}

export async function listAccounts(accessToken: string): Promise<GbpAccount[]> {
  const data = await gbpGet<{ accounts?: GbpAccount[] }>(
    "https://mybusinessaccountmanagement.googleapis.com/v1/accounts",
    accessToken
  );
  return data.accounts || [];
}

export async function listLocations(
  accessToken: string,
  accountName: string
): Promise<GbpLocation[]> {
  const parent = accountName.startsWith("accounts/")
    ? accountName
    : `accounts/${accountName}`;
  const params = new URLSearchParams({
    readMask: "name,title,storefrontAddress,metadata",
    pageSize: "100",
  });
  const data = await gbpGet<{ locations?: GbpLocation[] }>(
    `https://mybusinessbusinessinformation.googleapis.com/v1/${parent}/locations?${params}`,
    accessToken
  );
  return data.locations || [];
}

/**
 * Business Profile Reviews API (v1alpha) — list reviews for a location.
 * Does not use legacy mybusiness.googleapis.com/v4.
 */
export async function listReviews(
  accessToken: string,
  locationName: string
): Promise<GbpReview[]> {
  const parent = toReviewsLocationParent(locationName);
  const reviews: GbpReview[] = [];
  let pageToken: string | undefined;
  // Soften pagination: stop immediately on 429 (no aggressive retries).
  for (let page = 0; page < 20; page++) {
    const params = new URLSearchParams({
      pageSize: "50",
      orderBy: "updateTime desc",
    });
    if (pageToken) params.set("pageToken", pageToken);
    try {
      const data = await gbpGet<{
        reviews?: GbpReview[];
        nextPageToken?: string;
      }>(
        `https://businessprofilereviews.googleapis.com/v1alpha/${parent}/reviews?${params}`,
        accessToken
      );
      reviews.push(...(data.reviews || []));
      pageToken = data.nextPageToken || undefined;
      if (!pageToken) break;
    } catch (e) {
      if (e instanceof GoogleApiError && e.status === 429) {
        if (reviews.length) return reviews;
        throw e;
      }
      throw e;
    }
  }
  return reviews;
}

/**
 * Create/update owner reply via Reviews API v1alpha (PATCH …/reply).
 */
export async function putReviewReply(
  accessToken: string,
  reviewName: string,
  comment: string
): Promise<{ comment?: string; updateTime?: string; name?: string }> {
  const name = `${toReviewsReviewName(reviewName)}/reply`;
  return gbpPatch(
    `https://businessprofilereviews.googleapis.com/v1alpha/${name}`,
    accessToken,
    { comment }
  );
}

export function formatLocationAddress(loc: GbpLocation): string | null {
  const lines = loc.storefrontAddress?.addressLines || [];
  const locality = loc.storefrontAddress?.locality;
  const parts = [...lines, locality].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
