import "server-only";

/**
 * Evidence upload checks. The browser-declared MIME type and file name are
 * never trusted: the type is decided from the file's own signature (magic
 * bytes) against a short allow-list.
 */
export const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "audio/mpeg",
  "audio/ogg",
  "audio/mp4",
] as const;
export type AllowedType = (typeof ALLOWED_TYPES)[number];

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES = 5;

const startsWith = (b: Buffer, sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v);

export function sniffType(b: Buffer): AllowedType | null {
  if (b.length < 12) return null;
  if (startsWith(b, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf"; // %PDF-
  if (startsWith(b, [0x49, 0x44, 0x33]) || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0)) return "audio/mpeg"; // ID3 or frame sync
  if (startsWith(b, [0x4f, 0x67, 0x67, 0x53])) return "audio/ogg"; // OggS
  if (startsWith(b, [0x66, 0x74, 0x79, 0x70], 4)) {
    const brand = b.subarray(8, 12).toString("latin1");
    if (["M4A ", "M4B ", "mp42", "isom"].includes(brand)) return "audio/mp4";
  }
  return null;
}

/**
 * Blocks PDFs that carry active content. This is a coarse pre-filter, not a
 * replacement for the antivirus scan or for opening PDFs in an isolated viewer.
 */
export function pdfHasActiveContent(b: Buffer): boolean {
  const s = b.toString("latin1");
  return /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA|RichMedia|XFA)\b/.test(s);
}

export type UploadCheck =
  { ok: true; type: AllowedType } | { ok: false; reason: "too_large" | "empty" | "type_not_allowed" | "active_content" };

export function checkUpload(b: Buffer): UploadCheck {
  if (b.length === 0) return { ok: false, reason: "empty" };
  if (b.length > MAX_FILE_BYTES) return { ok: false, reason: "too_large" };
  const type = sniffType(b);
  if (!type) return { ok: false, reason: "type_not_allowed" };
  if (type === "application/pdf" && pdfHasActiveContent(b)) return { ok: false, reason: "active_content" };
  return { ok: true, type };
}

/** Re-encode images: strips EXIF/GPS metadata and any trailing payload. */
export async function sanitizeImage(b: Buffer, type: AllowedType): Promise<Buffer | null> {
  if (!type.startsWith("image/")) return null;
  const sharp = (await import("sharp")).default;
  const img = sharp(b, { limitInputPixels: 40_000_000, failOn: "error" }).rotate();
  if (type === "image/png") return img.png().toBuffer();
  if (type === "image/webp") return img.webp({ quality: 90 }).toBuffer();
  return img.jpeg({ quality: 90 }).toBuffer();
}
