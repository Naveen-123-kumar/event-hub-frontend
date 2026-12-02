import { AdminOrganizationEditScreen } from "@/components/screens/organization-screens";

export default async function Page({ params }: PageProps<"/admin/organizations/[id]">) {
  const { id } = await params;
  return <AdminOrganizationEditScreen id={id} />;
}
