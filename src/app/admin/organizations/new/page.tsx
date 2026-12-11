import { AdminOrganizationCreateScreen } from "@/components/screens/organization-screens";
import { AdminWorkspaceGuard } from "@/components/layout/role-route-guard";

export default function Page() {
  return <AdminWorkspaceGuard><AdminOrganizationCreateScreen /></AdminWorkspaceGuard>;
}
