import { RoleRouteGuard } from "@/components/layout/role-route-guard";
import { CustomerSupportScreen } from "@/components/screens/customer-support-screens";

export default function Page() {
  return (
    <RoleRouteGuard allowedRoles={["customer"]}>
      <CustomerSupportScreen />
    </RoleRouteGuard>
  );
}
