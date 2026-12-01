import { describe, expect, it } from "vitest";
import { maskIdentifier, normalizeAccount, normalizePhone } from "@/lib/identifiers";

describe("phone normalisation", () => {
  it.each([
    ["063 4123456", "+252634123456"],
    ["0634-123-456", "+252634123456"],
    ["634123456", "+252634123456"],
    ["252634123456", "+252634123456"],
    ["00252634123456", "+252634123456"],
    ["+252 63 4123456", "+252634123456"],
    ["+254712345678", "+254712345678"],
  ])("%s → %s", (input, out) => expect(normalizePhone(input)).toBe(out));

  it.each(["", "abc", "+0123", "12", "+25263412345678901", "063<script>"])("rejects %s", (input) =>
    expect(normalizePhone(input)).toBeNull(),
  );
});

describe("account normalisation", () => {
  it("normalises wallet numbers as phones", () => expect(normalizeAccount("zaad", "063 4123456")).toBe("+252634123456"));
  it("normalises bank accounts", () => expect(normalizeAccount("bank", "so12 3456-7890")).toBe("SO1234567890"));
  it("rejects junk", () => expect(normalizeAccount("bank", "'; DROP TABLE")).toBeNull());
  it("masks for display", () => expect(maskIdentifier("+252634123456")).toBe("+252••••••456"));
});
