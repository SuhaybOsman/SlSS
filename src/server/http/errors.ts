export type ErrorCode =
  | "bad_request"
  | "validation_failed"
  | "unauthenticated"
  | "mfa_required"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "payload_too_large"
  | "unsupported_media_type"
  | "locked"
  | "internal";

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400,
  validation_failed: 422,
  unauthenticated: 401,
  mfa_required: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  payload_too_large: 413,
  unsupported_media_type: 415,
  locked: 423,
  internal: 500,
};

/** An error whose code and message are safe to show to the client. */
export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message?: string,
    public details?: unknown,
    public retryAfterSec?: number,
  ) {
    super(message ?? code);
  }
  get status(): number {
    return STATUS[this.code];
  }
}

export const notFound = () => new AppError("not_found", "Not found");
// Object-level denials return 404, not 403, so callers cannot probe which ids exist (BOLA/IDOR).
export const hiddenForbidden = () => new AppError("not_found", "Not found");
