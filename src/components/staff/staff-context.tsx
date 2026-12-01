"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useState } from "react";
import { ApiError, api } from "@/lib/api-client";

type Ctx = { csrf: string; userId: string; permissions: string[] };
const StaffContext = createContext<Ctx | null>(null);

export function StaffProvider({ value, children }: { value: Ctx; children: React.ReactNode }) {
  return <StaffContext value={value}>{children}</StaffContext>;
}

export function useStaff(): Ctx {
  const v = useContext(StaffContext);
  if (!v) throw new Error("useStaff outside StaffProvider");
  return v;
}

/** Mutation helper: sends the CSRF token, surfaces safe error messages, refreshes server data on success. */
export function useMutation() {
  const { csrf } = useStaff();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async <T,>(url: string, method: string, body?: unknown): Promise<T | null> => {
      setBusy(true);
      setError(null);
      try {
        const r = await api<T>(url, { method, body, csrf });
        router.refresh();
        return r;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          router.push("/staff/login");
          return null;
        }
        setError(e instanceof ApiError ? e.message : "Request failed");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [csrf, router],
  );
  return { run, busy, error, setError };
}
