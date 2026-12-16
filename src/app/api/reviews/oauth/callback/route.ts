import { NextRequest, NextResponse } from "next/server";
import { runWithPrisma } from "@/lib/prisma";
import { getAppBaseUrl } from "@/lib/google-reviews/config";
import { connectWithOAuthCode } from "@/lib/google-reviews/service";
import { verifyGoogleOAuthState } from "@/lib/google-reviews/oauth-state";

export async function GET(req: NextRequest) {
  const base = getAppBaseUrl();
  const url = req.nextUrl;
  const err = url.searchParams.get("error");
  if (err) {
    return NextResponse.redirect(
      `${base}/reviews?error=${encodeURIComponent(err)}`
    );
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookie = req.cookies.get("crunchadmin_google_oauth")?.value || null;

  if (!code || !state || state !== cookie || !verifyGoogleOAuthState(state)) {
    return NextResponse.redirect(
      `${base}/reviews?error=${encodeURIComponent("OAuth state inválido")}`
    );
  }

  try {
    const result = await runWithPrisma(() => connectWithOAuthCode(code));
    const params = new URLSearchParams({ connected: "1" });
    if (result.gbpAccessBlocked) {
      params.set("gbp", "quota");
    }
    if (result.discoveryWarning) {
      params.set("warning", result.discoveryWarning.slice(0, 220));
    }
    const res = NextResponse.redirect(`${base}/reviews?${params.toString()}`);
    res.cookies.set("crunchadmin_google_oauth", "", { path: "/", maxAge: 0 });
    return res;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "OAuth falló";
    const res = NextResponse.redirect(
      `${base}/reviews?error=${encodeURIComponent(msg.slice(0, 220))}`
    );
    res.cookies.set("crunchadmin_google_oauth", "", { path: "/", maxAge: 0 });
    return res;
  }
}
