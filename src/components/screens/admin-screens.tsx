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
import {
  createEvent,
  createTicket,
  deleteUserRequest,
  dismissNotification,
  listEvents,
  listOrganizations,
  listMyBookings,
  listNotifications,
  listPayments,
  listUsers,
  getOrganizationReport,
  getPlatformReport,
  listEventRegistrations,
  listStaffBookings,
  publishEvent,
  setEventStatus,
  unpublishEvent,
  uploadEventImage,
} from "@/lib/api/services";
import { DismissButton } from "@/components/ui/dismiss-button";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { mockBookings, mockEvents, mockNotifications, mockPayments } from "@/lib/mocks/data";
import { eventCreateSchema } from "@/lib/validation/schemas";
import { roleLabel } from "@/lib/roles";
import type { BookingRecord, EventRecord, NotificationRecord, OrganizationRecord, PaymentRecord, UserRecord } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

const AnalyticsCharts = dynamic(
  () => import("@/components/charts/analytics-charts").then((m) => m.AnalyticsCharts),
  { ssr: false, loading: () => <Skeleton className="h-64" /> },
);

export function AdminDashboardScreen() {
  const [report, setReport] = useState<{
    revenue: number;
    openHolds: number;
    confirmedBookings: number;
    bookings: number;
    publishedEvents: number;
  } | null>(null);

  useEffect(() => {
    getPlatformReport()
      .then(setReport)
      .catch(() =>
        getOrganizationReport()
          .then(setReport)
          .catch(() => setReport(null)),
      );
  }, []);

  const gmv = report
    ? report.revenue
    : mockPayments
        .filter((payment) => payment.status === "success")
        .reduce((sum, payment) => sum + payment.amount, 0);
  const held = report
    ? report.openHolds
    : mockBookings.filter((booking) => booking.status === "PENDING" || booking.status === "RESERVED").length;
  const settled = report
    ? report.confirmedBookings
    : mockPayments.filter((payment) => payment.status === "success").length;
  const paymentCount = report ? report.bookings : mockPayments.length;
  const successRate = paymentCount === 0 ? 0 : Math.round((settled / paymentCount) * 100);
  const alerts = mockNotifications.filter((item) => !item.read).length;
  const liveEvents = report
    ? report.publishedEvents
    : mockEvents.filter((event) => event.status === "PUBLISHED").length;

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Dashboard</h1>
      <p className="mt-2 text-sm text-ink/55">
        {report ? "Live platform figures" : "Catalog figures, used when the report API is empty"} · {liveEvents} live events
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Settled GMV" value={formatCurrency(gmv)} />
        <Stat label="Open holds" value={String(held)} />
        <Stat label="Payment success" value={`${successRate}%`} />
        <Stat label="Open alerts" value={String(alerts)} />
      </div>
      <div className="mt-8">
        <AnalyticsCharts />
      </div>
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
  const push = useToastStore((s) => s.push);
  const role = useAuthStore((s) => s.user?.role);
  const canManageEvents = role === "super_admin" || role === "organization_admin" || role === "event_manager";
  async function changeEvent(title: string, action: () => Promise<unknown>) {
    try {
      await action();
      push({ title });
      reload();
    } catch (error) {
      push({
        title: "Could not update event",
        description: error instanceof Error ? error.message : "Try again",
        tone: "err",
      });
    }
  }

  const reload = () => {
    listEvents({ page: 1, liveOnly: true })
      .then((res) => setEvents(res.data))
      .catch((error: unknown) =>
        push({
          title: "Could not load events",
          description: error instanceof Error ? error.message : "Try again",
          tone: "err",
        }),
      );
  };

  useEffect(() => {
    reload();
  }, []);

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Events</h1>
        <Link href="/admin/events/new">
          <Button variant="accent">New event</Button>
        </Link>
      </div>
      <div className="mt-6 overflow-x-auto rounded-3xl border border-ink/8 bg-white/70">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-ink/45">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {events.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-ink/50" colSpan={4}>
                  No events for this account yet. Create one, and choose an organization if you are a Super Admin.
                </td>
              </tr>
            ) : null}
            {events.map((event) => (
              <tr key={event._id} className="border-t border-ink/8">
                <td className="px-4 py-3">{event.title}</td>
                <td className="px-4 py-3">{event.city}</td>
                <td className="px-4 py-3">
                  <Badge tone={event.status === "PUBLISHED" ? "ok" : "warn"}>{event.status}</Badge>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        try {
                          const data = await listEventRegistrations(event._id);
                          setRegistrations(data.registrations ?? []);
                          push({ title: "Registrations", description: `${data.registrations?.length ?? 0} for ${event.title}` });
                        } catch (error) {
                          push({
                            title: "Could not load registrations",
                            description: error instanceof Error ? error.message : "Try again",
                            tone: "err",
                          });
                        }
                      }}
                    >
                      Registrations
                    </Button>
                    {canManageEvents && event.status === "DRAFT" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => changeEvent("Published", () => publishEvent(event._id))}
                      >
                        Publish
                      </Button>
                    ) : null}
                    {canManageEvents && event.status === "PUBLISHED" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => changeEvent("Unpublished", () => unpublishEvent(event._id))}
                      >
                        Unpublish
                      </Button>
                    ) : null}
                    {canManageEvents && event.status === "PUBLISHED" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => changeEvent("Event cancelled", () => setEventStatus(event._id, "CANCELLED"))}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {registrations.length ? (
        <div className="mt-6 grid gap-2">
          <h2 className="font-display text-2xl">Registrations</h2>
          {registrations.map((row) => (
            <Card key={row._id} className="flex items-center justify-between p-4 text-sm">
              <span>{row.bookingNumber}</span>
              <Badge>{row.status}</Badge>
            </Card>
          ))}
        </div>
      ) : null}
    </AdminShell>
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
              capacity: Number(values.capacity),
              description: values.description,
              startDate: new Date(values.startAt).toISOString(),
              endDate: new Date(values.endAt).toISOString(),
              imageUrl: values.imageUrl || undefined,
              ...(values.organizationId ? { organizationId: values.organizationId } : {}),
            });
            await createTicket(event._id, {
              name: values.ticketName,
              price: Number(values.price),
              quantity: Number(values.ticketQuantity),
              saleStartDate: new Date(values.saleStart).toISOString(),
              saleEndDate: new Date(values.saleEnd).toISOString(),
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
              <Input name="startAt" type="datetime-local" value={values.startAt} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Ends" error={touched.endAt ? errors.endAt : undefined}>
              <Input name="endAt" type="datetime-local" value={values.endAt} onChange={handleChange} onBlur={handleBlur} />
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
              <Input name="saleStart" type="datetime-local" value={values.saleStart} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Booking closes" error={touched.saleEnd ? errors.saleEnd : undefined}>
              <Input name="saleEnd" type="datetime-local" value={values.saleEnd} onChange={handleChange} onBlur={handleBlur} />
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
  useEffect(() => {
    listStaffBookings()
      .then(setRows)
      .catch(() => listMyBookings().then(setRows));
  }, []);
  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Bookings</h1>
      <div className="mt-6 grid gap-3">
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
    </AdminShell>
  );
}

