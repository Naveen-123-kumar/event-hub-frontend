import { AdminShell } from "@/components/layout/admin-shell";
import { RoleRouteGuard } from "@/components/layout/role-route-guard";
import { NotificationsScreen } from "@/components/screens/account-screens";

export default function Page() {
  return (
    <RoleRouteGuard allowedRoles={["event_manager"]}>
      <AdminShell><NotificationsScreen /></AdminShell>
    </RoleRouteGuard>
  );
}
