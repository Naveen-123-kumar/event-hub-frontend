import { SupportTicketDetailsScreen } from "@/components/screens/platform-admin-screens";
import { AdminWorkspaceGuard } from "@/components/layout/role-route-guard";

export default async function Page({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const { ticketId } = await params;
  return (
    <AdminWorkspaceGuard>
      <SupportTicketDetailsScreen ticketId={ticketId} />
    </AdminWorkspaceGuard>
  );
}
