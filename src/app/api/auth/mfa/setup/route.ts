import { staffRoute, json } from "@/server/http/handler";
import { beginMfaSetup } from "@/server/services/auth";

/** POST /api/auth/mfa/setup → { secret, qrSvg } (only inside the admin-opened enrolment window) */
export const POST = staffRoute(async ({ actor }) => json(await beginMfaSetup(actor)), { allowPendingMfa: true });
