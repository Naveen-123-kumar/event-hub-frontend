"use client";

import { Form, Formik } from "formik";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/layout/admin-shell";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import {
  assignUserRole,
  createOrganizationAdmin,
  listOrganizations,
  listUsers,
  updateUserOrganization,
} from "@/lib/api/services";
import { roleLabel } from "@/lib/roles";
import type { OrganizationRecord, UserRecord, UserRole } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

const assignableRoles: UserRole[] = [
  "organization_admin",
  "event_manager",
  "support_agent",
  "customer",
];

function organizationIdOf(value: UserRecord["organizationId"]) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && "_id" in value) return String(value._id);
  return "";
}

function organizationNameOf(value: UserRecord["organizationId"]) {
  if (value && typeof value === "object" && "name" in value) return String(value.name);
  return "";
}

export function AdminTeamScreen() {
  const actor = useAuthStore((s) => s.user);
  const push = useToastStore((s) => s.push);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [orgs, setOrgs] = useState<OrganizationRecord[]>([]);
  const [error, setError] = useState("");
  const superAdmin = actor?.role === "super_admin";

  function reload() {
    listUsers(1)
      .then((res) => setUsers(res.data))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load users"));
    listOrganizations()
      .then(setOrgs)
      .catch(() => setOrgs([]));
  }

  useEffect(() => {
    reload();
  }, []);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Team</h1>
      <p className="mt-2 text-sm text-ink/55">
        Create an organization admin, then give other people the event manager or support agent role. They must sign in again before the new role applies.
      </p>
      {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}

      {superAdmin ? (
        <Formik
          initialValues={{ email: "", password: "", organizationId: "" }}
          onSubmit={async (values, helpers) => {
            try {
              await createOrganizationAdmin({
                email: values.email.trim(),
                password: values.password,
                organizationId: values.organizationId,
              });
              helpers.resetForm();
              push({ title: "Organization admin created", description: values.email });
              reload();
            } catch (err) {
              helpers.setStatus(err instanceof Error ? err.message : "Could not create admin");
            } finally {
              helpers.setSubmitting(false);
            }
          }}
        >
          {({ values, handleChange, handleBlur, isSubmitting, status }) => (
            <Form className="mt-6 grid max-w-xl gap-4 rounded-3xl border border-ink/8 bg-white/70 p-5">
              <h2 className="font-display text-2xl">New organization admin</h2>
              <Field label="Email">
                <Input name="email" type="email" value={values.email} onChange={handleChange} onBlur={handleBlur} required />
              </Field>
              <Field label="Password">
                <Input name="password" type="password" value={values.password} onChange={handleChange} onBlur={handleBlur} required minLength={8} />
              </Field>
              <Field label="Organization">
                <Select name="organizationId" value={values.organizationId} onChange={handleChange} required>
                  <option value="">Choose an organization</option>
                  {orgs.map((org) => (
                    <option key={org._id} value={org._id}>
                      {org.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {status ? <p className="text-sm text-red-600">{status}</p> : null}
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Creating…" : "Create admin"}
              </Button>
            </Form>
          )}
        </Formik>
      ) : null}

      <div className="mt-8 overflow-x-auto rounded-3xl border border-ink/8 bg-white/70">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-ink/45">
            <tr>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Organization</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <TeamRow
                key={user.id}
                user={user}
                orgs={orgs}
                locked={user.role === "super_admin"}
                onSaved={(title) => {
                  push({ title });
                  reload();
                }}
                onError={(message) => push({ title: "Could not update user", description: message, tone: "err" })}
              />
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

function TeamRow({
  user,
  orgs,
  locked,
  onSaved,
  onError,
}: {
  user: UserRecord;
  orgs: OrganizationRecord[];
  locked: boolean;
  onSaved: (title: string) => void;
  onError: (message: string) => void;
}) {
  const [role, setRole] = useState(user.role);
  const [organizationId, setOrganizationId] = useState(organizationIdOf(user.organizationId));
  const [saving, setSaving] = useState(false);
  const currentOrg = organizationNameOf(user.organizationId);

  return (
    <tr className="border-t border-ink/8">
      <td className="px-4 py-3">{user.email}</td>
      <td className="px-4 py-3">
        {locked ? (
          roleLabel(user.role)
        ) : (
          <Select value={role} onChange={(event) => setRole(event.target.value as UserRole)} aria-label={`Role for ${user.email}`}>
            {assignableRoles.map((item) => (
              <option key={item} value={item}>
                {roleLabel(item)}
              </option>
            ))}
            {!assignableRoles.includes(user.role) ? <option value={user.role}>{roleLabel(user.role)}</option> : null}
          </Select>
        )}
      </td>
      <td className="px-4 py-3">
        {locked ? (
          currentOrg || "Platform"
        ) : (
          <Select value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} aria-label={`Organization for ${user.email}`}>
            <option value="">No organization</option>
            {orgs.map((org) => (
              <option key={org._id} value={org._id}>
                {org.name}
              </option>
            ))}
            {organizationId && !orgs.some((org) => org._id === organizationId) ? (
              <option value={organizationId}>{currentOrg || organizationId}</option>
            ) : null}
          </Select>
        )}
      </td>
      <td className="px-4 py-3 text-right">
        {locked ? null : (
          <Button
            size="sm"
            variant="outline"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                if (role !== user.role) await assignUserRole(user.id, role);
                if (organizationId !== organizationIdOf(user.organizationId)) {
                  await updateUserOrganization(user.id, organizationId || null);
                }
                onSaved("User updated. They should sign in again.");
              } catch (error) {
                onError(error instanceof Error ? error.message : "Try again");
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        )}
      </td>
    </tr>
  );
}
