import { NextRequest, NextResponse } from "next/server";
import { runWithPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";
import {
  getConnectionStatus,
  selectLocation,
} from "@/lib/google-reviews/service";

export async function GET() {
  return runWithPrisma(async () => {
    const status = await getConnectionStatus();
    return NextResponse.json({
      locations: status.locations,
      selected: status.selectedLocation,
    });
  });
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  return runWithPrisma(async () => {
    const body = (await req.json()) as { locationName?: string };
    if (!body.locationName) {
      return NextResponse.json({ error: "locationName requerido" }, { status: 400 });
    }
    try {
      const selected = await selectLocation(body.locationName);
      return NextResponse.json({ ok: true, selected });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error";
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  });
}
