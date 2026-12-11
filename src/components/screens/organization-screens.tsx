"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Form, Formik } from "formik";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/layout/admin-shell";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import {
  createOrganization,
  deleteOrganization,
  getOrganization,
  listOrganizations,
  updateOrganization,
  updateOrganizationStatus,
} from "@/lib/api/services";
import type { OrganizationRecord } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";
import { SearchInput } from "@/components/ui/search-input";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function AdminOrganizationsScreen() {
  const user = useAuthStore((s) => s.user);
  const [rows, setRows] = useState<OrganizationRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim());
  const requestId = useRef(0);
  const push = useToastStore((s) => s.push);
  const superAdmin = user?.role === "super_admin";

  const reload = useCallback(() => {
    const request = ++requestId.current;
    listOrganizations({ page, limit: 20, search: debouncedSearch })
      .then((result) => {
        if (request !== requestId.current) return;
        setRows(result.data);
        setTotalPages(result.pagination.pages);
        setError("");
      })
      .catch((err: unknown) => {
        if (request === requestId.current) setError(err instanceof Error ? err.message : "Could not load organizations");
      })
      .finally(() => {
        if (request === requestId.current) setLoading(false);
      });
  }, [debouncedSearch, page]);

  async function changeStatus(org: OrganizationRecord, status: OrganizationRecord["status"], label: string) {
    const reasonRequired = ["rejected", "suspended", "inactive"].includes(status);
    const reason = reasonRequired ? window.prompt(`Reason to ${label.toLowerCase()} ${org.name}?`) : undefined;
    if (reasonRequired && !reason?.trim()) return;
    try {
      await updateOrganizationStatus(org._id, status, reason?.trim());
      push({ title: `Organization ${label.toLowerCase()}`, description: org.name });
      setLoading(true);
      reload();
    } catch (err) {
      push({
        title: "Could not update organization",
        description: err instanceof Error ? err.message : "Try again",
        tone: "err",
      });
    }
  }

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Organizations</h1>
        {superAdmin ? (
          <Link href="/admin/organizations/new">
            <Button variant="accent">New organization</Button>
          </Link>
        ) : null}
      </div>
      <p className="mt-2 text-sm text-ink/55">
        A Super Admin creates an organization. Its admin, event managers, and events hang off that id.
      </p>
      <SearchInput
        className="mt-4"
        placeholder="Search organization name, slug, email, or phone"
        value={search}
        loading={loading || search.trim() !== debouncedSearch}
        onChange={(value) => {
          setPage(1);
          setLoading(true);
          setSearch(value);
        }}
      />
      {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
      <div className="mt-6 overflow-x-auto rounded-3xl border border-ink/8 bg-white/70">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-ink/45">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {!loading && rows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-ink/50" colSpan={4}>
                  {error ? "Organizations could not be loaded." : debouncedSearch ? "No organizations match your search." : "No organizations yet."}
                </td>
              </tr>
            ) : null}
            {rows.map((org) => (
              <tr key={org._id} className="border-t border-ink/8">
                <td className="px-4 py-3">{org.name}</td>
                <td className="px-4 py-3">{org.slug}</td>
                <td className="px-4 py-3">
                  <Badge tone={org.status === "active" ? "ok" : "warn"}>{org.status}</Badge>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex flex-wrap justify-end gap-2">
                    <Link href={`/admin/organizations/${org._id}`}>
                      <Button size="sm" variant="outline">
                        Edit
                      </Button>
                    </Link>
                    {superAdmin && org.status === "pending" ? (
                      <>
                        <Button size="sm" variant="accent" onClick={() => changeStatus(org, "active", "Approve")}>
                          Approve
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => changeStatus(org, "rejected", "Reject")}>
                          Reject
                        </Button>
                      </>
                    ) : null}
                    {superAdmin && org.status === "active" ? (
                      <>
                        <Button size="sm" variant="outline" onClick={() => changeStatus(org, "suspended", "Suspend")}>
                          Suspend
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => changeStatus(org, "inactive", "Deactivate")}>
                          Deactivate
                        </Button>
                      </>
                    ) : null}
                    {superAdmin && ["inactive", "rejected", "suspended"].includes(org.status) ? (
                      <Button size="sm" variant="accent" onClick={() => changeStatus(org, "active", "Activate")}>
                        Activate
                      </Button>
                    ) : null}
                    {superAdmin ? (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={async () => {
                          if (!window.confirm(`Delete ${org.name}?`)) return;
                          try {
                            await deleteOrganization(org._id);
                            push({ title: "Organization deleted", description: org.name });
                            setLoading(true);
                            reload();
                          } catch (err) {
                            push({
                              title: "Could not delete organization",
                              description: err instanceof Error ? err.message : "Try again",
                              tone: "err",
                            });
                          }
                        }}
                      >
                        Delete
                      </Button>
                    ) : null}
                  </div>
                  {totalPages > 1 ? (
                    <div className="mt-4 flex items-center justify-end gap-3 text-sm">
                      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
                      <span>Page {page} of {totalPages}</span>
                      <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

export function AdminOrganizationCreateScreen() {
  const router = useRouter();
  const push = useToastStore((s) => s.push);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">New organization</h1>
      <Formik
        initialValues={{ name: "", slug: "", description: "", email: "", phone: "" }}
        onSubmit={async (values, helpers) => {
          try {
            const created = await createOrganization({
              name: values.name.trim(),
              slug: values.slug.trim(),
              description: values.description.trim() || undefined,
              email: values.email.trim() || undefined,
              phone: values.phone.trim() || undefined,
            });
            push({ title: "Organization created", description: created.name });
            router.push("/admin/organizations");
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Could not create organization");
          } finally {
            helpers.setSubmitting(false);
          }
        }}
      >
        {({ values, handleChange, handleBlur, isSubmitting, status, setFieldValue }) => (
          <Form className="mt-6 grid max-w-xl gap-4">
            <Field label="Name">
              <Input
                name="name"
                value={values.name}
                onChange={(event) => {
                  handleChange(event);
                  setFieldValue("slug", slugify(event.target.value));
                }}
                onBlur={handleBlur}
                required
              />
            </Field>
            <Field label="Slug" hint="Lowercase letters, numbers, and hyphens.">
              <Input name="slug" value={values.slug} onChange={handleChange} onBlur={handleBlur} required />
            </Field>
            <Field label="Description">
              <Textarea name="description" value={values.description} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Email">
              <Input name="email" type="email" value={values.email} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Phone">
              <Input name="phone" value={values.phone} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            {status ? <p className="text-sm text-red-600">{status}</p> : null}
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Create organization"}
            </Button>
          </Form>
        )}
      </Formik>
    </AdminShell>
  );
}

export function AdminOrganizationEditScreen({ id }: { id: string }) {
  const router = useRouter();
  const push = useToastStore((s) => s.push);
  const [org, setOrg] = useState<OrganizationRecord | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getOrganization(id)
      .then(setOrg)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Organization not found"));
  }, [id]);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Edit organization</h1>
      {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
      {org ? (
        <Formik
          enableReinitialize
          initialValues={{
            name: org.name,
            slug: org.slug,
            description: org.description ?? "",
            email: org.email ?? "",
            phone: org.phone ?? "",
            logo: org.logo ?? "",
          }}
          onSubmit={async (values, helpers) => {
            try {
              await updateOrganization(id, {
                name: values.name.trim(),
                slug: values.slug.trim(),
                description: values.description.trim(),
                email: values.email.trim() || undefined,
                phone: values.phone.trim() || undefined,
                logo: values.logo.trim() || undefined,
              });
              push({ title: "Organization saved" });
              router.push("/admin/organizations");
            } catch (err) {
              helpers.setStatus(err instanceof Error ? err.message : "Could not save");
            } finally {
              helpers.setSubmitting(false);
            }
          }}
        >
          {({ values, handleChange, handleBlur, isSubmitting, status }) => (
            <Form className="mt-6 grid max-w-xl gap-4">
              <Field label="Name">
                <Input name="name" value={values.name} onChange={handleChange} onBlur={handleBlur} required />
              </Field>
              <Field label="Slug">
                <Input name="slug" value={values.slug} onChange={handleChange} onBlur={handleBlur} required />
              </Field>
              <Field label="Description">
                <Textarea name="description" value={values.description} onChange={handleChange} onBlur={handleBlur} />
              </Field>
              <Field label="Email">
                <Input name="email" type="email" value={values.email} onChange={handleChange} onBlur={handleBlur} />
              </Field>
              <Field label="Phone">
                <Input name="phone" value={values.phone} onChange={handleChange} onBlur={handleBlur} />
              </Field>
              <Field label="Logo URL">
                <Input name="logo" value={values.logo} onChange={handleChange} onBlur={handleBlur} />
              </Field>
              {status ? <p className="text-sm text-red-600">{status}</p> : null}
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving…" : "Save changes"}
              </Button>
            </Form>
          )}
        </Formik>
      ) : null}
      {!org && !error ? <Card className="mt-6 h-40 animate-pulse" /> : null}
    </AdminShell>
  );
}
