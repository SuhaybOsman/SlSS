import { describe, expect, it } from "vitest";
import { reportInput, trackInput, loginInput, alertInput } from "@/lib/validation";

const base = { description: "Someone called and asked me to send money back that never arrived.", consent: true };

describe("report validation", () => {
  it("accepts a minimal report and applies defaults", () => {
    const r = reportInput.parse(base);
    expect(r.paymentMethod).toBe("none");
    expect(r.phoneNumbers).toEqual([]);
  });
  it("requires consent", () => expect(reportInput.safeParse({ ...base, consent: false }).success).toBe(false));
  it("enforces description length", () => expect(reportInput.safeParse({ ...base, description: "short" }).success).toBe(false));
  it("strips control characters", () => {
    const r = reportInput.parse({ ...base, description: `${base.description}\u0000\u0007` });
    expect(r.description).toBe(base.description);
  });
  it("normalises phone numbers and rejects invalid ones", () => {
    expect(reportInput.parse({ ...base, phoneNumbers: ["063 4123456"] }).phoneNumbers).toEqual(["+252634123456"]);
    expect(reportInput.safeParse({ ...base, phoneNumbers: ["not a phone"] }).success).toBe(false);
  });
  it("limits identifiers to 5", () => {
    expect(reportInput.safeParse({ ...base, phoneNumbers: Array(6).fill("0634123456") }).success).toBe(false);
  });
  it("rejects future dates", () => expect(reportInput.safeParse({ ...base, incidentDate: "2099-01-01" }).success).toBe(false));
  it("requires a currency with an amount", () => {
    expect(reportInput.safeParse({ ...base, amountLost: 10 }).success).toBe(false);
    expect(reportInput.safeParse({ ...base, amountLost: 10, currency: "USD" }).success).toBe(true);
  });
  it("rejects unknown categories and payment methods", () => {
    expect(reportInput.safeParse({ ...base, categoryCode: "X1" }).success).toBe(false);
    expect(reportInput.safeParse({ ...base, paymentMethod: "paypal" }).success).toBe(false);
  });
  it("flags a filled honeypot", () => expect(reportInput.safeParse({ ...base, website: "http://spam" }).success).toBe(false));
});

describe("other inputs", () => {
  it("tracking reference format", () => {
    expect(trackInput.safeParse({ reference: "slss-2026-abcdef", pin: "123456" }).success).toBe(true);
    expect(trackInput.safeParse({ reference: "SLSS-2026-ABCDE0", pin: "123456" }).success).toBe(false);
    expect(trackInput.safeParse({ reference: "SLSS-2026-ABCDEF", pin: "12345" }).success).toBe(false);
  });
  it("staff id is upper-cased and restricted", () => {
    expect(loginInput.parse({ staffId: " jsl-cy-0412 ", password: "x" }).staffId).toBe("JSL-CY-0412");
    expect(loginInput.safeParse({ staffId: "admin' OR 1=1", password: "x" }).success).toBe(false);
  });
  it("alert text is bounded", () => {
    const a = { titleSo: "abc", titleEn: "abc", summarySo: "abc", summaryEn: "abc", bodySo: "abc", bodyEn: "x".repeat(8001) };
    expect(alertInput.safeParse(a).success).toBe(false);
  });
});
