"use client";

import { Form, Formik } from "formik";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/layout/admin-shell";
import { Button } from "@/components/ui/button";
import { Field, Input, PasswordInput, Select } from "@/components/ui/input";
import {
  assignUserRole,
  createOrganizationAdmin,
  createSupportAgent,
  deleteUserRequest,
  listOrganizations,
  listUsers,
  updateUserStatus,
  updateUserDetails,
} from "@/lib/api/services";
import { roleLabel } from "@/lib/roles";
import type { OrganizationRecord, UserRecord, UserRole } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";
import { SearchInput } from "@/components/ui/search-input";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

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
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebouncedValue(search.trim());
  const requestId = useRef(0);
  const superAdmin = actor?.role === "super_admin";

  const loadRecords = useCallback(
    () => Promise.all([listUsers(page, debouncedSearch), listOrganizations()]),
    [page, debouncedSearch],
  );

  const reload = useCallback(async () => {
    const request = ++requestId.current;
    try {
      const [usersResult, organizations] = await loadRecords();
      if (request !== requestId.current) return;
      setUsers(usersResult.data);
      setTotalPages(usersResult.pagination.pages);
      setOrgs(organizations);
      setError("");
    } catch (err) {
      if (request === requestId.current) {
        setError(err instanceof Error ? err.message : "Could not load users");
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [loadRecords]);

  useEffect(() => {
    const request = ++requestId.current;
    loadRecords()
      .then(([usersResult, organizations]) => {
        if (request !== requestId.current) return;
        setUsers(usersResult.data);
        setTotalPages(usersResult.pagination.pages);
        setOrgs(organizations);
        setError("");
      })
      .catch((err: unknown) => {
        if (request === requestId.current) {
          setError(err instanceof Error ? err.message : "Could not load users");
        }
      })
      .finally(() => {
        if (request === requestId.current) setLoading(false);
      });
    return () => {
      requestId.current += 1;
    };
  }, [loadRecords]);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Organization Admin</h1>
      <p className="mt-2 text-sm text-ink/55">
        Create an organization admin, then give other people the event manager or support agent role. They must sign in again before the new role applies.
      </p>
      {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
      <SearchInput
        className="mt-4"
        placeholder="Search users by name, email, or phone"
        value={search}
        loading={loading || search.trim() !== debouncedSearch}
        onChange={(value) => {
          setPage(1);
          setLoading(true);
          setSearch(value);
        }}
      />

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
                <PasswordInput name="password" value={values.password} onChange={handleChange} onBlur={handleBlur} required minLength={8} autoComplete="new-password" />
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

      {superAdmin ? (
        <Formik
          initialValues={{ name: "", email: "", phone: "", password: "", organizationId: "" }}
          onSubmit={async (values, helpers) => {
            try {
              await createSupportAgent({
                name: values.name.trim(),
                email: values.email.trim(),
                phone: values.phone.trim() || undefined,
                password: values.password,
                organizationId: values.organizationId,
              });
              helpers.resetForm();
              push({ title: "Support agent created", description: values.email });
              reload();
            } catch (err) {
              helpers.setStatus(err instanceof Error ? err.message : "Could not create support agent");
            } finally {
              helpers.setSubmitting(false);
            }
          }}
        >
          {({ values, handleChange, handleBlur, isSubmitting, status }) => (
            <Form className="mt-6 grid max-w-xl gap-4 rounded-3xl border border-ink/8 bg-white/70 p-5">
              <h2 className="font-display text-2xl">New support agent</h2>
              <Field label="Name">
                <Input name="name" value={values.name} onChange={handleChange} onBlur={handleBlur} required />
              </Field>
              <Field label="Email">
                <Input name="email" type="email" value={values.email} onChange={handleChange} onBlur={handleBlur} required />
              </Field>
              <Field label="Phone">
                <Input name="phone" value={values.phone} onChange={handleChange} onBlur={handleBlur} />
              </Field>
              <Field label="Password">
                <PasswordInput name="password" value={values.password} onChange={handleChange} onBlur={handleBlur} required minLength={8} autoComplete="new-password" />
              </Field>
              <Field label="Organization">
                <Select name="organizationId" value={values.organizationId} onChange={handleChange} required>
                  <option value="">Choose an organization</option>
                  {orgs.map((org) => (
                    <option key={org._id} value={org._id}>{org.name}</option>
                  ))}
                </Select>
              </Field>
              {status ? <p className="text-sm text-red-600">{status}</p> : null}
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Creating…" : "Create support agent"}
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
              <th className="px-4 py-3">Account</th>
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
                canManageStatus={superAdmin}
                onSaved={(title) => {
                  push({ title });
                  setLoading(true);
                  reload();
                }}
                onDeleted={() => {
                  push({ title: `${roleLabel(user.role)} deleted`, description: user.email });
                  if (users.length === 1 && page > 1) {
                    setLoading(true);
                    setPage((current) => current - 1);
                  } else {
                    setLoading(true);
                    reload();
                  }
                }}
                onError={(message) => push({ title: "Could not complete user action", description: message, tone: "err" })}
              />
            ))}
            {!loading && users.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-ink/55">
                {debouncedSearch ? "No users match your search." : "No users found."}
              </td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>
            Previous
          </Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>
            Next
          </Button>
        </div>
      ) : null}
    </AdminShell>
  );
}

function TeamRow({
  user,
  orgs,
  locked,
  canManageStatus,
  onSaved,
  onDeleted,
  onError,
}: {
  user: UserRecord;
  orgs: OrganizationRecord[];
  locked: boolean;
  canManageStatus: boolean;
  onSaved: (title: string) => void;
  onDeleted: () => void;
  onError: (message: string) => void;
}) {
  const [role, setRole] = useState(user.role);
  const [email, setEmail] = useState(user.email);
  const [organizationId, setOrganizationId] = useState(organizationIdOf(user.organizationId));
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const currentOrg = organizationNameOf(user.organizationId);

  return (
    <tr className="border-t border-ink/8">
      <td className="px-4 py-3">
        {editing ? (
          <Input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-label={`Email for ${user.email}`}
            required
          />
        ) : (
          user.email
        )}
      </td>
      <td className="px-4 py-3">
        {locked ? (
          roleLabel(user.role)
        ) : editing ? (
          <Select value={role} onChange={(event) => setRole(event.target.value as UserRole)} aria-label={`Role for ${user.email}`}>
            {assignableRoles.map((item) => (
              <option key={item} value={item}>
                {roleLabel(item)}
              </option>
            ))}
            {!assignableRoles.includes(user.role) ? <option value={user.role}>{roleLabel(user.role)}</option> : null}
          </Select>
        ) : (
          roleLabel(user.role)
        )}
      </td>
      <td className="px-4 py-3">
        {locked ? (
          currentOrg || "Platform"
        ) : editing ? (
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
        ) : (
          currentOrg || "No organization"
        )}
      </td>
      <td className="px-4 py-3">
        {user.accountStatus ?? "active"}
      </td>
      <td className="px-4 py-3 text-right">
        {locked ? null : (
          <div className="flex justify-end gap-2">
            {editing ? (
              <>
                <Button
                  size="sm"
                  disabled={saving}
                  onClick={async () => {
                    const normalizedEmail = email.trim();
                    if (!normalizedEmail) {
                      onError("Email is required.");
                      return;
                    }
                    setSaving(true);
                    try {
                      if (
                        normalizedEmail !== user.email ||
                        organizationId !== organizationIdOf(user.organizationId)
                      ) {
                        await updateUserDetails(user.id, {
                          ...(normalizedEmail !== user.email ? { email: normalizedEmail } : {}),
                          ...(organizationId !== organizationIdOf(user.organizationId)
                            ? { organizationId: organizationId || null }
                            : {}),
                        });
                      }
                      if (role !== user.role) await assignUserRole(user.id, role);
                      setEmail(normalizedEmail);
                      setEditing(false);
                      onSaved("User updated.");
                    } catch (error) {
                      onError(error instanceof Error ? error.message : "Try again");
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  {saving ? "Saving…" : "Save"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  onClick={() => {
                    setEmail(user.email);
                    setRole(user.role);
                    setOrganizationId(organizationIdOf(user.organizationId));
                    setEditing(false);
                  }}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEmail(user.email);
                    setRole(user.role);
                    setOrganizationId(organizationIdOf(user.organizationId));
                    setEditing(true);
                  }}
                >
                  Edit
                </Button>
                {canManageStatus ? <Button
                  size="sm"
                  variant={user.accountStatus === "blocked" ? "outline" : "danger"}
                  disabled={saving}
                  onClick={async () => {
                    const blocked = user.accountStatus !== "blocked";
                    const reason = blocked
                      ? window.prompt(`Reason for blocking ${user.email}? (at least 5 characters)`)
                      : undefined;
                    const trimmedReason = reason?.trim() ?? "";
                    if (blocked && !trimmedReason) return;
                    if (blocked && trimmedReason.length < 5) {
                      onError("Enter a reason of at least 5 characters to block this account.");
                      return;
                    }
                    setSaving(true);
                    try {
                      await updateUserStatus(user.id, {
                        accountStatus: blocked ? "blocked" : "active",
                        ...(blocked ? { reason: trimmedReason } : {}),
                      });
                      onSaved(blocked ? "User blocked and active sessions revoked." : "User unblocked.");
                    } catch (error) {
                      onError(error instanceof Error ? error.message : "Try again");
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  {user.accountStatus === "blocked" ? "Unblock" : "Block"}
                </Button> : null}
                {canManageStatus && (user.role === "organization_admin" || user.role === "customer") ? (
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={saving}
                    onClick={async () => {
                      const roleName = roleLabel(user.role);
                      if (!window.confirm(`Permanently delete ${roleName} ${user.email}? Their active sessions will be revoked.`)) {
                        return;
                      }
                      setSaving(true);
                      try {
                        await deleteUserRequest(user.id);
                        onDeleted();
                      } catch (error) {
                        onError(error instanceof Error ? error.message : "Could not delete user");
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    {saving ? "Working…" : "Delete"}
                  </Button>
                ) : null}
              </>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}
