"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type {
  GoogleReviewDto,
  ReviewsConnectionStatus,
  ReviewsListPayload,
} from "@/lib/google-reviews/types";

type StatusPayload = ReviewsConnectionStatus & {
  redirectUri?: string;
  realOAuthAvailable?: boolean;
  scopesRequested?: string[];
};

function Stars({ n }: { n: number }) {
  return (
    <span className="reviews-stars" aria-label={`${n}/5`}>
      {"★".repeat(Math.max(0, Math.min(5, n)))}
      <span className="reviews-stars-empty">{"★".repeat(Math.max(0, 5 - n))}</span>
    </span>
  );
}

export function ReviewsConsole() {
  const t = useTranslations("Reviews");
  const tc = useTranslations("Common");
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [list, setList] = useState<ReviewsListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "unreplied" | "replied">("unreplied");

  const loadStatus = useCallback(async () => {
    const res = await fetch("/api/reviews/status");
    const data = (await res.json()) as StatusPayload;
    setStatus(data);
    return data;
  }, []);

  const loadList = useCallback(async () => {
    const res = await fetch("/api/reviews/list");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || t("loadError"));
    setList(data as ReviewsListPayload);
  }, [t]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const st = await loadStatus();
      if (st.connected && st.locations.length > 0) await loadList();
      else setList(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("loadError"));
    } finally {
      setLoading(false);
    }
  }, [loadList, loadStatus, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    const warning = params.get("warning");
    const gbp = params.get("gbp");
    if (err) setError(err);
    else if (warning) setError(warning);
    else if (gbp === "quota") setError(t("quotaBlocked"));
  }, [t]);

  async function connectMock() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reviews/mock/connect", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("connectError"));
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("connectError"));
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!confirm(t("disconnectConfirm"))) return;
    setBusy(true);
    try {
      await fetch("/api/reviews/disconnect", { method: "POST" });
      setList(null);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function selectLocation(locationName: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/reviews/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locationName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("selectError"));
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("selectError"));
    } finally {
      setBusy(false);
    }
  }

  async function sync() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reviews/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("syncError"));
      setList(data as ReviewsListPayload);
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("syncError"));
    } finally {
      setBusy(false);
    }
  }

  async function toggleAutoReply(enabled: boolean) {
    setBusy(true);
    try {
      const res = await fetch("/api/reviews/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoReplyEnabled: enabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("settingsError"));
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("settingsError"));
    } finally {
      setBusy(false);
    }
  }

  async function suggest(reviewId: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reviews/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("suggestError"));
      const updated = data.review as GoogleReviewDto;
      setList((prev) =>
        prev
          ? {
              ...prev,
              reviews: prev.reviews.map((r) => (r.id === updated.id ? updated : r)),
            }
          : prev
      );
      setExpanded(reviewId);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("suggestError"));
    } finally {
      setBusy(false);
    }
  }

  async function publish(reviewId: string, draftIndex: number) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reviews/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, draftIndex, action: "publish" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("replyError"));
      const updated = data.review as GoogleReviewDto;
      setList((prev) =>
        prev
          ? {
              ...prev,
              reviews: prev.reviews.map((r) => (r.id === updated.id ? updated : r)),
              unrepliedCount: Math.max(
                0,
                (prev.unrepliedCount || 0) -
                  (updated.status === "REPLIED" ? 1 : 0)
              ),
            }
          : prev
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t("replyError"));
    } finally {
      setBusy(false);
    }
  }

  async function skip(reviewId: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/reviews/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, action: "skip" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("replyError"));
      const updated = data.review as GoogleReviewDto;
      setList((prev) =>
        prev
          ? {
              ...prev,
              reviews: prev.reviews.map((r) => (r.id === updated.id ? updated : r)),
            }
          : prev
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t("replyError"));
    } finally {
      setBusy(false);
    }
  }

  const filtered =
    list?.reviews.filter((r) => {
      if (filter === "unreplied") {
        return r.status === "UNREPLIED" || r.status === "DRAFTING" || r.status === "FAILED";
      }
      if (filter === "replied") return r.status === "REPLIED";
      return true;
    }) || [];

  return (
    <div className="page reviews-shell">
      <div className="page-head">
        <div>
          <h1 className="section-title">{t("title")}</h1>
          <p className="lede">{t("subtitle")}</p>
        </div>
      </div>

      {error && !(status?.connected && status?.gbpAccessBlocked) ? (
        <p className="form-error">{error}</p>
      ) : null}
      {loading ? <p className="ads-muted">{tc("loading")}</p> : null}

      {!loading && status && !status.connected ? (
        <section className="panel ads-connect">
          <h2>{t("connectTitle")}</h2>
          <p>{t("connectBody")}</p>
          {status.realOAuthAvailable ? (
            <a className="btn primary" href="/api/reviews/oauth/start">
              {t("connectGoogle")}
            </a>
          ) : (
            <p className="ads-muted">{t("oauthUnavailable")}</p>
          )}
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={() => void connectMock()}
          >
            {t("useMock")}
          </button>
          {status.redirectUri ? (
            <p className="ads-muted">
              {t("redirectUri")}: <code>{status.redirectUri}</code>
            </p>
          ) : null}
          {status.setupHints?.length ? (
            <ul className="ads-hints">
              {status.setupHints.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {!loading && status?.connected ? (
        <>
          {status.mock ? <p className="banner warn">{t("mockBanner")}</p> : null}
          {status.gbpAccessBlocked || !status.locations.length ? (
            <div className="banner warn reviews-quota-banner">
              <p>
                <strong>{t("connectedAs")}</strong>{" "}
                {status.googleEmail || status.googleName || "Google"}
              </p>
              <p>{status.discoveryWarning || error || t("quotaBlocked")}</p>
              <p>
                <a
                  href={
                    status.gbpAccessRequestUrl ||
                    "https://developers.google.com/my-business/content/prereqs#request-access"
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("requestAccess")}
                </a>
              </p>
            </div>
          ) : null}

          <section className="panel ads-toolbar-row">
            <label className="ads-field">
              <span>{t("location")}</span>
              <select
                value={status.selectedLocation?.locationName || ""}
                disabled={busy || !status.locations.length}
                onChange={(e) => void selectLocation(e.target.value)}
              >
                {!status.locations.length ? (
                  <option value="">{t("noLocations")}</option>
                ) : null}
                {status.locations.map((l) => (
                  <option key={l.locationName} value={l.locationName}>
                    {l.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="ads-toolbar-actions">
              <button
                type="button"
                className="btn ghost"
                disabled={busy}
                onClick={() => void sync()}
              >
                {t("sync")}
              </button>
              <button
                type="button"
                className="btn ghost"
                disabled={busy}
                onClick={() => void toggleAutoReply(!status.autoReplyEnabled)}
              >
                {status.autoReplyEnabled ? t("pauseAuto") : t("resumeAuto")}
              </button>
              <button
                type="button"
                className="btn ghost"
                disabled={busy}
                onClick={() => void disconnect()}
              >
                {t("disconnect")}
              </button>
            </div>
          </section>

          <p className="ads-muted">
            {t("autoReplyStatus")}:{" "}
            <strong>
              {status.autoReplyEnabled ? t("autoOn") : t("autoOff")}
            </strong>
            {status.lastAutoReplyAt
              ? ` · ${t("lastAuto")}: ${new Date(status.lastAutoReplyAt).toLocaleString()}`
              : null}
          </p>

          <div className="reviews-filters">
            {(
              [
                ["unreplied", t("filterUnreplied")],
                ["replied", t("filterReplied")],
                ["all", t("filterAll")],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`btn ghost ${filter === key ? "active" : ""}`}
                onClick={() => setFilter(key)}
              >
                {label}
                {key === "unreplied" && list
                  ? ` (${list.unrepliedCount})`
                  : ""}
              </button>
            ))}
          </div>

          <section className="panel">
            <h2 className="section-title">{t("listTitle")}</h2>
            {!filtered.length ? (
              <p className="ads-muted">{t("emptyList")}</p>
            ) : (
              <ul className="reviews-list">
                {filtered.map((r) => {
                  const open = expanded === r.id;
                  return (
                    <li key={r.id} className="reviews-item">
                      <div className="reviews-item-head">
                        <div className="reviews-item-main">
                          <strong>{r.reviewerName || t("anonymous")}</strong>
                          <Stars n={r.starRating} />
                          <span
                            className={`ads-pill ${
                              r.status === "REPLIED"
                                ? "on"
                                : r.status === "FAILED"
                                  ? "off"
                                  : ""
                            }`}
                          >
                            {r.status}
                          </span>
                        </div>
                        <div className="reviews-item-actions">
                          {r.status !== "REPLIED" ? (
                            <button
                              type="button"
                              className="btn primary"
                              disabled={busy}
                              onClick={() => void suggest(r.id)}
                            >
                              {t("suggest")}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn ghost"
                            onClick={() =>
                              setExpanded((cur) => (cur === r.id ? null : r.id))
                            }
                          >
                            {open ? "▾" : "▸"}
                          </button>
                        </div>
                      </div>
                      {r.comment ? <p className="reviews-comment">{r.comment}</p> : null}
                      {r.replyComment ? (
                        <p className="reviews-reply">
                          <span className="ads-muted">{t("yourReply")}: </span>
                          {r.replyComment}
                        </p>
                      ) : null}
                      {r.lastError ? (
                        <p className="form-error">{r.lastError}</p>
                      ) : null}
                      {open && r.drafts.length > 0 ? (
                        <ul className="reviews-drafts">
                          {r.drafts.map((d, i) => (
                            <li key={`${r.id}-d-${i}`}>
                              <p>{d}</p>
                              {r.status !== "REPLIED" ? (
                                <button
                                  type="button"
                                  className="btn primary"
                                  disabled={busy}
                                  onClick={() => void publish(r.id, i)}
                                >
                                  {t("acceptPost")}
                                </button>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {open && r.status !== "REPLIED" && r.status !== "SKIPPED" ? (
                        <button
                          type="button"
                          className="btn ghost"
                          disabled={busy}
                          onClick={() => void skip(r.id)}
                        >
                          {t("skip")}
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
