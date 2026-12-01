import type { Page } from "@playwright/test";
import { hotp } from "../src/server/auth/totp";

export const DEMO_PASSWORD = "Demo#2026-slss!";
const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"; // dev/test-only seed secret

let lastStep = 0;
export async function staffLogin(page: Page, staffId: string) {
  await page.goto("/staff/login");
  await page.getByLabel("Staff ID").fill(staffId);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/staff/mfa");
  // Each TOTP step can be used once per account; wait for a fresh step if needed.
  let step = Math.floor(Date.now() / 30000);
  if (step <= lastStep) {
    await page.waitForTimeout((30 - (Math.floor(Date.now() / 1000) % 30)) * 1000 + 500);
    step = Math.floor(Date.now() / 30000);
  }
  lastStep = step;
  await page.getByLabel("6-digit code").fill(hotp(SECRET, step));
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/staff/mfa") && !u.pathname.startsWith("/staff/login"));
}
