"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Form, Formik } from "formik";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/layout/admin-shell";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SearchInput } from "@/components/ui/search-input";
import {
  broadcastNotification,
  createEvent,
  createTicket,
  assignUserRole,
  deleteUserRequest,
  dismissNotification,
  listEvents,
  listAssignedEvents,
  listOrganizations,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  listAdminPayments,
  listUsers,
  getOrganizationReport,
  getPlatformReport,
  listPaymentRefunds,
  listEventRegistrations,
  listStaffBookings,
  publishEvent,
  requestPaymentRefund,
  setEventStatus,
  unpublishEvent,
  updateEvent,
  updateUserDetails,
  uploadEventImage,
} from "@/lib/api/services";
import { DismissButton } from "@/components/ui/dismiss-button";
import { EventDateTime } from "@/components/events/event-date-time";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { dateTimeLocalToIso, dateTimeToLocalInput } from "@/lib/date-time";
import { eventCreateSchema, eventUpdateSchema } from "@/lib/validation/schemas";
import { roleLabel } from "@/lib/roles";
import type { BookingRecord, EventRecord, NotificationRecord, OrganizationRecord, PaymentRecord, UserRecord, UserRole } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

const AnalyticsCharts = dynamic(
  () => import("@/components/charts/analytics-charts").then((m) => m.AnalyticsCharts),
  { ssr: false, loading: () => <Skeleton className="h-64" /> },
);

const editableUserRoles: UserRole[] = [
  "organization_admin",
  "event_manager",
  "support_agent",
  "customer",
];

