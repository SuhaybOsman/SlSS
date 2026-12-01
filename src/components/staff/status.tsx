import { Badge, type Tone } from "@/components/ui/badge";

const CASE: Record<string, Tone> = {
  new: "info",
  assigned: "brand",
  investigating: "warn",
  awaiting_info: "neutral",
  referred: "info",
  closed: "neutral",
};
const PRIORITY: Record<string, Tone> = { low: "neutral", medium: "info", high: "warn", critical: "danger" };
const PUBLIC: Record<string, Tone> = { none: "neutral", reported: "warn", under_review: "warn", verified_alert: "danger" };
const SCAN: Record<string, Tone> = { clean: "ok", pending: "warn", infected: "danger", error: "danger", not_configured: "warn" };
const ALERT: Record<string, Tone> = { draft: "neutral", pending_approval: "warn", published: "ok", retracted: "neutral" };

const label = (s: string) => s.replace(/_/g, " ");

export const CaseStatus = ({ s }: { s: string }) => <Badge tone={CASE[s] ?? "neutral"}>{label(s)}</Badge>;
export const Priority = ({ p }: { p: string }) => <Badge tone={PRIORITY[p] ?? "neutral"}>{p}</Badge>;
export const PublicStatus = ({ s }: { s: string }) => (
  <Badge tone={PUBLIC[s] ?? "neutral"}>{s === "none" ? "not public" : label(s)}</Badge>
);
export const ScanStatus = ({ s }: { s: string }) => <Badge tone={SCAN[s] ?? "neutral"}>{label(s)}</Badge>;
export const AlertStatus = ({ s }: { s: string }) => <Badge tone={ALERT[s] ?? "neutral"}>{label(s)}</Badge>;
export const Sensitivity = ({ s }: { s: string }) =>
  s === "sensitive" ? (
    <Badge tone="danger">sensitive · restricted</Badge>
  ) : s === "restricted" ? (
    <Badge tone="warn">restricted</Badge>
  ) : null;
