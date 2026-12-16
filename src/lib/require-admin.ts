import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  adminAuthEnabled,
  readAdminSession,
  sameOriginMutation,
} from "@/lib/admin-session";

/**
 * Defense-in-depth for mutating (and sensitive) API handlers.
 * Returns a response to send when the caller must be blocked; otherwise null.
 *
 * When ADMIN_PASSWORD is unset, allows (local/dev and Hostinger until QR login lands).
 * When set, requires a valid admin cookie + same-origin for mutations.
 */
export async function requireAdmin(
  req: NextRequest,
  options: { mutate?: boolean } = { mutate: true }
): Promise<NextResponse | null> {
  if (!adminAuthEnabled()) {
    return null;
  }

  const session = await readAdminSession(req.cookies.get(ADMIN_COOKIE)?.value);
  if (!session.authenticated) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  if (options.mutate !== false && !sameOriginMutation(req)) {
    return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  }

  return null;
}
