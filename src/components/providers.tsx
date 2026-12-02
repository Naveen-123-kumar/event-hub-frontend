"use client";

import { useEffect } from "react";
import { tokenStore } from "@/lib/api/client";
import { apiClient } from "@/lib/http/axios-client";
import { useAuthStore } from "@/stores/auth-store";
import { Toaster } from "./ui/toast";

export function Providers({ children }: { children: import("react").ReactNode }) {
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    if (!tokenStore.getAccess()) {
      void apiClient.post("/auth/logout").catch(() => undefined);
      useAuthStore.setState({ user: null, hydrated: true });
      return;
    }
    hydrate();
  }, [hydrate]);

  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
