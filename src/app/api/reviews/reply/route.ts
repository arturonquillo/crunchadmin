import { NextRequest, NextResponse } from "next/server";
import { runWithPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { publishReply, skipReview } from "@/lib/google-reviews/service";

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  return runWithPrisma(async () => {
    const body = (await req.json()) as {
      reviewId?: string;
      draftIndex?: number;
      customText?: string;
      action?: "publish" | "skip";
    };
    if (!body.reviewId) {
      return NextResponse.json({ error: "reviewId requerido" }, { status: 400 });
    }
    try {
      if (body.action === "skip") {
        const review = await skipReview(body.reviewId);
        return NextResponse.json({ ok: true, review });
      }
      const review = await publishReply({
        reviewId: body.reviewId,
        draftIndex: body.draftIndex,
        customText: body.customText,
        via: "MANUAL",
      });
      return NextResponse.json({ ok: true, review });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error al responder";
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  });
}
