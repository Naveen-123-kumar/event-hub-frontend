"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { dashboardPathForRole } from "@/lib/roles";
import { useAuthStore } from "@/stores/auth-store";

export default function Page() {
  const { user, hydrated } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    router.replace(dashboardPathForRole(user.role));
  }, [hydrated, router, user]);

  return <Skeleton className="mx-auto mt-10 h-40 max-w-5xl" />;
}
