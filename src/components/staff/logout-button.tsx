"use client";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { useStaff } from "./staff-context";

export function LogoutButton() {
  const { csrf } = useStaff();
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Sign out"
      onClick={async () => {
        await api("/api/auth/logout", { method: "POST", csrf }).catch(() => undefined);
        router.push("/staff/login");
      }}
    >
      <LogOut aria-hidden />
    </Button>
  );
}
