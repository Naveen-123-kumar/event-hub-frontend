import { CustomerSupportTicketDetailsScreen } from "@/components/screens/customer-support-screens";

export default async function Page({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const { ticketId } = await params;
  return <CustomerSupportTicketDetailsScreen ticketId={ticketId} />;
}
