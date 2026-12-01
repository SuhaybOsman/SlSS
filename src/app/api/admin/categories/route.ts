import { staffRoute, json } from "@/server/http/handler";
import { listCategories } from "@/server/services/admin";

/** GET /api/admin/categories → categories with keyword rules */
export const GET = staffRoute(async ({ actor }) => json({ categories: await listCategories(actor) }), {
  permission: "category.manage",
});
