import { publicRoute, json, validate } from "@/server/http/handler";
import { AppError } from "@/server/http/errors";
import { LIMITS } from "@/server/security/rate-limit";
import { MAX_FILES, MAX_FILE_BYTES } from "@/server/security/upload";
import { submitReport, type IncomingFile } from "@/server/services/reports";
import { reportInput } from "@/lib/validation";

/**
 * POST /api/public/reports — multipart/form-data
 *   payload: JSON (see reportInput) · files: up to 5 evidence files
 * Write-only: returns the reference number and PIN once; never reads cases back.
 */
export const POST = publicRoute(
  async ({ req, ipHash }) => {
    const ct = req.headers.get("content-type") ?? "";
    if (!ct.startsWith("multipart/form-data")) throw new AppError("unsupported_media_type", "Expected multipart/form-data");
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MAX_FILES * MAX_FILE_BYTES + 200_000) throw new AppError("payload_too_large");
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new AppError("bad_request", "Could not read the form");
    }
    const payload = form.get("payload");
    if (typeof payload !== "string" || payload.length > 64_000) throw new AppError("bad_request", "Missing payload");
    let raw: unknown;
    try {
      raw = JSON.parse(payload);
    } catch {
      throw new AppError("bad_request", "Invalid payload");
    }
    const input = validate(reportInput, raw);
    if (input.website) return json({ reference: "SLSS-0000-AAAAAA", pin: "000000" }, 201); // honeypot: pretend success

    const entries = form.getAll("files").filter((f): f is File => typeof f !== "string");
    if (entries.length > MAX_FILES) throw new AppError("validation_failed", `At most ${MAX_FILES} files`);
    const files: IncomingFile[] = [];
    for (const f of entries) {
      if (f.size > MAX_FILE_BYTES) throw new AppError("payload_too_large", "A file is larger than 10 MB");
      files.push({ name: f.name, data: Buffer.from(await f.arrayBuffer()) });
    }
    const result = await submitReport(input, files, { ipHash });
    return json(result, 201);
  },
  { limit: LIMITS.reportIp },
);
