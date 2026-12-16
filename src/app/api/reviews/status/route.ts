import { NextResponse } from "next/server";
import { runWithPrisma } from "@/lib/prisma";
import {
  getGoogleRedirectUri,
  isGoogleConfigured,
  GOOGLE_GBP_SCOPES,
} from "@/lib/google-reviews/config";
import { getConnectionStatus } from "@/lib/google-reviews/service";

export async function GET() {
  return runWithPrisma(async () => {
    const status = await getConnectionStatus();
    return NextResponse.json({
      ...status,
      scopesRequested: GOOGLE_GBP_SCOPES,
      redirectUri: getGoogleRedirectUri(),
      realOAuthAvailable: isGoogleConfigured(),
    });
  });
}
