import { NextResponse } from "next/server";
import { staffRoute, enforce, validate } from "@/server/http/handler";
import { LIMITS } from "@/server/security/rate-limit";
import { downloadEvidence } from "@/server/services/cases";
import { uuid } from "@/lib/validation";

/**
 * GET /api/staff/evidence/:id/download → file as an attachment.
 * Recorded in the chain of custody; integrity re-verified on every download.
 */
export const GET = staffRoute<{ id: string }>(
  async ({ actor, params, ipHash }) => {
    await enforce(LIMITS.evidenceDownload(actor.userId));
    const f = await downloadEvidence(actor, validate(uuid, params.id), { ipHash });
    return new NextResponse(new Uint8Array(f.data), {
      headers: {
        "Content-Type": f.mimeType,
        "Content-Disposition": `attachment; filename="${f.filename}"`,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  },
  { permission: "evidence.download" },
);
