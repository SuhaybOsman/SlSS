import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { AlertStatus } from "@/components/staff/status";
import { Callout } from "@/components/ui/callout";
import { requireStaffPage } from "@/server/auth/guard";
import { can } from "@/server/auth/rbac";
import { getAlertForStaff } from "@/server/services/alerts";
import { db, schema } from "@/server/db/client";
import { AlertEditor, AlertWorkflow } from "../alert-editor";

export default async function EditAlert({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaffPage(["alert.draft", "alert.approve"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const a = await getAlertForStaff(actor, id).catch(() => notFound());
  const categories = await db()
    .select({ code: schema.scamCategories.code, name: schema.scamCategories.nameEn })
    .from(schema.scamCategories)
    .orderBy(schema.scamCategories.code);
  const own = a.createdBy === actor.userId;
  return (
    <>
      <PageHeader
        title={a.titleEn}
        lead={
          <span className="flex items-center gap-2">
            <AlertStatus s={a.status} /> <span className="text-xs">/alerts/{a.slug}</span>
          </span>
        }
      />
      <AlertWorkflow
        id={a.id}
        status={a.status}
        canSubmit={can(actor, "alert.draft") && a.status === "draft"}
        canApprove={can(actor, "alert.approve") && a.status === "pending_approval" && !own}
        canRetract={can(actor, "alert.approve") && a.status === "published"}
      />
      {a.status === "pending_approval" && own ? (
        <Callout tone="info" className="my-4">
          Waiting for another approver. You cannot approve your own alert.
        </Callout>
      ) : null}
      {a.status !== "published" && a.status !== "retracted" && can(actor, "alert.draft") ? (
        <AlertEditor
          categories={categories}
          initial={{
            id: a.id,
            titleSo: a.titleSo,
            titleEn: a.titleEn,
            summarySo: a.summarySo,
            summaryEn: a.summaryEn,
            bodySo: a.bodySo,
            bodyEn: a.bodyEn,
            adviceSo: a.adviceSo,
            adviceEn: a.adviceEn,
            categoryCode: a.categoryCode ?? "",
            severity: a.severity,
          }}
        />
      ) : (
        <div className="grid gap-6 rounded-[var(--radius-card)] border border-line bg-surface p-5 text-sm md:grid-cols-2">
          <div>
            <h2 className="font-semibold">{a.titleSo}</h2>
            <p className="mt-2 text-muted">{a.summarySo}</p>
            <p className="mt-3 whitespace-pre-line">{a.bodySo}</p>
          </div>
          <div>
            <h2 className="font-semibold">{a.titleEn}</h2>
            <p className="mt-2 text-muted">{a.summaryEn}</p>
            <p className="mt-3 whitespace-pre-line">{a.bodyEn}</p>
          </div>
        </div>
      )}
    </>
  );
}
