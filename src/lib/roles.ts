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
  switch (role) {
    case "super_admin":
      return "/super-admin/dashboard";
    case "organization_admin":
      return "/organization/dashboard";
    case "event_manager":
      return "/event-manager/dashboard";
    case "support_agent":
      return "/support/dashboard";
    case "customer":
      return "/customer/dashboard";
    default:
      return "/login";
  }
}

export function dashboardLabelForRole(role: UserRole) {
  switch (role) {
    case "super_admin":
      return "Super Admin";
    case "organization_admin":
      return "Organization Admin";
    case "event_manager":
      return "Event Manager";
    case "support_agent":
      return "Support";
    case "customer":
      return "Customer";
  }
}

export function roleLabel(role: UserRole) {
  return role.replaceAll("_", " ");
}
