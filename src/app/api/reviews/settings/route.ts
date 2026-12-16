import { NextRequest, NextResponse } from "next/server";
import { runWithPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import {
  getConnectionStatus,
  setAutoReplyEnabled,
} from "@/lib/google-reviews/service";

export async function GET() {
  return runWithPrisma(async () => {
    const status = await getConnectionStatus();
    return NextResponse.json({
      autoReplyEnabled: status.autoReplyEnabled,
      lastAutoReplyAt: status.lastAutoReplyAt,
      connected: status.connected,
      mock: status.mock,
    });
  });
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  return runWithPrisma(async () => {
    const body = (await req.json()) as { autoReplyEnabled?: boolean };
    if (typeof body.autoReplyEnabled !== "boolean") {
      return NextResponse.json(
        { error: "autoReplyEnabled boolean requerido" },
        { status: 400 }
      );
    }
    try {
      const result = await setAutoReplyEnabled(body.autoReplyEnabled);
      return NextResponse.json({ ok: true, ...result });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error";
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  });
}
