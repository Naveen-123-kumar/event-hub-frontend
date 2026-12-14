import { RoleRouteGuard } from "@/components/layout/role-route-guard";
import { CustomerTicketsScreen } from "@/components/screens/customer-support-screens";

export default function Page() {
  return (
    <RoleRouteGuard allowedRoles={["customer"]}>
      <CustomerTicketsScreen />
    </RoleRouteGuard>
  );
}
