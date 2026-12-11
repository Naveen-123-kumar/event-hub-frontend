import { AdminOrganizationsScreen } from "@/components/screens/organization-screens";
import { AdminWorkspaceGuard } from "@/components/layout/role-route-guard";

export default function Page() {
  return <AdminWorkspaceGuard><AdminOrganizationsScreen /></AdminWorkspaceGuard>;
}