export function AdminDashboardScreen() {
  const role = useAuthStore((s) => s.user?.role);
  const [dashboardEvents, setDashboardEvents] = useState<EventRecord[] | null>(null);
  const [eventsError, setEventsError] = useState("");
  const [report, setReport] = useState<{
    organizations?: number;
    users?: number;
    events: number;
    revenue: number;
    grossRevenue?: number;
    refundAmount?: number;
    commissionRevenue?: number;
    paymentCount?: number;
    refunds?: number;
    openHolds: number;
    confirmedBookings: number;
    bookings: number;
    publishedEvents: number;
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const request = role === "super_admin" ? getPlatformReport() : getOrganizationReport();
    request.then(setReport).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Could not load dashboard statistics");
    });
  }, [role]);

  useEffect(() => {
    if (role !== "super_admin" && role !== "organization_admin") {
      return;
    }
    let active = true;
    listEvents({ page: 1, liveOnly: true })
      .then((result) => {
        if (active) {
          setDashboardEvents(result.data);
          setEventsError("");
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setEventsError(err instanceof Error ? err.message : "Could not load dashboard events");
        setDashboardEvents([]);
      });
    return () => {
      active = false;
    };
  }, [role]);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">{role === "super_admin" ? "Platform dashboard" : "Dashboard"}</h1>
      <p className="mt-2 text-sm text-ink/55">Live statistics from the platform API.</p>
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      {!report && !error ? <Skeleton className="mt-6 h-36" /> : null}
      {report ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {role === "super_admin" ? <Stat label="Organizations" value={String(report.organizations ?? 0)} /> : null}
          {role === "super_admin" ? <Stat label="Users" value={String(report.users ?? 0)} /> : null}
          <Stat label="Events" value={String(report.events)} />
          <Stat label="Published events" value={String(report.publishedEvents)} />
          <Stat label="Bookings" value={String(report.bookings)} />
          <Stat label="Confirmed bookings" value={String(report.confirmedBookings)} />
          {role === "super_admin" ? <Stat label="Payment transactions" value={String(report.paymentCount ?? 0)} /> : null}
          <Stat label="Revenue" value={formatCurrency(report.revenue)} />
          {role === "super_admin" ? <Stat label="Gross payment volume" value={formatCurrency(report.grossRevenue ?? 0)} /> : null}
          {role === "super_admin" ? <Stat label="Refunds" value={`${report.refunds ?? 0} · ${formatCurrency(report.refundAmount ?? 0)}`} /> : null}
          {role === "super_admin" ? <Stat label="Commission revenue" value={formatCurrency(report.commissionRevenue ?? 0)} /> : null}
          <Stat label="Open holds" value={String(report.openHolds)} />
        </div>
      ) : null}
      {role === "super_admin" || role === "organization_admin" ? (
        <section className="mt-8">
          <h2 className="font-display text-2xl">Events</h2>
          {eventsError ? <p role="alert" className="mt-3 text-sm text-red-600">{eventsError}</p> : null}
          {dashboardEvents === null ? (
            <Skeleton className="mt-4 h-32" />
          ) : dashboardEvents.length ? (
            <div className="mt-4 grid gap-3">
              {dashboardEvents.slice(0, 5).map((event) => (
                <Card key={event._id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium">{event.title}</p>
                    <p className="text-sm text-ink/55">{event.city}</p>
                  </div>
                  <div className="grid w-full gap-3 sm:w-auto sm:grid-cols-2 sm:gap-x-6">
                    <EventDateTime label="Event Starts" value={event.startDate} />
                    <EventDateTime label="Event Ends" value={event.endDate} />
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink/55">No events available.</p>
          )}
        </section>
      ) : null}
    </AdminShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-5">
      <p className="text-xs uppercase tracking-[0.16em] text-ink/45">{label}</p>
      <p className="mt-2 font-display text-3xl">{value}</p>
    </Card>
  );
}

export function AdminEventsScreen() {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [registrations, setRegistrations] = useState<BookingRecord[]>([]);
  const [registrationEvent, setRegistrationEvent] = useState<EventRecord | null>(null);
  const [registrationPage, setRegistrationPage] = useState(1);
  const [registrationPages, setRegistrationPages] = useState(1);
  const [registrationSearch, setRegistrationSearch] = useState("");
  const [registrationLoading, setRegistrationLoading] = useState(false);
  const [dialog, setDialog] = useState<
    | { type: "view"; event: EventRecord }
    | { type: "edit"; event: EventRecord }
    | null
  >(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebouncedValue(search.trim());
  const debouncedRegistrationSearch = useDebouncedValue(registrationSearch.trim());
  const push = useToastStore((s) => s.push);
  const role = useAuthStore((s) => s.user?.role);
  const canEditEvents = role === "super_admin" || role === "organization_admin";
  const canManageStatus = canEditEvents || role === "event_manager";
  const canViewRegistrations = canManageStatus;

  async function changeEvent(
    event: EventRecord,
    title: string,
    status: EventRecord["status"],
    action: () => Promise<unknown>,
  ) {
    try {
      await action();
      setEvents((current) =>
        current.map((item) => item._id === event._id ? { ...item, status } : item),
      );
      setDialog((current) =>
        current?.event._id === event._id
          ? { ...current, event: { ...current.event, status } }
          : current,
      );
      push({ title, tone: "ok" });
    } catch (error) {
      push({
        title: "Could not update event",
        description: error instanceof Error ? error.message : "Try again",
        tone: "err",
      });
    }
  }

  function chooseAction(event: EventRecord, action: string) {
    if (action === "view") {
      setDialog({ type: "view", event });
      return;
    }
    if (action === "edit" && canEditEvents && event.status !== "CANCELLED") {
      setDialog({ type: "edit", event });
      return;
    }
    if (action === "registrations" && canViewRegistrations) {
      setRegistrationSearch("");
      setRegistrationPage(1);
      setRegistrationEvent(event);
      setRegistrationLoading(true);
      return;
    }
    if (!canManageStatus) return;

    if (action === "publish" && event.status === "DRAFT") {
      if (!window.confirm(`Publish "${event.title}"? It will become visible and available for booking.`)) return;
      void changeEvent(event, "Event published", "PUBLISHED", () => publishEvent(event._id));
    } else if (action === "unpublish" && event.status === "PUBLISHED") {
      if (!window.confirm(`Unpublish "${event.title}"? New bookings will stop.`)) return;
      void changeEvent(event, "Event unpublished", "DRAFT", () => unpublishEvent(event._id));
    } else if (
      action === "cancel" &&
      (event.status === "DRAFT" || event.status === "PUBLISHED")
    ) {
      if (!window.confirm(`Cancel "${event.title}"? New bookings will stop. Existing bookings and payments will not be automatically refunded.`)) return;
      void changeEvent(event, "Event cancelled", "CANCELLED", () =>
        setEventStatus(event._id, "CANCELLED"),
      );
    }
  }

  useEffect(() => {
    let active = true;
    (role === "event_manager"
      ? listAssignedEvents(page, 50, debouncedSearch)
      : listEvents({ page, q: debouncedSearch, liveOnly: true }))
      .then((res) => {
        if (!active) return;
        setEvents(res.data);
        setTotalPages(Math.max(1, res.pagination.pages));
      })
      .catch((error: unknown) => {
        if (!active) return;
        push({
          title: "Could not load events",
          description: error instanceof Error ? error.message : "Try again",
          tone: "err",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, page, push, role]);

  useEffect(() => {
    if (!registrationEvent) return;
    let active = true;
    listEventRegistrations(registrationEvent._id, {
      page: registrationPage,
      limit: 20,
      q: debouncedRegistrationSearch,
    })
      .then((result) => {
        if (!active) return;
        setRegistrations(result.registrations);
        setRegistrationPages(result.pagination.pages);
      })
      .catch((error: unknown) => {
        if (active) {
          push({
            title: "Could not load registrations",
            description: error instanceof Error ? error.message : "Try again",
            tone: "err",
          });
        }
      })
      .finally(() => {
        if (active) setRegistrationLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedRegistrationSearch, push, registrationEvent, registrationPage]);

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">{role === "event_manager" ? "My Assigned Events" : "Events"}</h1>
        <Link href={role === "event_manager" ? "/event-manager/events/new" : "/admin/events/new"}>
          <Button variant="accent">New event</Button>
        </Link>
      </div>
      <SearchInput
        className="mt-4"
        placeholder="Search events"
        value={search}
        loading={loading || search.trim() !== debouncedSearch}
        onChange={(value) => {
          setPage(1);
          setLoading(true);
          setSearch(value);
        }}
      />
      <div className="mt-6 overflow-x-auto rounded-3xl border border-ink/8 bg-white/70">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-ink/45">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3">Event Starts</th>
              <th className="px-4 py-3">Event Ends</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {!loading && events.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-ink/50" colSpan={6}>
                  {debouncedSearch ? "No events match your search." : "No events for this account yet. Create one, and choose an organization if you are a Super Admin."}
                </td>
              </tr>
            ) : null}
            {events.map((event) => (
              <tr key={event._id} className="border-t border-ink/8">
                <td className="px-4 py-3">{event.title}</td>
                <td className="px-4 py-3">{event.city}</td>
                <td className="px-4 py-3"><EventDateTime label="Event Starts" value={event.startDate} /></td>
                <td className="px-4 py-3"><EventDateTime label="Event Ends" value={event.endDate} /></td>
                <td className="px-4 py-3">
                  <Badge tone={event.status === "PUBLISHED" ? "ok" : "warn"}>{event.status}</Badge>
                </td>
                <td className="px-4 py-3">
                  <Select
                    className="w-36"
                    aria-label={`Actions for ${event.title}`}
                    value=""
                    onChange={(selection) => {
                      const action = selection.currentTarget.value;
                      chooseAction(event, action);
                    }}
                  >
                    <option value="">Actions</option>
                    <option value="view">View Event</option>
                    {canEditEvents && event.status !== "CANCELLED" ? (
                      <option value="edit">Edit Event</option>
                    ) : null}
                    {canViewRegistrations ? <option value="registrations">Registrations</option> : null}
                    {canManageStatus && event.status === "DRAFT" ? <option value="publish">Publish</option> : null}
                    {canManageStatus && event.status === "PUBLISHED" ? <option value="unpublish">Unpublish</option> : null}
                    {canManageStatus && (event.status === "DRAFT" || event.status === "PUBLISHED") ? (
                      <option value="cancel">Cancel Event</option>
                    ) : null}
                  </Select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
        </div>
      ) : null}
      {registrationEvent ? (
        <div className="mt-6 grid gap-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl">Registrations · {registrationEvent.title}</h2>
            <Button size="sm" variant="outline" onClick={() => setRegistrationEvent(null)}>Close</Button>
          </div>
          <SearchInput
            placeholder="Search booking ID, customer email, or status"
            value={registrationSearch}
            loading={registrationLoading || registrationSearch.trim() !== debouncedRegistrationSearch}
            onChange={(value) => {
              setRegistrationPage(1);
              setRegistrationLoading(true);
              setRegistrationSearch(value);
            }}
          />
          {!registrationLoading && registrations.length === 0 ? (
            <p className="text-sm text-ink/55">{debouncedRegistrationSearch ? "No registrations match your search." : "No registrations for this event."}</p>
          ) : null}
          {registrations.map((row) => (
            <Card key={row._id} className="flex items-center justify-between p-4 text-sm">
              <span>{row.bookingNumber}</span>
              <Badge>{row.status}</Badge>
            </Card>
          ))}
          {registrationPages > 1 ? (
            <div className="mt-2 flex items-center justify-end gap-3 text-sm">
              <Button size="sm" variant="outline" disabled={registrationPage <= 1} onClick={() => { setRegistrationLoading(true); setRegistrationPage((value) => value - 1); }}>Previous</Button>
              <span>Page {registrationPage} of {registrationPages}</span>
              <Button size="sm" variant="outline" disabled={registrationPage >= registrationPages} onClick={() => { setRegistrationLoading(true); setRegistrationPage((value) => value + 1); }}>Next</Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {dialog?.type === "view" ? (
        <EventDetailsDialog event={dialog.event} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.type === "edit" ? (
        <EventEditDialog
          key={dialog.event._id}
          event={dialog.event}
          onCancel={() => setDialog(null)}
          onSaved={(updatedEvent) => {
            setEvents((current) =>
              current.map((item) => item._id === updatedEvent._id ? updatedEvent : item),
            );
            setDialog(null);
            push({ title: "Event updated", tone: "ok" });
          }}
        />
      ) : null}
    </AdminShell>
  );
}

function EventDetailsDialog({
  event,
  onClose,
}: {
  event: EventRecord;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/55 p-4" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-details-title"
        className="w-full max-w-2xl"
      >
        <Card className="max-h-[90vh] overflow-y-auto p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-ink/45">Event details</p>
              <h2 id="event-details-title" className="mt-1 font-display text-3xl">{event.title}</h2>
            </div>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <EventDateTime label="Event Starts" value={event.startDate} />
            <EventDateTime label="Event Ends" value={event.endDate} />
            <DetailValue label="Event ID" value={event._id} />
            <DetailValue label="Venue" value={event.venue} />
            <DetailValue label="City" value={event.city} />
            <DetailValue label="Category" value={event.category ?? "—"} />
            <DetailValue label="Capacity" value={String(event.capacity)} />
            <DetailValue label="Registrations" value={String(event.registeredCount)} />
            <DetailValue label="Status" value={event.status} />
            {event.organizationId ? (
              <DetailValue
                label="Organization ID"
                value={
                  typeof event.organizationId === "string"
                    ? event.organizationId
                    : event.organizationId._id
                }
              />
            ) : null}
          </div>
          <div className="mt-5">
            <DetailValue label="Description" value={event.description || "—"} />
          </div>
          {event.imageUrl ? (
            <p className="mt-4 break-all text-sm">
              <span className="font-medium">Image URL: </span>{event.imageUrl}
            </p>
          ) : null}
        </Card>
      </section>
    </div>
  );
}

function DetailValue({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="block text-xs font-medium uppercase tracking-wider text-ink/45">{label}</span>
      <span className="mt-1 block text-sm text-ink/80">{value}</span>
    </div>
  );
}

function EventEditDialog({
  event,
  onCancel,
  onSaved,
}: {
  event: EventRecord;
  onCancel: () => void;
  onSaved: (event: EventRecord) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/55 p-4" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-edit-title"
        className="w-full max-w-2xl"
      >
        <Card className="max-h-[90vh] overflow-y-auto p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-ink/45">Edit event</p>
              <h2 id="event-edit-title" className="mt-1 font-display text-3xl">{event.title}</h2>
            </div>
            <Button variant="outline" size="sm" onClick={onCancel}>Close</Button>
          </div>
          <Formik
            initialValues={{
              title: event.title,
              venue: event.venue,
              city: event.city,
              category: event.category ?? "",
              capacity: event.capacity,
              description: event.description ?? "",
              startAt: dateTimeToLocalInput(event.startDate),
              endAt: dateTimeToLocalInput(event.endDate),
              imageUrl: event.imageUrl ?? "",
            }}
            validationSchema={eventUpdateSchema}
            onSubmit={async (values, helpers) => {
              try {
                const updated = await updateEvent(event._id, {
                  title: values.title.trim(),
                  venue: values.venue.trim(),
                  city: values.city.trim(),
                  category: values.category.trim() || undefined,
                  capacity: Number(values.capacity),
                  description: values.description.trim(),
                  startDate: dateTimeLocalToIso(values.startAt),
                  endDate: dateTimeLocalToIso(values.endAt),
                  ...(values.imageUrl.trim() ? { imageUrl: values.imageUrl.trim() } : {}),
                });
                onSaved({ ...event, ...updated });
              } catch (error) {
                helpers.setStatus(error instanceof Error ? error.message : "Could not update event");
              } finally {
                helpers.setSubmitting(false);
              }
            }}
          >
            {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status }) => (
              <Form className="mt-5 grid gap-4 sm:grid-cols-2" noValidate>
                <Field label="Title" error={touched.title ? errors.title : undefined}>
                  <Input name="title" value={values.title} onChange={handleChange} onBlur={handleBlur} />
                </Field>
                <Field label="Venue" error={touched.venue ? errors.venue : undefined}>
                  <Input name="venue" value={values.venue} onChange={handleChange} onBlur={handleBlur} />
                </Field>
                <Field label="City" error={touched.city ? errors.city : undefined}>
                  <Input name="city" value={values.city} onChange={handleChange} onBlur={handleBlur} />
                </Field>
                <Field label="Category" error={touched.category ? errors.category : undefined}>
                  <Input name="category" value={values.category} onChange={handleChange} onBlur={handleBlur} placeholder="Music, Comedy, Workshop…" />
                </Field>
                <Field label="Capacity" error={touched.capacity ? errors.capacity : undefined}>
                  <Input name="capacity" type="number" value={values.capacity} onChange={handleChange} onBlur={handleBlur} />
                </Field>
                <Field label="Event Starts" error={touched.startAt ? errors.startAt : undefined}>
                  <Input name="startAt" type="datetime-local" step="60" value={values.startAt} onChange={handleChange} onBlur={handleBlur} />
                </Field>
                <Field label="Event Ends" error={touched.endAt ? errors.endAt : undefined}>
                  <Input name="endAt" type="datetime-local" step="60" value={values.endAt} onChange={handleChange} onBlur={handleBlur} />
                </Field>
                <Field label="Image URL" error={touched.imageUrl ? errors.imageUrl : undefined}>
                  <Input name="imageUrl" type="url" value={values.imageUrl} onChange={handleChange} onBlur={handleBlur} />
                </Field>
                <Field label="Description" error={touched.description ? errors.description : undefined}>
                  <Textarea name="description" value={values.description} onChange={handleChange} onBlur={handleBlur} />
                </Field>
                {status ? <p role="alert" className="text-sm text-red-600 sm:col-span-2">{status}</p> : null}
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <Button variant="outline" onClick={onCancel}>Cancel</Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? "Saving…" : "Save changes"}
                  </Button>
                </div>
              </Form>
            )}
          </Formik>
        </Card>
      </section>
    </div>
  );
}

export function AdminEventCreateScreen() {
  const push = useToastStore((s) => s.push);
  const role = useAuthStore((s) => s.user?.role);
  const [organizations, setOrganizations] = useState<OrganizationRecord[]>([]);
  const superAdmin = role === "super_admin";

  useEffect(() => {
    if (!superAdmin) return;
    listOrganizations().then(setOrganizations).catch(() => setOrganizations([]));
  }, [superAdmin]);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Create event</h1>
      <Formik
        initialValues={{
          title: "",
          venue: "",
          city: "Hyderabad",
          category: "",
          capacity: 200,
          description: "",
          startAt: "",
          endAt: "",
          ticketName: "GA",
          price: 999,
          ticketQuantity: 100,
          saleStart: "",
          saleEnd: "",
          imageUrl: "",
          organizationId: "",
        }}
        validationSchema={eventCreateSchema}
        onSubmit={async (values, helpers) => {
          try {
            if (superAdmin && !values.organizationId) {
              helpers.setStatus("Choose the organization this event belongs to.");
              return;
            }
            const event = await createEvent({
              title: values.title,
              venue: values.venue,
              city: values.city,
              category: values.category.trim() || undefined,
              capacity: Number(values.capacity),
              description: values.description,
              startDate: dateTimeLocalToIso(values.startAt),
              endDate: dateTimeLocalToIso(values.endAt),
              imageUrl: values.imageUrl || undefined,
              ...(values.organizationId ? { organizationId: values.organizationId } : {}),
            });
            await createTicket(event._id, {
              name: values.ticketName,
              price: Number(values.price),
              quantity: Number(values.ticketQuantity),
              saleStartDate: dateTimeLocalToIso(values.saleStart),
              saleEndDate: dateTimeLocalToIso(values.saleEnd),
            });
            helpers.resetForm();
            push({ title: "Draft saved", description: "Add tickets, then publish." });
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Could not save event");
          } finally {
            helpers.setSubmitting(false);
          }
        }}
      >
        {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status, setFieldValue }) => (
          <Form className="mt-6 grid max-w-xl gap-4" noValidate>
            <Field label="Title" error={touched.title ? errors.title : undefined}>
              <Input
                name="title"
                value={values.title}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.title && errors.title)}
              />
            </Field>
            <Field label="Venue" error={touched.venue ? errors.venue : undefined}>
              <Input
                name="venue"
                value={values.venue}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.venue && errors.venue)}
              />
            </Field>
            <Field label="City" error={touched.city ? errors.city : undefined}>
              <Input
                name="city"
                value={values.city}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.city && errors.city)}
              />
            </Field>
            <Field label="Category" error={touched.category ? errors.category : undefined}>
              <Input
                name="category"
                value={values.category}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder="Music, Comedy, Workshop…"
                aria-invalid={Boolean(touched.category && errors.category)}
              />
            </Field>
            <Field label="Capacity" error={touched.capacity ? errors.capacity : undefined}>
              <Input
                name="capacity"
                type="number"
                value={values.capacity}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.capacity && errors.capacity)}
              />
            </Field>
            <Field label="Starts" error={touched.startAt ? errors.startAt : undefined}>
              <Input name="startAt" type="datetime-local" step="60" value={values.startAt} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Ends" error={touched.endAt ? errors.endAt : undefined}>
              <Input name="endAt" type="datetime-local" step="60" value={values.endAt} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Ticket name" error={touched.ticketName ? errors.ticketName : undefined}>
              <Input name="ticketName" value={values.ticketName} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Ticket price" error={touched.price ? errors.price : undefined}>
              <Input name="price" type="number" value={values.price} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Ticket quantity" error={touched.ticketQuantity ? errors.ticketQuantity : undefined}>
              <Input name="ticketQuantity" type="number" value={values.ticketQuantity} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Booking opens" error={touched.saleStart ? errors.saleStart : undefined}>
              <Input name="saleStart" type="datetime-local" step="60" value={values.saleStart} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Booking closes" error={touched.saleEnd ? errors.saleEnd : undefined}>
              <Input name="saleEnd" type="datetime-local" step="60" value={values.saleEnd} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Event image" hint="Uploaded to S3 when storage is configured.">
              <Input
                name="image"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={async (event) => {
                  const file = event.currentTarget.files?.[0];
                  if (!file) return;
                  try {
                    const imageUrl = await uploadEventImage(file);
                    setFieldValue("imageUrl", imageUrl);
                    push({ title: "Image uploaded" });
                  } catch (error) {
                    setFieldValue("imageUrl", "");
                    push({
                      title: "Image was not uploaded",
                      description: error instanceof Error ? error.message : "Storage is not configured",
                      tone: "err",
                    });
                  }
                }}
              />
            </Field>
            {superAdmin ? (
              <Field
                label="Organization"
                hint="A platform admin has to choose which organization owns this event."
                error={touched.organizationId ? errors.organizationId : undefined}
              >
                <Select name="organizationId" value={values.organizationId} onChange={handleChange} onBlur={handleBlur}>
                  <option value="">Choose an organization</option>
                  {organizations.map((org) => (
                    <option key={org._id} value={org._id}>
                      {org.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
            <Field label="Description" error={touched.description ? errors.description : undefined}>
              <Textarea
                name="description"
                value={values.description}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.description && errors.description)}
              />
            </Field>
            {status ? <p className="text-sm text-red-600">{status}</p> : null}
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save draft"}
            </Button>
          </Form>
        )}
      </Formik>
    </AdminShell>
  );
}

export function AdminBookingsScreen() {
  const [rows, setRows] = useState<BookingRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim());
  useEffect(() => {
    let active = true;
    listStaffBookings({ page, limit: 20, q: debouncedSearch })
      .then((result) => {
        if (!active) return;
        setRows(result.data);
        setTotalPages(result.pagination.pages);
        setError("");
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load bookings");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, page]);
  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Bookings</h1>
      <SearchInput
        className="mt-4"
        placeholder="Search booking ID, event, or status"
        value={search}
        loading={loading || search.trim() !== debouncedSearch}
        onChange={(value) => {
          setPage(1);
          setLoading(true);
          setSearch(value);
        }}
      />
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      <div className="mt-6 grid gap-3">
        {!loading && rows.length === 0 && !error ? <p className="text-sm text-ink/55">{debouncedSearch ? "No bookings match your search." : "No bookings."}</p> : null}
        {rows.map((row) => (
          <Card key={row._id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{row.bookingNumber}</p>
              <p className="text-sm text-ink/55">{row.eventTitle}</p>
            </div>
            <div className="flex items-center gap-3">
              <Badge>{row.status}</Badge>
              <span>{formatCurrency(row.totalAmount)}</span>
            </div>
          </Card>
        ))}
      </div>
      {totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
        </div>
      ) : null}
    </AdminShell>
  );
}

export function AdminCustomersScreen() {
  const role = useAuthStore((s) => s.user?.role);
  const [rows, setRows] = useState<UserRecord[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim());
  const push = useToastStore((s) => s.push);
  useEffect(() => {
    let active = true;
    listUsers(page, debouncedSearch)
      .then((res) => {
        if (!active) return;
        setRows(res.data);
        setTotalPages(res.pagination.pages);
        setError("");
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load users");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, page]);
  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Customers</h1>
      <SearchInput
        className="mt-4"
        placeholder="Search name, email, or phone"
        value={search}
        loading={loading || search.trim() !== debouncedSearch}
        onChange={(value) => {
          setPage(1);
          setLoading(true);
          setSearch(value);
        }}
      />
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      <div className="mt-6 overflow-x-auto rounded-3xl border border-ink/8 bg-white/70">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="text-xs uppercase text-ink/45">
            <tr>
              <th className="px-4 py-3 text-left">Email</th>
              <th className="px-4 py-3 text-left">Role</th>
              <th className="px-4 py-3 text-left">Verified</th>
              <th className="px-4 py-3 text-left"> </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((user) => (
              <AdminCustomerRow
                key={user.id}
                user={user}
                canManage={role === "super_admin"}
                onUpdated={(email, updatedRole) => {
                  setRows((previous) =>
                    previous.map((row) =>
                      row.id === user.id ? { ...row, email, role: updatedRole } : row,
                    ),
                  );
                  push({ title: "User updated", description: email });
                }}
                onDeleted={() => {
                  setRows((previous) => previous.filter((row) => row.id !== user.id));
                  push({ title: "User deleted", description: user.email });
                }}
                onError={(message) =>
                  push({ title: "Could not update user", description: message, tone: "err" })
                }
              />
            ))}
            {!loading && rows.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-ink/55">
                {debouncedSearch ? "No users match your search." : "No users found."}
              </td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
        </div>
      ) : null}
    </AdminShell>
  );
}

function AdminCustomerRow({
  user,
  canManage,
  onUpdated,
  onDeleted,
  onError,
}: {
  user: UserRecord;
  canManage: boolean;
  onUpdated: (email: string, role: UserRole) => void;
  onDeleted: () => void;
  onError: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState(user.email);
  const [userRole, setUserRole] = useState(user.role);
  const [saving, setSaving] = useState(false);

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
        {editing ? (
          <Select
            value={userRole}
            onChange={(event) => setUserRole(event.target.value as UserRole)}
            aria-label={`Role for ${user.email}`}
          >
            {editableUserRoles.map((item) => (
              <option key={item} value={item}>
                {roleLabel(item)}
              </option>
            ))}
            {!editableUserRoles.includes(user.role) ? (
              <option value={user.role}>{roleLabel(user.role)}</option>
            ) : null}
          </Select>
        ) : (
          roleLabel(user.role)
        )}
      </td>
      <td className="px-4 py-3">{user.isEmailVerified ? "Yes" : "No"}</td>
      <td className="px-4 py-3 text-right">
        {canManage ? (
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
                      if (normalizedEmail !== user.email) {
                        await updateUserDetails(user.id, { email: normalizedEmail });
                      }
                      if (userRole !== user.role) {
                        await assignUserRole(user.id, userRole);
                      }
                      setEmail(normalizedEmail);
                      setEditing(false);
                      onUpdated(normalizedEmail, userRole);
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
                    setUserRole(user.role);
                    setEditing(false);
                  }}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <>
                {user.role !== "super_admin" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEmail(user.email);
                      setUserRole(user.role);
                      setEditing(true);
                    }}
                  >
                    Edit
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="danger"
                  onClick={async () => {
                    if (!window.confirm(`Delete ${user.email}?`)) return;
                    try {
                      await deleteUserRequest(user.id);
                      onDeleted();
                    } catch (error) {
                      onError(error instanceof Error ? error.message : "Try again");
                    }
                  }}
                >
                  Delete
                </Button>
              </>
            )}
          </div>
        ) : null}
      </td>
    </tr>
  );
}

export function AdminPaymentsScreen() {
  const role = useAuthStore((s) => s.user?.role);
  const [rows, setRows] = useState<PaymentRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refunds, setRefunds] = useState<Record<string, Awaited<ReturnType<typeof listPaymentRefunds>>>>({});
  const debouncedSearch = useDebouncedValue(search.trim());
  const push = useToastStore((s) => s.push);
  useEffect(() => {
    let active = true;
    listAdminPayments(page, 20, debouncedSearch)
      .then((result) => {
        if (!active) return;
        setRows(result.data);
        setTotalPages(result.pagination.pages);
        setError("");
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load payments");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, page]);

  function downloadCsv() {
    const header = "id,booking,amount,status,createdAt\n";
    const body = rows
      .map((r) => `${r.id},${r.bookingNumber},${r.amount},${r.status},${r.createdAt}`)
      .join("\n");
    const blob = new Blob([header + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "payments.csv";
    a.click();
  }

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Payment reports</h1>
        <Button variant="outline" onClick={downloadCsv}>
          Export CSV
        </Button>
      </div>
      <SearchInput
        className="mt-4"
        placeholder="Search booking or payment ID"
        value={search}
        loading={loading || search.trim() !== debouncedSearch}
        onChange={(value) => {
          setPage(1);
          setLoading(true);
          setSearch(value);
        }}
      />
      <p className="mt-2 text-sm text-ink/55">Showing page {page} of live payment data.</p>
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      <div className="mt-6 grid gap-3">
        {!loading && rows.length === 0 && !error ? (
          <p className="text-sm text-ink/55">{debouncedSearch ? "No payments match your search." : "No payments."}</p>
        ) : null}
        {rows.map((row) => (
          <Card key={row.id} className="flex flex-wrap justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{row.bookingNumber ?? row.bookingId}</p>
              <p className="text-xs text-ink/45">{formatDateTime(row.createdAt)}</p>
            </div>
            <div className="flex items-center gap-3">
              <Badge tone={row.status.toLowerCase() === "success" ? "ok" : "warn"}>{row.status}</Badge>
              <span>{formatCurrency(row.amount)}</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  try {
                    const records = await listPaymentRefunds(row.id);
                    setRefunds((current) => ({ ...current, [row.id]: records }));
                  } catch (err) {
                    push({
                      title: "Could not load refund history",
                      description: err instanceof Error ? err.message : "Try again",
                      tone: "err",
                    });
                  }
                }}
              >
                Refund history
              </Button>
              {role === "super_admin" && row.status.toLowerCase() === "success" ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const reason = window.prompt(`Reason for refunding ${row.bookingNumber ?? row.bookingId}?`);
                    if (!reason?.trim()) return;
                    try {
                      await requestPaymentRefund(row.id, { reason: reason.trim() }, crypto.randomUUID());
                      push({ title: "Refund requested", description: row.bookingNumber ?? row.bookingId });
                    } catch (err) {
                      push({
                        title: "Refund request failed",
                        description: err instanceof Error ? err.message : "Try again",
                        tone: "err",
                      });
                    }
                  }}
                >
                  Refund
                </Button>
              ) : null}
            </div>
            {refunds[row.id] ? (
              <div className="w-full border-t border-ink/8 pt-3 text-sm">
                {refunds[row.id].length ? refunds[row.id].map((refund) => (
                  <p key={refund._id}>
                    {refund.status} · {formatCurrency(refund.amountPaise / 100)} · {refund.reason}
                  </p>
                )) : <p className="text-ink/55">No refunds recorded.</p>}
              </div>
            ) : null}
          </Card>
        ))}
      </div>
      {totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
        </div>
      ) : null}
    </AdminShell>
  );
}

