"use client";

import { Form, Formik } from "formik";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/layout/admin-shell";
import { Button } from "@/components/ui/button";
import { Field, Input, PasswordInput } from "@/components/ui/input";
import {
  createEventManager,
  getEventManagerAssignments,
  listEventManagers,
  listOrganizationEventsForAssignment,
  updateEventManager,
  updateEventManagerAssignments,
  updateEventManagerStatus,
} from "@/lib/api/services";
import type { EventRecord, UserRecord } from "@/lib/types";
import { useToastStore } from "@/stores/toast-store";
import { SearchInput } from "@/components/ui/search-input";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

export function EventManagersScreen() {
  const [managers, setManagers] = useState<UserRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebouncedValue(search.trim());
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState("");
  const push = useToastStore((state) => state.push);

  useEffect(() => {
    let active = true;
    listEventManagers(page, debouncedSearch)
      .then((result) => {
        if (!active) return;
        setManagers(result.data);
        setTotalPages(result.pagination.pages);
        setError("");
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Could not load Event Managers");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, page]);

  async function reload() {
    setLoading(true);
    try {
      const result = await listEventManagers(page, debouncedSearch);
      setManagers(result.data);
      setTotalPages(result.pagination.pages);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load Event Managers");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Event Managers</h1>
          <p className="mt-2 text-sm text-ink/55">
            Manage your organization’s Event Manager accounts and event assignments.
          </p>
        </div>
        <Button variant="accent" onClick={() => setShowCreate((visible) => !visible)}>
          {showCreate ? "Close" : "Add Event Manager"}
        </Button>
      </div>
      <SearchInput
        className="mt-4"
        placeholder="Search Event Managers by name, email, or phone"
        value={search}
        loading={loading || search.trim() !== debouncedSearch}
        onChange={(value) => {
          setPage(1);
          setLoading(true);
          setSearch(value);
        }}
      />

      {showCreate ? (
        <Formik
          initialValues={{ name: "", email: "", phone: "", password: "" }}
          onSubmit={async (values, helpers) => {
            try {
              await createEventManager({
                name: values.name.trim(),
                email: values.email.trim(),
                phone: values.phone.trim() || undefined,
                password: values.password,
              });
              helpers.resetForm();
              setShowCreate(false);
              push({ title: "Event Manager created", description: values.email });
              await reload();
            } catch (submitError) {
              helpers.setStatus(
                submitError instanceof Error ? submitError.message : "Could not create Event Manager",
              );
            } finally {
              helpers.setSubmitting(false);
            }
          }}
        >
          {({ values, handleChange, handleBlur, isSubmitting, status }) => (
            <Form className="mt-6 grid max-w-2xl gap-4 rounded-3xl border border-ink/8 bg-white/70 p-5 sm:grid-cols-2">
              <h2 className="font-display text-2xl sm:col-span-2">New Event Manager</h2>
              <Field label="Name">
                <Input name="name" value={values.name} onChange={handleChange} onBlur={handleBlur} required maxLength={100} />
              </Field>
              <Field label="Email">
                <Input name="email" type="email" value={values.email} onChange={handleChange} onBlur={handleBlur} required />
              </Field>
              <Field label="Phone (optional)">
                <Input name="phone" type="tel" value={values.phone} onChange={handleChange} onBlur={handleBlur} maxLength={30} />
              </Field>
              <Field label="Temporary password">
                <PasswordInput name="password" value={values.password} onChange={handleChange} onBlur={handleBlur} required minLength={8} autoComplete="new-password" />
              </Field>
              {status ? <p className="text-sm text-red-600 sm:col-span-2">{status}</p> : null}
              <div className="sm:col-span-2">
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Creating…" : "Create Event Manager"}
                </Button>
              </div>
            </Form>
          )}
        </Formik>
      ) : null}

      {error ? <p role="alert" className="mt-5 text-sm text-red-600">{error}</p> : null}

      <div className="mt-6 overflow-x-auto rounded-3xl border border-ink/8 bg-white/70">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-ink/45">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {managers.map((manager) => (
              <EventManagerRow
                key={manager.id}
                manager={manager}
                onSaved={(title) => {
                  push({ title });
                  void reload();
                }}
                onError={(message) =>
                  push({ title: "Could not complete Event Manager action", description: message, tone: "err" })
                }
              />
            ))}
            {!loading && !error && managers.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-ink/55">
                  {debouncedSearch ? "No Event Managers match your search." : "No Event Managers found for this organization."}
                </td>
              </tr>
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

function EventManagerRow({
  manager,
  onSaved,
  onError,
}: {
  manager: UserRecord;
  onSaved: (title: string) => void;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState(manager.name ?? "");
  const [email, setEmail] = useState(manager.email);
  const [phone, setPhone] = useState(manager.phone ?? "");
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState<"view" | "assign" | null>(null);
  const [saving, setSaving] = useState(false);
  const active = manager.accountStatus !== "blocked";

  async function save() {
    if (!name.trim() || !email.trim()) {
      onError("Name and email are required.");
      return;
    }
    setSaving(true);
    try {
      await updateEventManager(manager.id, {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
      });
      setEditing(false);
      onSaved("Event Manager updated.");
    } catch (saveError) {
      onError(saveError instanceof Error ? saveError.message : "Could not update Event Manager");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus() {
    const reason = active
      ? window.prompt(`Reason for deactivating ${manager.email}? (at least 5 characters)`)?.trim()
      : undefined;
    if (active && !reason) return;
    if (reason && reason.length < 5) {
      onError("Enter a reason of at least 5 characters.");
      return;
    }
    setSaving(true);
    try {
      await updateEventManagerStatus(manager.id, active ? "blocked" : "active", reason);
      onSaved(active ? "Event Manager deactivated." : "Event Manager activated.");
    } catch (statusError) {
      onError(statusError instanceof Error ? statusError.message : "Could not update account status");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <tr className="border-t border-ink/8">
        <td className="px-4 py-3">
          {editing ? <Input value={name} onChange={(event) => setName(event.target.value)} aria-label="Manager name" required /> : manager.name || "—"}
        </td>
        <td className="px-4 py-3">
          {editing ? <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} aria-label="Manager email" required /> : manager.email}
        </td>
        <td className="px-4 py-3">
          {editing ? <Input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} aria-label="Manager phone" /> : manager.phone || "—"}
        </td>
        <td className="px-4 py-3">
          <span className={active ? "text-emerald-700" : "text-red-700"}>
            {active ? "Active" : "Inactive"}
          </span>
        </td>
        <td className="px-4 py-3">
          <div className="flex justify-end gap-2">
            {editing ? (
              <>
                <Button size="sm" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save"}</Button>
                <Button size="sm" variant="outline" disabled={saving} onClick={() => {
                  setName(manager.name ?? "");
                  setEmail(manager.email);
                  setPhone(manager.phone ?? "");
                  setEditing(false);
                }}>Cancel</Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="outline" onClick={() => setExpanded(expanded === "view" ? null : "view")}>View</Button>
                <Button size="sm" variant="outline" onClick={() => {
                  setName(manager.name ?? "");
                  setEmail(manager.email);
                  setPhone(manager.phone ?? "");
                  setExpanded(null);
                  setEditing(true);
                }}>Edit</Button>
                <Button size="sm" variant={active ? "danger" : "outline"} disabled={saving} onClick={() => void changeStatus()}>
                  {active ? "Deactivate" : "Activate"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setExpanded(expanded === "assign" ? null : "assign")}>Assign Events</Button>
              </>
            )}
          </div>
        </td>
      </tr>
      {expanded ? (
        <tr className="border-t border-ink/8 bg-ink/[0.02]">
          <td colSpan={5} className="px-4 py-4">
            {expanded === "view" ? (
              <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
                <span><strong>Name:</strong> {manager.name || "—"}</span>
                <span><strong>Email:</strong> {manager.email}</span>
                <span><strong>Phone:</strong> {manager.phone || "—"}</span>
                <span><strong>Events assigned:</strong> {manager.assignedEventIds?.length ?? 0}</span>
                <span><strong>Created:</strong> {new Date(manager.createdAt).toLocaleDateString()}</span>
              </div>
            ) : (
              <EventAssignmentEditor
                manager={manager}
                onSaved={() => {
                  setExpanded(null);
                  onSaved("Event assignments updated.");
                }}
                onError={onError}
              />
            )}
          </td>
        </tr>
      ) : null}
    </>
  );
}

function EventAssignmentEditor({
  manager,
  onSaved,
  onError,
}: {
  manager: UserRecord;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [eventPage, setEventPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [assignmentsLoading, setAssignmentsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [assignmentError, setAssignmentError] = useState("");

  useEffect(() => {
    getEventManagerAssignments(manager.id)
      .then(({ eventIds }) => setSelectedIds(eventIds))
      .catch((error: unknown) => setAssignmentError(error instanceof Error ? error.message : "Could not load assignments"))
      .finally(() => setAssignmentsLoading(false));
  }, [manager.id]);

  useEffect(() => {
    listOrganizationEventsForAssignment(eventPage)
      .then((result) => {
        setEvents(result.data);
        setTotalPages(result.pagination.pages);
        setLoadError("");
      })
      .catch((error: unknown) => setLoadError(error instanceof Error ? error.message : "Could not load events"))
      .finally(() => setLoading(false));
  }, [eventPage]);

  function toggleEvent(eventId: string) {
    setSelectedIds((ids) =>
      ids.includes(eventId) ? ids.filter((id) => id !== eventId) : [...ids, eventId],
    );
  }

  async function saveAssignments() {
    setSaving(true);
    try {
      await updateEventManagerAssignments(manager.id, selectedIds);
      onSaved();
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not assign events");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Assign events to {manager.name || manager.email}</h3>
        <span className="text-xs text-ink/55">{selectedIds.length} selected</span>
      </div>
      {loadError || assignmentError ? (
        <p role="alert" className="mt-3 text-sm text-red-600">{loadError || assignmentError}</p>
      ) : null}
      {loading ? <p className="mt-3 text-sm text-ink/55">Loading organization events…</p> : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {events.map((event) => (
            <label key={event._id} className="flex items-start gap-2 rounded-xl border border-ink/10 bg-white p-3">
              <input
                type="checkbox"
                checked={selectedIds.includes(event._id)}
                onChange={() => toggleEvent(event._id)}
              />
              <span>
                <span className="block font-medium">{event.title}</span>
                <span className="block text-xs text-ink/55">{event.city} · {event.status}</span>
              </span>
            </label>
          ))}
          {!events.length && !loadError ? <p className="text-sm text-ink/55">No events found.</p> : null}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {totalPages > 1 ? (
          <div className="flex items-center gap-2 text-sm">
            <Button size="sm" variant="outline" disabled={eventPage <= 1} onClick={() => {
              setLoading(true);
              setEventPage((value) => value - 1);
            }}>Previous events</Button>
            <span>Page {eventPage} of {totalPages}</span>
            <Button size="sm" variant="outline" disabled={eventPage >= totalPages} onClick={() => {
              setLoading(true);
              setEventPage((value) => value + 1);
            }}>Next events</Button>
          </div>
        ) : <span />}
        <Button size="sm" disabled={saving || loading || assignmentsLoading || Boolean(loadError) || Boolean(assignmentError)} onClick={() => void saveAssignments()}>
          {saving ? "Saving…" : "Save event assignments"}
        </Button>
      </div>
    </div>
  );
}
