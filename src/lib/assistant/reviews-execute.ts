import { createPendingAction } from "@/lib/assistant/confirm-store";
import { logMutation } from "@/lib/assistant/mutation-log";
import {
  generateDraftsForReview,
  getConnectionStatus,
  listReviewsCached,
  publishReply,
  setAutoReplyEnabled,
  syncReviews,
} from "@/lib/google-reviews/service";

type ToolResult = {
  ok: boolean;
  needsConfirm?: boolean;
  confirmCode?: string;
  summary: string;
  data?: unknown;
};

export async function reviewsConnectionStatus(): Promise<ToolResult> {
  const s = await getConnectionStatus();
  if (!s.connected) {
    return {
      ok: true,
      summary: s.configured
        ? "Google OAuth configurado pero sin sesión. Pedile al dueño conectar en Reseñas / Avaliações."
        : `Sin GOOGLE_CLIENT_ID/SECRET. Puede usar mock desde /reviews. Hints: ${s.setupHints.slice(0, 2).join(" · ")}`,
      data: s,
    };
  }
  return {
    ok: true,
    summary: `Conectado${s.mock ? " (MOCK)" : ""} como ${
      s.googleEmail || s.googleName || "usuario Google"
    }. Local: ${s.selectedLocation?.title || "ninguno"}. Auto-respuesta: ${
      s.autoReplyEnabled ? "ON" : "OFF"
    }.`,
    data: s,
  };
}

export async function reviewsList(args: {
  onlyUnreplied?: boolean;
}): Promise<ToolResult> {
  try {
    const list = await listReviewsCached();
    const rows = args.onlyUnreplied
      ? list.reviews.filter(
          (r) =>
            r.status === "UNREPLIED" ||
            r.status === "DRAFTING" ||
            r.status === "FAILED"
        )
      : list.reviews;
    const lines = rows.slice(0, 20).map(
      (r) =>
        `- [${r.starRating}★] ${r.reviewerName || "anon"} · ${r.status} · ${
          (r.comment || "").slice(0, 80) || "(sin texto)"
        } · id=${r.id}`
    );
    return {
      ok: true,
      summary: `${list.mock ? "[MOCK] " : ""}${list.locationTitle}: ${rows.length} reseñas${
        args.onlyUnreplied ? " sin respuesta" : ""
      }.\n${lines.join("\n") || "(vacío)"}`,
      data: { ...list, reviews: rows },
    };
  } catch (e) {
    return {
      ok: false,
      summary: e instanceof Error ? e.message : "No pude listar reseñas",
    };
  }
}

export async function reviewsSync(): Promise<ToolResult> {
  try {
    const list = await syncReviews();
    const summary = `Sincronizadas ${list.reviews.length} reseñas (${list.unrepliedCount} sin respuesta) en ${list.locationTitle}.`;
    logMutation({ tool: "reviews_sync", ok: true, summary });
    return { ok: true, summary, data: list };
  } catch (e) {
    return {
      ok: false,
      summary: e instanceof Error ? e.message : "Sync falló",
    };
  }
}

export async function reviewsSuggestReply(args: {
  reviewId?: string;
}): Promise<ToolResult> {
  const id = String(args.reviewId || "").trim();
  if (!id) return { ok: false, summary: "Indicá reviewId (de reviews_list)." };
  try {
    const review = await generateDraftsForReview(id);
    const drafts = review.drafts
      .map((d, i) => `(${i}) ${d}`)
      .join("\n");
    return {
      ok: true,
      summary: `Borradores PT para ${review.reviewerName || "reseña"} (${review.starRating}★):\n${drafts}\nPara publicar: reviews_publish_reply con reviewId y draftIndex.`,
      data: review,
    };
  } catch (e) {
    return {
      ok: false,
      summary: e instanceof Error ? e.message : "No pude sugerir",
    };
  }
}

export async function reviewsPublishReply(args: {
  reviewId?: string;
  draftIndex?: number;
  customText?: string;
}): Promise<ToolResult> {
  const reviewId = String(args.reviewId || "").trim();
  if (!reviewId) return { ok: false, summary: "Indicá reviewId." };
  const draftIndex =
    args.draftIndex != null ? Number(args.draftIndex) : undefined;
  const customText =
    typeof args.customText === "string" ? args.customText : undefined;
  const pending = createPendingAction({
    kind: "reviews_publish_reply",
    summary: `Publicar respuesta Google a reseña ${reviewId}`,
    payload: { reviewId, draftIndex, customText },
  });
  return {
    ok: true,
    needsConfirm: true,
    confirmCode: pending.code,
    summary: `Para confirmar la publicación de la respuesta, respondé con: CONFIRMAR ${pending.code}`,
    data: { reviewId, draftIndex, customText },
  };
}

export async function confirmReviewsPublishReply(
  payload: Record<string, unknown>
): Promise<ToolResult> {
  const reviewId = String(payload.reviewId || "");
  const draftIndex =
    payload.draftIndex != null ? Number(payload.draftIndex) : undefined;
  const customText =
    typeof payload.customText === "string" ? payload.customText : undefined;
  const review = await publishReply({
    reviewId,
    draftIndex,
    customText,
    via: "HABLAR",
  });
  const summary = `Respondí en Google a ${review.reviewerName || "reseña"}: «${(
    review.replyComment || ""
  ).slice(0, 120)}»`;
  logMutation({ tool: "reviews_publish_reply:confirmed", ok: true, summary });
  return { ok: true, summary, data: review };
}

export async function reviewsSetAutoReply(args: {
  enabled?: boolean;
}): Promise<ToolResult> {
  if (typeof args.enabled !== "boolean") {
    return { ok: false, summary: "Indicá enabled: true|false." };
  }
  const pending = createPendingAction({
    kind: "reviews_set_auto_reply",
    summary: args.enabled
      ? "Activar auto-respuesta diaria de reseñas"
      : "Pausar auto-respuesta diaria de reseñas",
    payload: { enabled: args.enabled },
  });
  return {
    ok: true,
    needsConfirm: true,
    confirmCode: pending.code,
    summary: `Para confirmar, respondé con: CONFIRMAR ${pending.code}`,
  };
}

export async function confirmReviewsSetAutoReply(
  payload: Record<string, unknown>
): Promise<ToolResult> {
  const enabled = Boolean(payload.enabled);
  const result = await setAutoReplyEnabled(enabled);
  const summary = result.autoReplyEnabled
    ? "Auto-respuesta de reseñas ACTIVADA (fin de día America/Maceio vía cron)."
    : "Auto-respuesta de reseñas PAUSADA.";
  logMutation({ tool: "reviews_set_auto_reply:confirmed", ok: true, summary });
  return { ok: true, summary, data: result };
}
