"use client";

import { Form, Formik } from "formik";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CustomerShell } from "@/components/layout/customer-shell";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import {
  createSupportTicketRequest,
  addSupportMessage,
  getSupportTicket,
  listMyBookings,
  listSupportTickets,
} from "@/lib/api/services";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { BookingRecord, SupportTicketRecord } from "@/lib/types";
import { supportTicketSchema } from "@/lib/validation/schemas";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToastStore } from "@/stores/toast-store";

export function CustomerSupportScreen() {
  const push = useToastStore((s) => s.push);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const debouncedSearch = useDebouncedValue(search.trim());

  useEffect(() => {
    listMyBookings({ page: 1, limit: 50 })
      .then((result) => {
        if (!Array.isArray(result)) setBookings(result.data);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    listSupportTickets(page, debouncedSearch)
      .then((result) => {
        if (!active) return;
        setTickets(result.data);
        setPages(result.pagination.pages);
        setError("");
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load tickets");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, page, reloadKey]);

  return (
    <CustomerShell>
      <div>
        <h1 className="font-display text-4xl">Support</h1>
        <p className="mt-2 text-sm text-ink/55">
          Create a ticket for booking or payment issues.{" "}
          <Link href="/faq" className="underline">
            Check the FAQ
          </Link>{" "}
          first.
        </p>

        <Card className="mt-6 p-6">
          <h2 className="font-display text-2xl">New ticket</h2>
          <Formik
            initialValues={{ subject: "", description: "", bookingId: "" }}
            validationSchema={supportTicketSchema}
            onSubmit={async (values, helpers) => {
              try {
                await createSupportTicketRequest({
                  subject: values.subject.trim(),
                  description: values.description.trim(),
                  bookingId: values.bookingId.trim() || undefined,
                });
                helpers.resetForm();
                setReloadKey((value) => value + 1);
                push({ title: "Ticket submitted" });
              } catch (submitError) {
                helpers.setStatus(
                  submitError instanceof Error ? submitError.message : "Could not create ticket",
                );
              } finally {
                helpers.setSubmitting(false);
              }
            }}
          >
            {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status, setFieldValue }) => (
              <Form className="mt-4 grid gap-4" noValidate>
                <Field label="Subject" error={touched.subject ? errors.subject : undefined}>
                  <Input
                    name="subject"
                    value={values.subject}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.subject && errors.subject)}
                  />
                </Field>
                <Field label="Description" error={touched.description ? errors.description : undefined}>
                  <Textarea
                    name="description"
                    value={values.description}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.description && errors.description)}
                  />
                </Field>
                <Field label="Related booking (optional)">
                  <select
                    className="h-11 w-full rounded-xl border border-ink/12 bg-white/80 px-3 text-sm"
                    value={values.bookingId}
                    onChange={(event) => setFieldValue("bookingId", event.target.value)}
                  >
                    <option value="">None</option>
                    {bookings.map((booking) => (
                      <option key={booking._id} value={booking._id}>
                        {booking.bookingNumber} · {booking.eventTitle ?? booking.status}
                      </option>
                    ))}
                  </select>
                </Field>
                {status ? <p className="text-sm text-red-600">{status}</p> : null}
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Sending…" : "Submit ticket"}
                </Button>
              </Form>
            )}
          </Formik>
        </Card>

        <div className="mt-8">
          <h2 className="font-display text-2xl">Your tickets</h2>
          <SearchInput
            className="mt-4"
            placeholder="Search tickets"
            value={search}
            loading={loading || search.trim() !== debouncedSearch}
            onChange={(value) => {
              setPage(1);
              setLoading(true);
              setSearch(value);
            }}
          />
          {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
          <div className="mt-4 grid gap-3">
            {!loading && tickets.length === 0 ? (
              <p className="text-sm text-ink/55">
                {debouncedSearch ? "No tickets match your search." : "No tickets yet."}
              </p>
            ) : null}
            {tickets.map((ticket) => (
              <Card key={ticket._id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link href={`/customer/support/${ticket._id}`} className="font-medium underline">{ticket.subject}</Link>
                    <p className="mt-1 text-sm text-ink/65">{ticket.description}</p>
                    <p className="mt-2 text-xs text-ink/40">{formatDateTime(ticket.createdAt)}</p>
                    {ticket.resolution ? (
                      <p className="mt-2 text-sm text-ink/70">Resolution: {ticket.resolution}</p>
                    ) : null}
                  </div>
                  <Badge>{ticket.status}</Badge>
                </div>
              </Card>
            ))}
          </div>
          {pages > 1 ? (
            <div className="mt-4 flex items-center justify-end gap-3 text-sm">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                Previous
              </Button>
              <span>
                Page {page} of {pages}
              </span>
              <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>
                Next
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </CustomerShell>
  );
}

export function CustomerSupportTicketDetailsScreen({ ticketId }: { ticketId: string }) {
  const push = useToastStore((s) => s.push);
  const [data, setData] = useState<Awaited<ReturnType<typeof getSupportTicket>> | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await getSupportTicket(ticketId));
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load ticket");
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <CustomerShell>
      {loading ? <p className="text-sm text-ink/55">Loading ticket…</p> : null}
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
      {data ? (
        <div>
          <Link href="/customer/support" className="text-sm underline">← My support tickets</Link>
          <h1 className="mt-3 font-display text-4xl">{data.ticket.subject}</h1>
          <div className="mt-3 flex gap-2">
            <Badge>{data.ticket.status}</Badge>
            <Badge>{data.ticket.priority}</Badge>
          </div>
          <Card className="mt-6 p-5">
            <p className="text-sm">{data.ticket.description}</p>
          </Card>
          <Card className="mt-4 p-5">
            <h2 className="font-display text-2xl">Conversation</h2>
            <div className="mt-4 grid gap-3">
              {data.messages.map((item) => (
                <div key={item._id} className="rounded-xl bg-ink/[0.04] p-3">
                  <p className="text-sm">{item.message}</p>
                  <p className="mt-2 text-xs text-ink/45">{formatDateTime(item.createdAt)}</p>
                </div>
              ))}
              {!data.messages.length ? <p className="text-sm text-ink/55">No responses yet.</p> : null}
            </div>
            {data.ticket.status !== "closed" ? (
              <div className="mt-5 grid gap-3">
                <Textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Reply to support…" />
                <Button
                  disabled={!message.trim()}
                  onClick={async () => {
                    try {
                      await addSupportMessage(ticketId, { message: message.trim(), visibility: "customer" });
                      setMessage("");
                      await reload();
                      push({ title: "Reply sent" });
                    } catch (sendError) {
                      push({
                        title: "Could not send reply",
                        description: sendError instanceof Error ? sendError.message : "Try again",
                        tone: "err",
                      });
                    }
                  }}
                >
                  Send reply
                </Button>
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}
    </CustomerShell>
  );
}

export function CustomerPaymentsScreen() {
  const [rows, setRows] = useState<
    Awaited<ReturnType<typeof import("@/lib/api/services").listMyPayments>>["data"]
  >([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    import("@/lib/api/services")
      .then(({ listMyPayments }) => listMyPayments({ page, limit: 20 }))
      .then((result) => {
        if (!active) return;
        setRows(result.data);
        setPages(result.pagination.pages);
        setError("");
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load payments");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page]);

  return (
    <CustomerShell>
      <div>
        <h1 className="font-display text-4xl">My payments</h1>
        <p className="mt-2 text-sm text-ink/55">Payments tied to your bookings.</p>
        {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
        <div className="mt-6 grid gap-3">
          {loading ? <p className="text-sm text-ink/55">Loading…</p> : null}
          {!loading && rows.length === 0 ? <p className="text-sm text-ink/55">No payments yet.</p> : null}
          {rows.map((payment) => (
            <Card key={payment.id} className="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium">{payment.bookingNumber ?? payment.bookingId}</p>
                <p className="text-sm text-ink/55">{formatDateTime(payment.createdAt)}</p>
              </div>
              <div className="flex items-center gap-3">
                <Badge>{payment.status}</Badge>
                <span>{formatCurrency(payment.amount, payment.currency)}</span>
              </div>
            </Card>
          ))}
        </div>
        {pages > 1 ? (
          <div className="mt-4 flex items-center justify-end gap-3 text-sm">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => {
                setLoading(true);
                setPage((value) => value - 1);
              }}
            >
              Previous
            </Button>
            <span>
              Page {page} of {pages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= pages}
              onClick={() => {
                setLoading(true);
                setPage((value) => value + 1);
              }}
            >
              Next
            </Button>
          </div>
        ) : null}
      </div>
    </CustomerShell>
  );
}

export function CustomerWishlistScreen() {
  const [events, setEvents] = useState<Awaited<ReturnType<typeof import("@/lib/api/services").listWishlist>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const push = useToastStore((s) => s.push);

  const load = () =>
    import("@/lib/api/services")
      .then(({ listWishlist }) => listWishlist())
      .then((rows) => {
        setEvents(rows);
        setError("");
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Could not load wishlist");
      })
      .finally(() => setLoading(false));

  useEffect(() => {
    let active = true;
    import("@/lib/api/services")
      .then(({ listWishlist }) => listWishlist())
      .then((rows) => {
        if (!active) return;
        setEvents(rows);
        setError("");
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load wishlist");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <CustomerShell>
      <div>
        <h1 className="font-display text-4xl">Wishlist</h1>
        <p className="mt-2 text-sm text-ink/55">Events you saved for later.</p>
        {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
        <div className="mt-6 grid gap-3">
          {loading ? <p className="text-sm text-ink/55">Loading…</p> : null}
          {!loading && events.length === 0 ? <p className="text-sm text-ink/55">No saved events.</p> : null}
          {events.map((event) => (
            <Card key={event._id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Link href={`/events/${event._id}`} className="font-medium underline">
                  {event.title}
                </Link>
                <p className="text-sm text-ink/55">
                  {event.city}
                  {event.category ? ` · ${event.category}` : ""}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const { toggleWishlist } = await import("@/lib/api/services");
                  await toggleWishlist(event._id);
                  push({ title: "Removed from wishlist" });
                  load();
                }}
              >
                Remove
              </Button>
            </Card>
          ))}
        </div>
      </div>
    </CustomerShell>
  );
}

function qrUrl(payload: string) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(payload)}`;
}

export function CustomerTicketsScreen() {
  const [rows, setRows] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listMyBookings({ page: 1, limit: 50 })
      .then((result) => {
        if (!active) return;
        const data = Array.isArray(result) ? result : result.data;
        setRows(
          data.filter(
            (booking) => booking.status === "CONFIRMED" && booking.paymentStatus === "SUCCESS",
          ),
        );
        setError("");
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load tickets");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <CustomerShell>
      <div>
        <h1 className="font-display text-4xl">My tickets</h1>
        <p className="mt-2 text-sm text-ink/55">QR e-tickets for confirmed paid bookings.</p>
        {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
        <div className="mt-6 grid gap-4">
          {loading ? <p className="text-sm text-ink/55">Loading…</p> : null}
          {!loading && rows.length === 0 ? (
            <Card className="p-5">
              <p className="text-sm text-ink/55">No confirmed tickets yet.</p>
              <Link href="/events" className="mt-3 inline-block text-sm underline">
                Browse events
              </Link>
            </Card>
          ) : null}
          {rows.map((booking) => (
            <Card key={booking._id} className="p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-display text-2xl">{booking.eventTitle ?? booking.bookingNumber}</p>
                  <p className="mt-1 text-sm text-ink/55">
                    {booking.bookingNumber} · {formatDateTime(booking.createdAt)}
                  </p>
                  <div className="mt-3 grid gap-2">
                    {booking.items.map((item) => (
                      <p key={item.ticketId} className="text-sm">
                        {item.ticketName} × {item.quantity} · {formatCurrency(item.totalPrice)}
                      </p>
                    ))}
                  </div>
                  <Link href={`/bookings/${booking._id}`} className="mt-3 inline-block text-sm underline">
                    Open booking / invoice
                  </Link>
                </div>
                <div className="flex flex-wrap gap-3">
                  {booking.items.map((item) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={item.ticketId}
                      src={qrUrl(`${booking.bookingNumber}|${item.ticketId}|${item.ticketName}|${item.quantity}`)}
                      alt={`QR for ${item.ticketName}`}
                      width={120}
                      height={120}
                      className="rounded-2xl border border-ink/10 bg-white p-2"
                    />
                  ))}
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </CustomerShell>
  );
}
