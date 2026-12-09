"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/stores/auth-store";
import { Toaster } from "./ui/toast";

export function Providers({ children }: { children: import("react").ReactNode }) {
  const hydrate = useAuthStore((s) => s.hydrate);
  const syncSessionState = useAuthStore((s) => s.syncSessionState);

  useEffect(() => {
    void hydrate();
    return syncSessionState();
  }, [hydrate, syncSessionState]);

  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
