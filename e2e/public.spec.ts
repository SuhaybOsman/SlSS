import { expect, test } from "@playwright/test";

test.describe("public site", () => {
  test("home page: security headers, concept notice, logos @mobile", async ({ page }) => {
    const res = await page.goto("/");
    const h = res!.headers();
    expect(h["content-security-policy"]).toContain("script-src 'self' 'nonce-");
    expect(h["content-security-policy"]).not.toContain("unsafe-inline' 'unsafe-eval");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["strict-transport-security"]).toContain("max-age=");
    expect(h["x-powered-by"]).toBeUndefined();
    await expect(page.getByRole("note")).toContainText("SLSS");
    await expect(page.locator('img[src*="police-jsl"]')).toHaveCount(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("language switch to English and back", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "so");
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Stop scams before they cost you");
    await page.getByRole("button", { name: "Soomaali" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "so");
  });

  test("citizen reports a scam, receives reference + PIN, then tracks it @mobile", async ({ page }) => {
    await page.context().addCookies([{ name: "lang", value: "en", url: "http://localhost:3100" }]);
    await page.goto("/report");
    await page
      .getByLabel("What happened?")
      .fill("A man called saying he sent me money by mistake and asked me to return it by ZAAD. My balance did not change.");
    await page.getByLabel("How was the money sent?").selectOption("zaad");
    await page.getByLabel("Amount lost").fill("40");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Scammer's phone number(s) 1").fill("063 5550101");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Your report has been received")).toBeVisible();
    const reference = (await page.getByTestId("reference").textContent())!.trim();
    const pin = (await page.getByTestId("pin").textContent())!.trim();
    expect(reference).toMatch(/^SLSS-\d{4}-[A-Z2-9]{6}$/);

    await page.goto("/track");
    await page.getByLabel("Reference number").fill(reference);
    await page.getByLabel("PIN").fill(pin);
    await page.getByRole("button", { name: "Show status" }).click();
    await expect(page.getByTestId("track-status")).toHaveText("Received: waiting for review");

    await page.goto("/track");
    await page.getByLabel("Reference number").fill(reference);
    await page.getByLabel("PIN").fill(pin === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: "Show status" }).click();
    await expect(page.getByText("Reference number or PIN is not correct.")).toBeVisible();
  });

  test("report form validates before moving on", async ({ page }) => {
    await page.context().addCookies([{ name: "lang", value: "en", url: "http://localhost:3100" }]);
    await page.goto("/report");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Please check this field.")).toBeVisible();
  });

  test("checker distinguishes verified, unknown and suspicious messages", async ({ page }) => {
    await page.context().addCookies([{ name: "lang", value: "en", url: "http://localhost:3100" }]);
    await page.goto("/check");
    await page.getByRole("textbox", { name: "Phone number" }).fill("+252 00 555 0101");
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByTestId("lookup-result")).toHaveAttribute("data-status", "verified_alert");

    await page.getByRole("textbox", { name: "Phone number" }).fill("063 4000000");
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByTestId("lookup-result")).toHaveAttribute("data-status", "none");
    await expect(page.getByText("does not prove it is safe")).toBeVisible();

    await page.getByRole("tab", { name: "Suspicious message" }).click();
    await page
      .getByLabel("Paste the message")
      .fill("URGENT: money was sent to you by mistake. Send it back now and tell me your PIN.");
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByTestId("message-level")).toContainText("looks like a scam");
  });

  test("alerts list and detail render published alerts only", async ({ page }) => {
    await page.goto("/alerts");
    await expect(page.locator('a[href^="/alerts/"]')).toHaveCount(3);
    expect((await page.goto("/alerts/otp-code-theft-calls"))!.status()).toBe(404);
  });
});
