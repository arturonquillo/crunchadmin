import {
  getGoogleClientId,
  getGoogleClientSecret,
  getGoogleRedirectUri,
  GOOGLE_GBP_SCOPES,
} from "@/lib/google-reviews/config";

export class GoogleApiError extends Error {
  status: number;
  body: string;
  constructor(message: string, status: number, body: string) {
    super(message);
    this.status = status;
    this.body = body;
  }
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
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new GoogleApiError(`GBP GET ${res.status}`, res.status, text);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

async function gbpPut<T>(
  url: string,
  accessToken: string,
  body: unknown
): Promise<T> {
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new GoogleApiError(`GBP PUT ${res.status}`, res.status, text);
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
  reviewer?: { displayName?: string; profilePhotoUrl?: string };
  starRating?: string;
  comment?: string;
  createTime?: string;
  updateTime?: string;
  reviewReply?: { comment?: string; updateTime?: string };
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

export async function listReviews(
  accessToken: string,
  locationName: string
): Promise<GbpReview[]> {
  // Reviews still live on the legacy My Business v4 API.
  const data = await gbpGet<{ reviews?: GbpReview[] }>(
    `https://mybusiness.googleapis.com/v4/${locationName}/reviews`,
    accessToken
  );
  return data.reviews || [];
}

export async function putReviewReply(
  accessToken: string,
  reviewName: string,
  comment: string
): Promise<{ comment?: string; updateTime?: string }> {
  return gbpPut(
    `https://mybusiness.googleapis.com/v4/${reviewName}/reply`,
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
