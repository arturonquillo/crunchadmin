import { NextRequest, NextResponse } from "next/server";
import { runWithPrisma } from "@/lib/prisma";
import { getReviewsCronSecret } from "@/lib/google-reviews/config";
import { runAutoReplyJob } from "@/lib/google-reviews/service";

function authorized(req: NextRequest): boolean {
  const secret = getReviewsCronSecret();
  if (!secret) return false;
  const header = req.headers.get("authorization") || "";
  if (header === `Bearer ${secret}`) return true;
  const q = req.nextUrl.searchParams.get("secret");
  return q === secret;
}

/**
 * Hostinger cron (America/Maceio ~23:00):
 *   curl -X POST -H "Authorization: Bearer $REVIEWS_CRON_SECRET" \
 *     https://test2.lecrunch.com.br/api/reviews/cron/auto-reply
 */
export async function POST(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return runWithPrisma(async () => {
    const result = await runAutoReplyJob();
    return NextResponse.json({ ok: true, ...result });
  });
}

export async function GET(req: NextRequest) {
  return POST(req);
}
