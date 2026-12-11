"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { dashboardPathForRole } from "@/lib/roles";
import type { UserRole } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";

const ADMIN_WORKSPACE_ROLES: UserRole[] = [
  "super_admin",
  "organization_admin",
  "support_agent",
];

export function RoleRouteGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: import("react").ReactNode;
}) {
  const { user, hydrated } = useAuthStore();
  const router = useRouter();
  const allowed = Boolean(user && allowedRoles.includes(user.role));

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      router.replace(dashboardPathForRole(user.role));
    }
  }, [allowedRoles, hydrated, router, user]);

  if (!hydrated || !allowed) {
    return <Skeleton className="mx-auto mt-10 h-40 max-w-5xl" />;
  }
  return <>{children}</>;
}

export function AdminWorkspaceGuard({ children }: { children: import("react").ReactNode }) {
  return <RoleRouteGuard allowedRoles={ADMIN_WORKSPACE_ROLES}>{children}</RoleRouteGuard>;
}
