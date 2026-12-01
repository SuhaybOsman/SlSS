import { publicRoute, json } from "@/server/http/handler";
import { publicTaxonomy } from "@/server/services/lookup";

/** GET /api/public/categories → scam families and active categories (public education data) */
export const GET = publicRoute(async () => json(await publicTaxonomy(), 200, { "Cache-Control": "public, max-age=300" }));
