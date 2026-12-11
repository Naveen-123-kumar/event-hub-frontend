import { AdminOrganizationEditScreen } from "@/components/screens/organization-screens";
import { AdminWorkspaceGuard } from "@/components/layout/role-route-guard";

export default async function Page({ params }: PageProps<"/admin/organizations/[id]">) {
  const { id } = await params;
  return <AdminWorkspaceGuard><AdminOrganizationEditScreen id={id} /></AdminWorkspaceGuard>;
}