export function AdminNotificationsScreen() {
  const role = useAuthStore((state) => state.user?.role);
  const [rows, setRows] = useState<NotificationRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim());
  const push = useToastStore((s) => s.push);
  useEffect(() => {
    let active = true;
    listNotifications({ page, limit: 20, q: debouncedSearch })
      .then((result) => {
        if (!active) return;
        setRows(result.data);
        setTotalPages(result.pagination.pages);
        setError("");
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load notifications");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, page]);
  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Platform notifications</h1>
      {role === "super_admin" ? <form
        className="mt-6 grid max-w-xl gap-3 rounded-3xl border border-ink/8 bg-white/70 p-5"
        onSubmit={async (event) => {
          event.preventDefault();
          setSending(true);
          try {
            const result = await broadcastNotification({ title: title.trim(), body: body.trim(), type: "system" });
            push({ title: "Notification broadcast", description: `Sent to ${result.recipients} users.` });
            setTitle("");
            setBody("");
          } catch (err) {
            push({
              title: "Could not send notification",
              description: err instanceof Error ? err.message : "Try again",
              tone: "err",
            });
          } finally {
            setSending(false);
          }
        }}
      >
        <h2 className="font-display text-2xl">Broadcast</h2>
        <Input aria-label="Notification title" placeholder="Title" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} />
        <Textarea aria-label="Notification message" placeholder="Message" value={body} onChange={(event) => setBody(event.target.value)} required maxLength={2000} />
        <Button type="submit" disabled={sending}>{sending ? "Sending…" : "Send to users"}</Button>
      </form> : null}
      <Button
        className="mt-4"
        size="sm"
        variant="outline"
        disabled={markingAll || loading}
        onClick={async () => {
          setMarkingAll(true);
          try {
            await markAllNotificationsRead();
            setRows((previous) => previous.map((row) => ({ ...row, read: true })));
          } catch (err) {
            push({
              title: "Could not mark notifications as read",
              description: err instanceof Error ? err.message : "Try again",
              tone: "err",
            });
          } finally {
            setMarkingAll(false);
          }
        }}
      >
        {markingAll ? "Updating..." : "Mark all read"}
      </Button>
      <SearchInput
        className="mt-6"
        placeholder="Search notifications"
        value={search}
        loading={loading || search.trim() !== debouncedSearch}
        onChange={(value) => {
          setPage(1);
          setLoading(true);
          setSearch(value);
        }}
      />
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      <div className="mt-6 grid gap-3">
        {!loading && !error && rows.length === 0 ? (
          <p className="text-sm text-ink/55">{debouncedSearch ? "No notifications match your search." : "No notifications."}</p>
        ) : null}
        {rows.map((row) => (
          <Card key={row.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{row.title}</p>
                  <Badge>{row.type}</Badge>
                </div>
                <p className="mt-1 text-sm text-ink/60">{row.body}</p>
              </div>
              <div className="flex items-center gap-1">
              {!row.read ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await markNotificationRead(row.id);
                      setRows((previous) => previous.map((item) => item.id === row.id ? { ...item, read: true } : item));
                    } catch (err) {
                      push({
                        title: "Could not mark notification as read",
                        description: err instanceof Error ? err.message : "Try again",
                        tone: "err",
                      });
                    }
                  }}
                >
                  Mark read
                </Button>
              ) : <Badge>Read</Badge>}
              <DismissButton
                onClick={async () => {
                  try {
                    await dismissNotification(row.id);
                    setRows((prev) => prev.filter((item) => item.id !== row.id));
                  } catch (err) {
                    push({
                      title: "Could not dismiss notification",
                      description: err instanceof Error ? err.message : "Try again",
                      tone: "err",
                    });
                  }
                }}
              />
              </div>
            </div>
          </Card>
        ))}
      </div>
      {totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
        </div>
      ) : null}
    </AdminShell>
  );
}

