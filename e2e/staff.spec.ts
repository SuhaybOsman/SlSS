import { expect, test } from "@playwright/test";
import { staffLogin } from "./helpers";

test.describe("staff zone", () => {
  // staffLogin may wait up to 30 s for a fresh one-time code step.
  test.describe.configure({ timeout: 90_000 });
  test("unauthenticated access is refused", async ({ page, request }) => {
    await page.goto("/staff/cases");
    await expect(page).toHaveURL(/\/staff\/login$/);
    expect((await request.get("/api/staff/cases")).status()).toBe(401);
    expect((await request.get("/api/admin/users")).status()).toBe(401);
    const res = await page.goto("/staff/login");
    expect(res!.headers()["x-robots-tag"]).toContain("noindex");
  });

  test("wrong password shows a generic error", async ({ page }) => {
    await page.goto("/staff/login");
    await page.getByLabel("Staff ID").fill("JSL-CY-0388");
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Staff ID or password is incorrect")).toBeVisible();
  });

  test("supervisor signs in with 2-step verification and triages a report", async ({ page }) => {
    await staffLogin(page, "JSL-SP-0107");
    await expect(page.getByRole("heading", { name: /Welcome, Amina/ })).toBeVisible();
    const cookies = await page.context().cookies();
    const sid = cookies.find((c) => c.name.includes("slss_sid"))!;
    expect(sid.httpOnly).toBe(true);
    expect(sid.sameSite).toBe("Strict");
    expect(sid.name).toBe("__Host-slss_sid");

    await page.getByRole("link", { name: "Report queue" }).click();
    await expect(page.getByRole("heading", { name: "Report queue" })).toBeVisible();
    await page.locator('a[href^="/staff/reports/"]').filter({ hasText: "SLSS-2026-DEMX" }).nth(1).click();
    await expect(page.getByRole("heading", { name: "Account of events" })).toBeVisible();
    await page.getByRole("button", { name: "Apply" }).click();
    await page.waitForURL(/\/staff\/cases\//);
    await expect(page.getByRole("heading", { name: "Assigned officers" })).toBeVisible();
    await page.getByRole("textbox", { name: "New note" }).fill("E2E: reviewed and opened case.");
    await page.getByRole("button", { name: "Add note" }).click();
    await expect(page.getByText("E2E: reviewed and opened case.")).toBeVisible();
  });

  test("an investigator cannot open a case that is not assigned to them", async ({ page }) => {
    await staffLogin(page, "JSL-SP-0150");
    await page.goto("/staff/cases");
    const href = await page.locator('a[href^="/staff/cases/"]').filter({ hasText: "Fake overseas job" }).getAttribute("href");
    await page.context().clearCookies();
    await staffLogin(page, "JSL-CY-0388");
    const res = await page.goto(href!);
    expect(res!.status()).toBe(404);
    await expect(page.getByText("Fake overseas job")).toHaveCount(0);
  });

  test("admin sees system health but no case pages", async ({ page }) => {
    await staffLogin(page, "ADM-0001");
    await page.waitForURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "System health" })).toBeVisible();
    expect((await page.goto("/staff/cases"))!.status()).toBe(404);
    await page.goto("/admin/audit");
    await page.getByRole("button", { name: "Verify chain" }).click();
    await expect(page.getByText("Chain intact")).toBeVisible();
  });
});
