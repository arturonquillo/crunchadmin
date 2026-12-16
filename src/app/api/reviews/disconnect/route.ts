import { NextRequest, NextResponse } from "next/server";
import { runWithPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import { disconnectGoogle } from "@/lib/google-reviews/service";

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  return runWithPrisma(async () => {
    await disconnectGoogle();
    return NextResponse.json({ ok: true });
  });
}
