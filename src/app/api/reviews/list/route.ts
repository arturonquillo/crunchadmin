import { NextResponse } from "next/server";
import { runWithPrisma } from "@/lib/prisma";
import { listReviewsCached } from "@/lib/google-reviews/service";

export async function GET() {
  return runWithPrisma(async () => {
    try {
      const data = await listReviewsCached();
      return NextResponse.json(data);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error";
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  });
}