export function AdminAnalyticsScreen() {
  const role = useAuthStore((s) => s.user?.role);
  const [report, setReport] = useState<{
    organizations?: number;
    users?: number;
    events: number;
    publishedEvents: number;
    bookings: number;
    revenue: number;
    grossRevenue?: number;
    refundAmount?: number;
    commissionRevenue?: number;
    paymentCount?: number;
    refunds?: number;
    confirmedBookings: number;
    openHolds: number;
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const request = role === "super_admin" ? getPlatformReport() : getOrganizationReport();
    request.then((data) => {
      setReport(data);
      setError("");
    }).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Could not load analytics");
    });
  }, [role]);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Analytics</h1>
      <p className="mt-2 text-sm text-ink/55">Live platform metrics and payment/event data.</p>
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      {report ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {role === "super_admin" ? <Stat label="Organizations" value={String(report.organizations ?? 0)} /> : null}
          {role === "super_admin" ? <Stat label="Users" value={String(report.users ?? 0)} /> : null}
          <Stat label="Events" value={String(report.events)} />
          <Stat label="Published events" value={String(report.publishedEvents)} />
          <Stat label="Bookings" value={String(report.bookings)} />
          <Stat label="Confirmed bookings" value={String(report.confirmedBookings)} />
          {role === "super_admin" ? <Stat label="Payment transactions" value={String(report.paymentCount ?? 0)} /> : null}
          <Stat label="Revenue" value={formatCurrency(report.revenue)} />
          {role === "super_admin" ? <Stat label="Gross payment volume" value={formatCurrency(report.grossRevenue ?? 0)} /> : null}
          {role === "super_admin" ? <Stat label="Refunds" value={`${report.refunds ?? 0} · ${formatCurrency(report.refundAmount ?? 0)}`} /> : null}
          {role === "super_admin" ? <Stat label="Commission revenue" value={formatCurrency(report.commissionRevenue ?? 0)} /> : null}
          <Stat label="Open holds" value={String(report.openHolds)} />
        </div>
      ) : null}
      <div className="mt-6">
        <AnalyticsCharts />
      </div>
    </AdminShell>
  );
}
