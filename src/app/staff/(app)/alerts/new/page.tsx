import { PageHeader } from "@/components/ui/page-header";
import { requireStaffPage } from "@/server/auth/guard";
import { db, schema } from "@/server/db/client";
import { AlertEditor } from "../alert-editor";

export const metadata = { title: "New alert" };

export default async function NewAlert() {
  await requireStaffPage("alert.draft");
  const categories = await db()
    .select({ code: schema.scamCategories.code, name: schema.scamCategories.nameEn })
    .from(schema.scamCategories)
    .orderBy(schema.scamCategories.code);
  return (
    <>
      <PageHeader
        title="New public alert"
        lead="Write in both Somali and English. Never include names, victim details or unverified accusations."
      />
      <AlertEditor categories={categories} />
    </>
  );
}
