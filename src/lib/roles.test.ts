import { describe, expect, it } from "vitest";
import { dashboardPathForRole } from "./roles";

describe("role dashboard routing", () => {
  it.each([
    ["super_admin", "/super-admin/dashboard"],
    ["organization_admin", "/organization/dashboard"],
    ["event_manager", "/event-manager/dashboard"],
    ["customer", "/customer/dashboard"],
    ["support_agent", "/support/dashboard"],
  ] as const)("routes %s to its dashboard", (role, path) => {
    expect(dashboardPathForRole(role)).toBe(path);
  });
});
