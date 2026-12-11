import { EventManagerRegistrationsScreen } from "@/components/screens/event-manager-workspace-screens";
import { RoleRouteGuard } from "@/components/layout/role-route-guard";

export default function Page() {
  return (
    <RoleRouteGuard allowedRoles={["event_manager"]}>
      <EventManagerRegistrationsScreen />
    </RoleRouteGuard>
  );
}
