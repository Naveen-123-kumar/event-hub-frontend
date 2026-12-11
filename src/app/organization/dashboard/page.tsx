import { AdminDashboardScreen } from "@/components/screens/admin-screens";
import { RoleRouteGuard } from "@/components/layout/role-route-guard";

export default function Page() {
  return (
    <RoleRouteGuard allowedRoles={["organization_admin"]}>
      <AdminDashboardScreen />
    </RoleRouteGuard>
  );
}
