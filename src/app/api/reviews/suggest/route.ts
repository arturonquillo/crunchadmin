import { NextRequest, NextResponse } from "next/server";
import { runWithPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { generateDraftsForReview } from "@/lib/google-reviews/service";

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  return runWithPrisma(async () => {
    const body = (await req.json()) as { reviewId?: string };
    if (!body.reviewId) {
      return NextResponse.json({ error: "reviewId requerido" }, { status: 400 });
    }
    try {
      const review = await generateDraftsForReview(body.reviewId);
      return NextResponse.json({ ok: true, review });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error al sugerir";
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  });
}
