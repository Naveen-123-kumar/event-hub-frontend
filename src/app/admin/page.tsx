"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AdminDashboardScreen } from "@/components/screens/admin-screens";
import { useAuthStore } from "@/stores/auth-store";

export default function Page() {
  const { user, hydrated } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (hydrated && user?.role === "organization_admin") {
      router.replace("/organizationadmin");
    }
  }, [hydrated, router, user]);

  return <AdminDashboardScreen />;
}
