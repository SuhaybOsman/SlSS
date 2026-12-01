import { publicRoute, json } from "@/server/http/handler";
import { publishedAlerts } from "@/server/services/lookup";

/** GET /api/public/alerts → published alerts (approved by two people) */
export const GET = publicRoute(async () => json({ alerts: await publishedAlerts(50) }));
