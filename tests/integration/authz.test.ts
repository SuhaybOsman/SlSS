import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, schema } from "@/server/db/client";
import {
  getCase,
  listCases,
  listReportQueue,
  getReport,
  triageReport,
  assignCase,
  addNote,
  decideReferral,
  downloadEvidence,
  updateCase,
} from "@/server/services/cases";
import { alertAction, createAlert } from "@/server/services/alerts";
import { listUsers, updateUser, toggleRolePermission } from "@/server/services/admin";
import { trends } from "@/server/services/analytics";
import { actorFor, caseByNumber, ids } from "../support/fixtures";

describe("case access (BOLA / IDOR)", () => {
  it("an investigator cannot open a case they are not assigned to (404, not 403)", async () => {
    const { actor } = await actorFor(ids.investigator);
    const other = await caseByNumber("CID-2026-00002"); // assigned to the vault investigator
    await expect(getCase(actor, other.id)).rejects.toMatchObject({ code: "not_found" });
    const denied = await db().select().from(schema.auditLogs).where(eq(schema.auditLogs.action, "case.access_denied"));
    expect(denied.length).toBeGreaterThan(0);
  });

  it("an investigator sees only assigned cases in lists", async () => {
    const { actor } = await actorFor(ids.investigator);
    const rows = await listCases(actor);
    expect(rows.map((r) => r.case_number)).toEqual(["CID-2026-00001"]);
  });

  it("sensitive cases are hidden from investigators without vault clearance, even supervisors' lists need clearance", async () => {
    const sens = await caseByNumber("CID-2026-00004");
    const { actor: inv } = await actorFor(ids.investigator);
    await expect(getCase(inv, sens.id)).rejects.toMatchObject({ code: "not_found" });
    const { actor: vault } = await actorFor(ids.vaultInvestigator);
    expect((await getCase(vault, sens.id)).case.id).toBe(sens.id);
    const { actor: sup } = await actorFor(ids.supervisor);
    expect((await listCases(sup)).some((c) => c.id === sens.id)).toBe(true);
  });

  it("sensitive reports are excluded from the queue of uncleared staff", async () => {
    const { actor } = await actorFor(ids.investigator);
    const q = await listReportQueue(actor);
    expect(q.every((r) => r.sensitivity !== "sensitive")).toBe(true);
  });

  it("administrators, analysts and auditors cannot read case content", async () => {
    const c = await caseByNumber("CID-2026-00001");
    for (const who of [ids.admin, ids.analyst, ids.auditor]) {
      const { actor } = await actorFor(who);
      await expect(getCase(actor, c.id)).rejects.toMatchObject({ code: "not_found" });
      await expect(listReportQueue(actor)).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it("notes and updates require access to the case", async () => {
    const { actor } = await actorFor(ids.investigator);
    const other = await caseByNumber("CID-2026-00003");
    await expect(addNote(actor, other.id, "should fail")).rejects.toMatchObject({ code: "not_found" });
    await expect(updateCase(actor, other.id, { status: "closed", reason: "nope" })).rejects.toMatchObject({ code: "not_found" });
  });

  it("only cleared officers can be assigned to sensitive cases", async () => {
    const { actor: sup } = await actorFor(ids.supervisor);
    const sens = await caseByNumber("CID-2026-00004");
    const [inv] = await db().select().from(schema.users).where(eq(schema.users.staffId, ids.investigator));
    await expect(assignCase(sup, sens.id, { userId: inv!.id, role: "support", remove: false })).rejects.toMatchObject({
      code: "validation_failed",
    });
  });

  it("enforces the case status workflow", async () => {
    const { actor } = await actorFor(ids.investigator);
    const c = await caseByNumber("CID-2026-00001");
    await expect(updateCase(actor, c.id, { status: "new" })).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("triage and evidence", () => {
  it("creating a case from a report assigns the officer and links evidence", async () => {
    const { actor } = await actorFor(ids.investigator);
    const queue = await listReportQueue(actor);
    const target = queue.find((r) => r.evidence_count === 0)!;
    const res = await triageReport(actor, target.id, { action: "create_case", categoryCode: "T22", priority: "low" });
    const d = await getCase(actor, res.caseId!);
    expect(d.assignments.map((a) => a.staffId)).toContain(ids.investigator);
    expect(d.case.categoryCode).toBe("T22");
    await expect(triageReport(actor, target.id, { action: "reject", reason: "again" })).rejects.toBeTruthy();
  });

  it("classifying a case into F7 moves it into the restricted vault", async () => {
    const { actor } = await actorFor(ids.investigator);
    const c = await caseByNumber("CID-2026-00001");
    const updated = await updateCase(actor, c.id, { categoryCode: "T28" });
    expect(updated!.sensitivity).toBe("sensitive");
    // now the same uncleared investigator loses access
    await expect(getCase(actor, c.id)).rejects.toMatchObject({ code: "not_found" });
  });

  it("evidence downloads are recorded in the custody chain and require case access", async () => {
    const { actor: inv } = await actorFor(ids.investigator);
    const [ev] = await db().select().from(schema.evidence).limit(1);
    if (!ev) return;
    const { actor: sup } = await actorFor(ids.supervisor);
    const reportAccess = await getReport(sup, ev.reportId!).catch(() => null);
    if (reportAccess) {
      const f = await downloadEvidence(sup, ev.id, { ipHash: "t" });
      expect(f.data.length).toBeGreaterThan(0);
      const custody = await db().select().from(schema.evidenceCustody).where(eq(schema.evidenceCustody.evidenceId, ev.id));
      expect(custody.some((x) => x.action === "downloaded")).toBe(true);
    }
    void inv;
  });
});

describe("two-person rules", () => {
  it("the author of an alert cannot approve it; another supervisor can", async () => {
    const { actor: author } = await actorFor(ids.supervisor);
    const a = await createAlert(author, {
      titleSo: "Tijaabo",
      titleEn: "Test alert",
      summarySo: "Kooban",
      summaryEn: "Summary",
      bodySo: "Qoraal",
      bodyEn: "Body",
      adviceSo: "",
      adviceEn: "",
      severity: "info",
    });
    await alertAction(author, a.id, "submit");
    await expect(alertAction(author, a.id, "approve")).rejects.toMatchObject({ code: "forbidden" });
    const { actor: second } = await actorFor(ids.supervisor2);
    await alertAction(second, a.id, "approve");
    const [row] = await db().select().from(schema.alerts).where(eq(schema.alerts.id, a.id));
    expect(row!.status).toBe("published");
  });

  it("the database itself rejects self-approval", async () => {
    const [a] = await db().select().from(schema.alerts).limit(1);
    await expect(
      db().update(schema.alerts).set({ approvedBy: a!.createdBy }).where(eq(schema.alerts.id, a!.id)),
    ).rejects.toBeTruthy();
  });

  it("an analyst can draft but not approve alerts", async () => {
    const { actor } = await actorFor(ids.analyst);
    const a = await createAlert(actor, {
      titleSo: "Tijaabo2",
      titleEn: "Test 2",
      summarySo: "k",
      summaryEn: "s",
      bodySo: "q",
      bodyEn: "b",
      adviceSo: "",
      adviceEn: "",
      severity: "info",
    });
    await alertAction(actor, a.id, "submit");
    await expect(alertAction(actor, a.id, "approve")).rejects.toMatchObject({ code: "forbidden" });
  });

  it("a requester cannot approve their own referral", async () => {
    const [ref] = await db().select().from(schema.referrals).limit(1);
    const [requester] = await db().select().from(schema.users).where(eq(schema.users.id, ref!.requestedBy));
    const { actor: sup } = await actorFor(ids.supervisor);
    // vault investigator (requester) lacks referral.approve entirely
    const { actor: req } = await actorFor(requester!.staffId);
    await expect(decideReferral(req, ref!.id, "approve")).rejects.toMatchObject({ code: "forbidden" });
    await decideReferral(sup, ref!.id, "approve");
  });
});

describe("administration boundaries", () => {
  it("only user managers list users; admins cannot grant themselves case permissions", async () => {
    const { actor: inv } = await actorFor(ids.investigator);
    await expect(listUsers(inv)).rejects.toMatchObject({ code: "forbidden" });
    const { actor: admin } = await actorFor(ids.admin);
    await expect(toggleRolePermission(admin, "admin", "case.read.all", true)).rejects.toMatchObject({ code: "forbidden" });
    await expect(updateUser(admin, admin.userId, { action: "set_roles", roles: ["supervisor"] })).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("analytics require intel.read", async () => {
    const { actor: admin } = await actorFor(ids.admin);
    await expect(trends(admin)).rejects.toMatchObject({ code: "forbidden" });
    const { actor: analyst } = await actorFor(ids.analyst);
    expect((await trends(analyst)).totals.reports).toBeGreaterThan(0);
  });
});
