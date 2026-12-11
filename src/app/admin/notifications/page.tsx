import { AdminNotificationsScreen } from "@/components/screens/admin-screens";
import { AdminWorkspaceGuard } from "@/components/layout/role-route-guard";

export default function Page() {
  return <AdminWorkspaceGuard><AdminNotificationsScreen /></AdminWorkspaceGuard>;
}
