import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { checkUpload, sanitizeImage, sniffType, MAX_FILE_BYTES } from "@/server/security/upload";

const pad = (b: number[]) => Buffer.concat([Buffer.from(b), Buffer.alloc(32)]);

describe("upload signature checks", () => {
  it("detects allowed types by magic bytes", () => {
    expect(sniffType(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffType(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffType(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(8)]))).toBe(
      "image/webp",
    );
    expect(sniffType(Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n"))).toBe("application/pdf");
    expect(sniffType(pad([0x49, 0x44, 0x33, 0x04]))).toBe("audio/mpeg");
    expect(sniffType(pad([0x4f, 0x67, 0x67, 0x53]))).toBe("audio/ogg");
  });
  it("rejects executables, HTML and SVG even if renamed", () => {
    expect(checkUpload(pad([0x4d, 0x5a, 0x90, 0x00]))).toEqual({ ok: false, reason: "type_not_allowed" }); // PE/EXE
    expect(checkUpload(Buffer.from("<html><script>alert(1)</script></html>"))).toEqual({ ok: false, reason: "type_not_allowed" });
    expect(checkUpload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'))).toEqual({
      ok: false,
      reason: "type_not_allowed",
    });
    expect(checkUpload(pad([0x50, 0x4b, 0x03, 0x04]))).toEqual({ ok: false, reason: "type_not_allowed" }); // zip/docx
  });
  it("rejects PDFs with active content", () => {
    expect(checkUpload(Buffer.from("%PDF-1.7\n1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>"))).toEqual({
      ok: false,
      reason: "active_content",
    });
  });
  it("enforces size limits", () => {
    expect(checkUpload(Buffer.alloc(0))).toEqual({ ok: false, reason: "empty" });
    const big = Buffer.alloc(MAX_FILE_BYTES + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect(checkUpload(big)).toEqual({ ok: false, reason: "too_large" });
  });
  it("re-encodes images and strips EXIF metadata", async () => {
    const withExif = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#0a6638" } })
      .jpeg()
      .withExif({ IFD0: { Artist: "Victim Name", ImageDescription: "GPS home" } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const clean = await sanitizeImage(withExif, "image/jpeg");
    expect(clean).not.toBeNull();
    expect((await sharp(clean!).metadata()).exif).toBeUndefined();
  });
});
