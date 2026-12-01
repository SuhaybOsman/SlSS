"use client";
import { Download } from "lucide-react";

/** Plain link: the browser sends the session cookie; GET has no side effects other than the custody record. */
export function EvidenceDownload({ id }: { id: string }) {
  return (
    <a
      href={`/api/staff/evidence/${id}/download`}
      className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
      rel="noopener"
    >
      <Download aria-hidden className="size-3.5" /> Download
    </a>
  );
}
