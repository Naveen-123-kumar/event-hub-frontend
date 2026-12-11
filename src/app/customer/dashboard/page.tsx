import { CustomerDashboardScreen } from "@/components/screens/role-dashboard-screens";
import { RoleRouteGuard } from "@/components/layout/role-route-guard";

export default function Page() {
  return (
    <RoleRouteGuard allowedRoles={["customer"]}>
      <CustomerDashboardScreen />
    </RoleRouteGuard>
  );
}
