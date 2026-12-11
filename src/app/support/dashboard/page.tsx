import { SupportDashboardScreen } from "@/components/screens/role-dashboard-screens";
import { RoleRouteGuard } from "@/components/layout/role-route-guard";

export default function Page() {
  return (
    <RoleRouteGuard allowedRoles={["support_agent"]}>
      <SupportDashboardScreen />
    </RoleRouteGuard>
  );
}
