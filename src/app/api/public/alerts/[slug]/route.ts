import { publicRoute, json } from "@/server/http/handler";
import { notFound } from "@/server/http/errors";
import { publishedAlert } from "@/server/services/lookup";

/** GET /api/public/alerts/:slug */
export const GET = publicRoute<{ slug: string }>(async ({ params }) => {
  const a = await publishedAlert(params.slug);
  if (!a) throw notFound();
  return json({ alert: a });
});
