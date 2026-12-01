import { describe, expect, it } from "vitest";
import {
  decryptField,
  encryptField,
  encryptBuffer,
  decryptBuffer,
  generatePin,
  generateReference,
  keyedHash,
  safeEqual,
} from "@/server/security/crypto";
import { passwordProblems } from "@/server/auth/password";
import { analyzeMessage } from "@/lib/message-signals";
import { canAccessCase } from "@/server/auth/rbac";
import type { Actor } from "@/server/auth/session";

describe("field encryption", () => {
  it("round-trips and never contains plaintext", () => {
    const c = encryptField("+252634123456", "reporter_contact");
    expect(c).not.toContain("634123456");
    expect(decryptField(c, "reporter_contact")).toBe("+252634123456");
  });
  it("uses a fresh IV each time", () => expect(encryptField("x")).not.toBe(encryptField("x")));
  it("fails on tampering or wrong context", () => {
    const c = encryptField("secret", "a");
    const parts = c.split(".");
    parts[4] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptField(parts.join("."), "a")).toThrow();
    expect(() => decryptField(c, "b")).toThrow();
  });
  it("binary round-trip", () => {
    const b = Buffer.from("evidence bytes");
    expect(decryptBuffer(encryptBuffer(b, "k"), "k").equals(b)).toBe(true);
  });
});

describe("identifiers and hashing", () => {
  it("reference and PIN formats", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateReference()).toMatch(/^SLSS-\d{4}-[A-HJ-NP-Z2-9]{6}$/);
      expect(generatePin()).toMatch(/^\d{6}$/);
    }
  });
  it("keyed hash is stable, purpose-bound and not the raw value", () => {
    expect(keyedHash("1.2.3.4", "ip")).toBe(keyedHash("1.2.3.4", "ip"));
    expect(keyedHash("1.2.3.4", "ip")).not.toBe(keyedHash("1.2.3.4", "lookup"));
    expect(keyedHash("1.2.3.4", "ip")).not.toContain("1.2.3.4");
  });
  it("constant-time compare", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("password policy", () => {
  it("requires length and rejects common or personal passwords", () => {
    expect(passwordProblems("short")).toContain("min_length");
    expect(passwordProblems("password123")).toContain("min_length");
    expect(passwordProblems("somaliland123")).toContain("common");
    expect(passwordProblems("hodan-likes-tea-2026", ["Hodan"])).toContain("contains_personal_info");
    expect(passwordProblems("correct horse battery staple")).toEqual([]);
  });
});

describe("message red flags", () => {
  it("flags a typical wrong-transfer + PIN scam", () => {
    const r = analyzeMessage("URGENT: $50 was sent to you by mistake. Send it back now and give me the PIN code.");
    expect(r.level).toBe("high");
    expect(r.signals).toEqual(expect.arrayContaining(["wrong_transfer", "asks_pin_or_code", "urgency"]));
  });
  it("flags Somali phrasing", () => {
    expect(analyzeMessage("Waxaad ku guulaysatay abaalmarin! Bixi kharash $20 si aad u hesho").signals).toEqual(
      expect.arrayContaining(["prize_or_windfall", "money_request"]),
    );
  });
  it("returns low for ordinary text", () => expect(analyzeMessage("See you at the market tomorrow afternoon").level).toBe("low"));
});

describe("object-level authorisation matrix", () => {
  const actor = (perms: string[]): Actor => ({
    sessionId: "s",
    userId: "u",
    staffId: "X",
    fullName: "X",
    mfaVerified: true,
    mfaEnabled: true,
    mustChangePassword: false,
    csrfToken: "c",
    roles: [],
    permissions: new Set(perms),
  });
  const inv = actor(["case.read.assigned"]);
  const vault = actor(["case.read.assigned", "case.read.sensitive"]);
  const sup = actor(["case.read.assigned", "case.read.all", "case.read.sensitive"]);
  const admin = actor(["user.manage", "audit.read"]);
  it.each([
    ["investigator, assigned, standard", inv, "standard", true, true],
    ["investigator, not assigned", inv, "standard", false, false],
    ["investigator, assigned, sensitive", inv, "sensitive", true, false],
    ["vault investigator, assigned, sensitive", vault, "sensitive", true, true],
    ["vault investigator, not assigned, sensitive", vault, "sensitive", false, false],
    ["supervisor, not assigned, sensitive", sup, "sensitive", false, true],
    ["admin never", admin, "standard", true, false],
  ] as const)("%s", (_n, a, s, assigned, expected) => {
    expect(canAccessCase(a, { sensitivity: s }, assigned)).toBe(expected);
  });
});
