import { NextRequest, NextResponse } from "next/server";
import { runWithPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { syncReviews } from "@/lib/google-reviews/service";

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  return runWithPrisma(async () => {
    try {
      const data = await syncReviews();
      return NextResponse.json(data);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error al sincronizar";
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  });
}
