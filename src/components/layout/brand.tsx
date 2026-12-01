import Image from "next/image";
import Link from "next/link";

export function Brand({ href = "/", subtitle, compact }: { href?: string; subtitle?: string; compact?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2.5" aria-label="SLSS — Somaliland Scam Shield">
      <Image src="/brand/green-emblem.png" alt="" width={36} height={36} priority className="size-9 rounded-full" />
      <span className="leading-tight">
        <span className="block text-sm font-semibold tracking-tight text-ink">SLSS</span>
        <span className={compact ? "hidden text-[11px] text-muted sm:block" : "block text-[11px] text-muted"}>
          {subtitle ?? "Somaliland Scam Shield"}
        </span>
      </span>
    </Link>
  );
}
