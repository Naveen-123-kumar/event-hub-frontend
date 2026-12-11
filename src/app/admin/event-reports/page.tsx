import { AdminEventReportsScreen } from "@/components/screens/platform-admin-screens";
import { AdminWorkspaceGuard } from "@/components/layout/role-route-guard";

export default function Page() {
  return <AdminWorkspaceGuard><AdminEventReportsScreen /></AdminWorkspaceGuard>;
}
