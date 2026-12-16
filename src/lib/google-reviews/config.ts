const DEFAULT_SCOPES = [
  "https://www.googleapis.com/auth/business.manage",
  "openid",
  "email",
  "profile",
] as const;

export const GOOGLE_GBP_SCOPES = DEFAULT_SCOPES;

/** Owner must request Basic API Access when GBP returns 429 / 0 QPM quota. */
export const GBP_ACCESS_REQUEST_URL =
  "https://developers.google.com/my-business/content/prereqs#request-access";

export function getGoogleClientId(): string | null {
  const v = process.env.GOOGLE_CLIENT_ID?.trim();
  return v || null;
}

export function getGoogleClientSecret(): string | null {
  const v = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return v || null;
}

export function getAppBaseUrl(): string {
  const raw =
    process.env.APP_BASE_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    "http://localhost:3000";
  return raw.replace(/\/$/, "");
}

export function getGoogleRedirectUri(): string {
  return `${getAppBaseUrl()}/api/reviews/oauth/callback`;
}

export function getGoogleOAuthStateSecret(): string {
  return (
    process.env.GOOGLE_OAUTH_STATE_SECRET?.trim() ||
    getGoogleClientSecret() ||
    "crunchadmin-dev-google-oauth-state"
  );
}

export function getReviewsCronSecret(): string | null {
  const v = process.env.REVIEWS_CRON_SECRET?.trim();
  return v || null;
}

/** Real OAuth only when both Client ID and Secret are present. Never invent them. */
export function isGoogleConfigured(): boolean {
  return Boolean(getGoogleClientId() && getGoogleClientSecret());
}

export function googleSetupHints(): string[] {
  const hints: string[] = [];
  if (!getGoogleClientId()) {
    hints.push("Falta GOOGLE_CLIENT_ID (Google Cloud Console → Credenciales OAuth).");
  }
  if (!getGoogleClientSecret()) {
    hints.push(
      "Falta GOOGLE_CLIENT_SECRET (Cursor Secrets / Hostinger .env — nunca en git)."
    );
  }
  hints.push(`Redirect URI a registrar: ${getGoogleRedirectUri()}`);
  hints.push(
    "También registrá https://lecrunch.com.br/api/reviews/oauth/callback y https://test2.lecrunch.com.br/api/reviews/oauth/callback si usás esos hosts."
  );
  hints.push(
    "Biblioteca (buscar EXACTO): «My Business Account Management API», «My Business Business Information API», «Business Profile Reviews API» (businessprofilereviews.googleapis.com / v1alpha). Ya no hace falta «Google My Business API» (legacy) para este módulo."
  );
  hints.push(
    `Scopes: ${GOOGLE_GBP_SCOPES.join(" ")}`
  );
  hints.push(
    "OAuth consent: External (o Internal si Workspace). Agregá el dueño como Test user mientras esté en Testing."
  );
  hints.push(
    "Auto-reply: definí REVIEWS_CRON_SECRET y un cron Hostinger ~23:00 America/Maceio → POST /api/reviews/cron/auto-reply."
  );
  return hints;
}
