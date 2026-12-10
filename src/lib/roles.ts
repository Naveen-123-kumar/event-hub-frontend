import type { UserRole } from "./types";

export const ADMIN_ROLES: UserRole[] = [
  "super_admin",
  "organization_admin",
  "event_manager",
  "support_agent",
];

export function isAdminRole(role?: UserRole) {
  return !!role && ADMIN_ROLES.includes(role);
}

export function dashboardPathForRole(role?: UserRole) {
  if (role === "organization_admin") return "/organizationadmin";
  return isAdminRole(role) ? "/admin" : "/events";
}

export function roleLabel(role: UserRole) {
  return role.replaceAll("_", " ");
}