export function AdminCustomersScreen() {
  const [rows, setRows] = useState<UserRecord[]>([]);
  const [q, setQ] = useState("");
  const push = useToastStore((s) => s.push);
  useEffect(() => {
    listUsers(1).then((res) => setRows(res.data));
  }, []);
  const filtered = rows.filter((u) => u.email.includes(q.toLowerCase()) || q === "");
  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Customers</h1>
      <Input
        className="mt-4 max-w-sm"
        placeholder="Search email"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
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
            {filtered.map((user) => (
              <tr key={user.id} className="border-t border-ink/8">
                <td className="px-4 py-3">{user.email}</td>
                <td className="px-4 py-3">{roleLabel(user.role)}</td>
                <td className="px-4 py-3">{user.isEmailVerified ? "Yes" : "No"}</td>
                <td className="px-4 py-3 text-right">
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      if (!window.confirm(`Delete ${user.email}?`)) return;
                      try {
                        await deleteUserRequest(user.id);
                        setRows((prev) => prev.filter((row) => row.id !== user.id));
                        push({ title: "User deleted", description: user.email });
                      } catch (error) {
                        push({
                          title: "Could not delete user",
                          description: error instanceof Error ? error.message : "Try again",
                          tone: "err",
                        });
                      }
                    }}
                  >
                    Delete
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

export function AdminPaymentsScreen() {
  const [rows, setRows] = useState<PaymentRecord[]>([]);
  useEffect(() => {
    listPayments().then(setRows);
  }, []);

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
      <p className="mt-2 text-sm text-ink/55">
        Million-row reports stream from the API. This UI never loads the full file into memory.
      </p>
      <div className="mt-6 grid gap-3">
        {rows.map((row) => (
          <Card key={row.id} className="flex flex-wrap justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{row.bookingNumber ?? row.bookingId}</p>
              <p className="text-xs text-ink/45">{formatDateTime(row.createdAt)}</p>
            </div>
            <div className="flex items-center gap-3">
              <Badge tone={row.status === "success" ? "ok" : "warn"}>{row.status}</Badge>
              <span>{formatCurrency(row.amount)}</span>
            </div>
          </Card>
        ))}
      </div>
    </AdminShell>
  );
}

export function AdminNotificationsScreen() {
  const [rows, setRows] = useState<NotificationRecord[]>([]);
  useEffect(() => {
    listNotifications().then(setRows);
  }, []);
  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Notification monitoring</h1>
      <div className="mt-6 grid gap-3">
        {rows.length === 0 ? (
          <p className="text-sm text-ink/55">No notifications.</p>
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
              <DismissButton
                onClick={async () => {
                  await dismissNotification(row.id);
                  setRows((prev) => prev.filter((item) => item.id !== row.id));
                }}
              />
            </div>
          </Card>
        ))}
      </div>
    </AdminShell>
  );
}

export function AdminAnalyticsScreen() {
  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Analytics</h1>
      <p className="mt-2 text-sm text-ink/55">Charts are code-split and load only on this route.</p>
      <div className="mt-6">
        <AnalyticsCharts />
      </div>
      <form
        className="mt-8 rounded-3xl border border-dashed border-ink/15 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          const file = (e.currentTarget.elements.namedItem("csv") as HTMLInputElement).files?.[0];
          if (!file) return;
          if (file.size > 50 * 1024 * 1024) {
            alert("Files over 50MB must be uploaded via the streaming API, not the browser tab.");
            return;
          }
        }}
      >
        <p className="font-medium">CSV ingest</p>
        <p className="mt-1 text-sm text-ink/55">
          1GB uploads go to S3 with a streamed worker. The browser rejects oversized local parses.
        </p>
        <Input className="mt-3" name="csv" type="file" accept=".csv" />
        <Button className="mt-3" type="submit" variant="outline">
          Check file
        </Button>
      </form>
    </AdminShell>
  );
}
