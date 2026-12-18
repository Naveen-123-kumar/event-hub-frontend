"use client";

import { AdminShell } from "@/components/layout/admin-shell";
import { NotificationsScreen } from "@/components/screens/account-screens";
import { useAuthStore } from "@/stores/auth-store";

export default function Page() {
  const role = useAuthStore((state) => state.user?.role);
  if (role === "support_agent" || role === "organization_admin" || role === "event_manager" || role === "super_admin") {
    return <AdminShell><NotificationsScreen /></AdminShell>;
  }
  return <NotificationsScreen />;
}
