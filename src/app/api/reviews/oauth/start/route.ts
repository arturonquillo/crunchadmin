import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { isGoogleConfigured } from "@/lib/google-reviews/config";
import { oauthDialogUrl } from "@/lib/google-reviews/client";
import { signGoogleOAuthState } from "@/lib/google-reviews/oauth-state";
import { requireAdmin } from "@/lib/require-admin";

export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req, { mutate: false });
  if (denied) return denied;

  if (!isGoogleConfigured()) {
    return NextResponse.json(
      {
        error:
          "Google no configurado. Definí GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET, o usá /api/reviews/mock/connect.",
      },
      { status: 400 }
    );
  }
  const nonce = randomBytes(16).toString("hex");
  const state = signGoogleOAuthState(nonce);
  const url = oauthDialogUrl(state);
  const res = NextResponse.redirect(url);
  res.cookies.set("crunchadmin_google_oauth", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
