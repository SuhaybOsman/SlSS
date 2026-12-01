import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, hotp, verifyTotp } from "@/server/auth/totp";

// RFC 6238 Appendix B (SHA-1 seed "12345678901234567890"), truncated to 6 digits.
const SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("TOTP", () => {
  it("matches RFC 6238 test vectors", () => {
    expect(hotp(SECRET, Math.floor(59 / 30))).toBe("287082");
    expect(hotp(SECRET, Math.floor(1111111109 / 30))).toBe("081804");
    expect(hotp(SECRET, Math.floor(1234567890 / 30))).toBe("005924");
  });
  it("round-trips base32", () => {
    expect(base32Decode(SECRET).toString()).toBe("12345678901234567890");
  });
  it("accepts the current code and rejects replay of the same step", () => {
    const now = 1_700_000_000_000;
    const code = hotp(SECRET, Math.floor(now / 30000));
    const step = verifyTotp(SECRET, code, null, now);
    expect(step).not.toBeNull();
    expect(verifyTotp(SECRET, code, step, now)).toBeNull();
  });
  it("rejects malformed and wrong codes", () => {
    expect(verifyTotp(SECRET, "12345", null)).toBeNull();
    expect(verifyTotp(SECRET, "abcdef", null)).toBeNull();
    expect(verifyTotp(SECRET, "000000", null, 59_000)).toBeNull();
  });
});
