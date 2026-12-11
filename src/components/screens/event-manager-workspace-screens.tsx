"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { EventDateTime } from "@/components/events/event-date-time";
import { AdminShell } from "@/components/layout/admin-shell";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import {
  createTicket,
  deleteTicketRequest,
  listAssignedEvents,
  listEventRegistrations,
  listManagedEventTickets,
  updateTicketRequest,
} from "@/lib/api/services";
import {
  dateTimeLocalToIso,
  dateTimeToLocalInput,
  validateTicketSaleDates,
} from "@/lib/date-time";
import { formatDateTime } from "@/lib/format";
import type { BookingRecord, EventRecord, TicketRecord } from "@/lib/types";
import { useToastStore } from "@/stores/toast-store";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

export function EventManagerDashboardScreen() {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listAssignedEvents(1, 50)
      .then((result) => {
        if (!active) return;
        setEvents(result.data);
        setTotal(result.pagination.total);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load assigned events");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Event Manager Dashboard</h1>
      <p className="mt-2 text-sm text-ink/55">Overview of events assigned to your account.</p>
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-ink/45">Assigned events</p>
          <p className="mt-2 font-display text-3xl">{total}</p>
        </Card>
        <Card className="flex items-center justify-between gap-3 p-5">
          <div>
            <p className="font-medium">Event registrations</p>
            <p className="mt-1 text-sm text-ink/55">Review registrations for your assigned events.</p>
          </div>
          <Link href="/event-manager/registrations" className="text-sm underline">Open</Link>
        </Card>
      </div>
      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="font-display text-2xl">My Assigned Events</h2>
        <Link href="/event-manager/events" className="text-sm underline">View all</Link>
      </div>
      <div className="mt-4 grid gap-3">
        {events.slice(0, 5).map((event) => (
          <Card key={event._id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{event.title}</p>
              <p className="text-sm text-ink/55">{event.city}</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 sm:gap-x-6">
                <EventDateTime label="Event Starts" value={event.startDate} />
                <EventDateTime label="Event Ends" value={event.endDate} />
              </div>
            </div>
            <Badge tone={event.status === "PUBLISHED" ? "ok" : "warn"}>{event.status}</Badge>
          </Card>
        ))}
        {!error && events.length === 0 ? <p className="text-sm text-ink/55">No events are assigned to you yet.</p> : null}
      </div>
    </AdminShell>
  );
}

export function EventManagerRegistrationsScreen() {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [eventPage, setEventPage] = useState(1);
  const [eventPages, setEventPages] = useState(1);
  const [eventId, setEventId] = useState("");
  const [registrations, setRegistrations] = useState<BookingRecord[]>([]);
  const [registrationsEventId, setRegistrationsEventId] = useState("");
  const [registrationPage, setRegistrationPage] = useState(1);
  const [registrationPages, setRegistrationPages] = useState(1);
  const [registrationSearch, setRegistrationSearch] = useState("");
  const [registrationLoading, setRegistrationLoading] = useState(false);
  const [error, setError] = useState("");
  const debouncedRegistrationSearch = useDebouncedValue(registrationSearch.trim());
  const loading = Boolean(eventId && registrationsEventId !== eventId && !error) || registrationLoading;

  useEffect(() => {
    let active = true;
    listAssignedEvents(eventPage, 50)
      .then((result) => {
        if (!active) return;
        setEvents(result.data);
        setEventPages(result.pagination.pages);
        setEventId((current) =>
          current && result.data.some((event) => event._id === current)
            ? current
            : result.data[0]?._id ?? "",
        );
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load assigned events");
      });
    return () => {
      active = false;
    };
  }, [eventPage]);

  useEffect(() => {
    if (!eventId) {
      return;
    }
    let active = true;
    listEventRegistrations(eventId, {
      page: registrationPage,
      limit: 50,
      q: debouncedRegistrationSearch,
    })
      .then((result) => {
        if (!active) return;
        setRegistrations(result.registrations ?? []);
        setRegistrationPages(result.pagination.pages);
        setRegistrationsEventId(eventId);
        setError("");
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Could not load event registrations");
        }
      })
      .finally(() => {
        if (active) setRegistrationLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedRegistrationSearch, eventId, registrationPage]);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Event Registrations</h1>
      <p className="mt-2 text-sm text-ink/55">Registrations are available only for your assigned events.</p>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <Field label="Assigned event">
          <Select value={eventId} onChange={(event) => {
            setError("");
            setRegistrationPage(1);
            setRegistrationLoading(true);
            setEventId(event.target.value);
          }} disabled={!events.length}>
            {events.map((event) => <option key={event._id} value={event._id}>{event.title}</option>)}
          </Select>
        </Field>
        {eventPages > 1 ? (
          <div className="flex items-center gap-2 text-sm">
            <Button size="sm" variant="outline" disabled={eventPage <= 1} onClick={() => setEventPage((page) => page - 1)}>Previous events</Button>
            <span>Page {eventPage} of {eventPages}</span>
            <Button size="sm" variant="outline" disabled={eventPage >= eventPages} onClick={() => setEventPage((page) => page + 1)}>Next events</Button>
          </div>
        ) : null}
      </div>
      <SearchInput
        className="mt-4"
        placeholder="Search booking ID, customer email, or status"
        value={registrationSearch}
        loading={loading || registrationSearch.trim() !== debouncedRegistrationSearch}
        onChange={(value) => {
          setRegistrationPage(1);
          setRegistrationLoading(true);
          setRegistrationSearch(value);
        }}
      />
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      {loading ? <p className="mt-4 text-sm text-ink/55">Loading registrations…</p> : null}
      <div className="mt-6 grid gap-3">
        {!loading && !error && eventId && registrationsEventId === eventId && registrations.length === 0 ? (
          <p className="text-sm text-ink/55">{debouncedRegistrationSearch ? "No registrations match your search." : "No registrations for this event."}</p>
        ) : null}
        {registrationsEventId === eventId ? registrations.map((registration) => (
          <Card key={registration._id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{registration.bookingNumber}</p>
              <p className="text-sm text-ink/55">{registration.eventTitle ?? "Event registration"}</p>
            </div>
            <Badge>{registration.status}</Badge>
          </Card>
        )) : null}
      </div>
      {registrationPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={registrationPage <= 1} onClick={() => { setRegistrationLoading(true); setRegistrationPage((page) => page - 1); }}>Previous</Button>
          <span>Page {registrationPage} of {registrationPages}</span>
          <Button size="sm" variant="outline" disabled={registrationPage >= registrationPages} onClick={() => { setRegistrationLoading(true); setRegistrationPage((page) => page + 1); }}>Next</Button>
        </div>
      ) : null}
    </AdminShell>
  );
}

export function EventManagerTicketsScreen() {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [eventPage, setEventPage] = useState(1);
  const [eventPages, setEventPages] = useState(1);
  const [eventId, setEventId] = useState("");
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [ticketPage, setTicketPage] = useState(1);
  const [ticketPages, setTicketPages] = useState(1);
  const [ticketSearch, setTicketSearch] = useState("");
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketRequest, setTicketRequest] = useState<{
    eventId: string;
    status: "loaded" | "error";
  } | null>(null);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ticketRefresh, setTicketRefresh] = useState(0);
  const debouncedTicketSearch = useDebouncedValue(ticketSearch.trim());
  const [dateErrors, setDateErrors] = useState<{
    saleStartDate?: string;
    saleEndDate?: string;
  }>({});
  const push = useToastStore((state) => state.push);

  useEffect(() => {
    let active = true;
    listAssignedEvents(eventPage, 50)
      .then((result) => {
        if (!active) return;
        setEvents(result.data);
        setEventPages(result.pagination.pages);
        setEventId((current) =>
          current && result.data.some((event) => event._id === current)
            ? current
            : result.data[0]?._id ?? "",
        );
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load assigned events");
      });
    return () => {
      active = false;
    };
  }, [eventPage]);

  useEffect(() => {
    if (!eventId) return;
    let active = true;
    listManagedEventTickets(eventId, {
      page: ticketPage,
      limit: 50,
      q: debouncedTicketSearch,
    })
      .then((result) => {
        if (!active) return;
        setTickets(result.data);
        setTicketPages(result.pagination.pages);
        setTicketRequest({ eventId, status: "loaded" });
        setError("");
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setTicketRequest({ eventId, status: "error" });
        setError(loadError instanceof Error ? loadError.message : "Could not load tickets");
      })
      .finally(() => {
        if (active) setTicketLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedTicketSearch, eventId, ticketPage, ticketRefresh]);

  const selectedEvent = events.find((event) => event._id === eventId);
  const loading = ticketLoading || Boolean(eventId && ticketRequest?.eventId !== eventId);

  async function submitTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!eventId) return;
    if (!selectedEvent) {
      setError("Choose an assigned event before creating a ticket.");
      return;
    }
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const saleStartDate = String(form.get("saleStartDate") ?? "");
    const saleEndDate = String(form.get("saleEndDate") ?? "");
    const validation = validateTicketSaleDates(
      saleStartDate,
      saleEndDate,
      selectedEvent.startDate,
    );
    setDateErrors(validation);
    if (Object.keys(validation).length > 0) return;
    setSaving(true);
    try {
      await createTicket(eventId, {
        name: String(form.get("name") ?? "").trim(),
        price: Number(form.get("price")),
        quantity: Number(form.get("quantity")),
        saleStartDate: dateTimeLocalToIso(saleStartDate),
        saleEndDate: dateTimeLocalToIso(saleEndDate),
      });
      setShowCreate(false);
      formElement.reset();
      setDateErrors({});
      push({ title: "Ticket created" });
      setTicketLoading(true);
      setTicketRefresh((version) => version + 1);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not create ticket");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Ticket Management</h1>
          <p className="mt-2 text-sm text-ink/55">Manage tickets for your assigned events.</p>
        </div>
        <Button variant="accent" disabled={!eventId} onClick={() => setShowCreate((current) => !current)}>
          {showCreate ? "Close" : "Add ticket"}
        </Button>
      </div>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <Field label="Assigned event">
          <Select value={eventId} onChange={(event) => { setTicketPage(1); setTicketLoading(true); setEventId(event.target.value); }} disabled={!events.length}>
            {events.map((event) => <option key={event._id} value={event._id}>{event.title}</option>)}
          </Select>
        </Field>
        {eventPages > 1 ? (
          <div className="flex items-center gap-2 text-sm">
            <Button size="sm" variant="outline" disabled={eventPage <= 1} onClick={() => setEventPage((page) => page - 1)}>Previous events</Button>
            <span>Page {eventPage} of {eventPages}</span>
            <Button size="sm" variant="outline" disabled={eventPage >= eventPages} onClick={() => setEventPage((page) => page + 1)}>Next events</Button>
          </div>
        ) : null}
      </div>
      <SearchInput
        className="mt-4"
        placeholder="Search tickets by name"
        value={ticketSearch}
        loading={loading || ticketSearch.trim() !== debouncedTicketSearch}
        onChange={(value) => {
          setTicketPage(1);
          setTicketLoading(true);
          setTicketSearch(value);
        }}
      />
      {showCreate && selectedEvent ? (
        <form className="mt-5 grid max-w-2xl gap-4 rounded-3xl border border-ink/8 bg-white/70 p-5 sm:grid-cols-2" onSubmit={submitTicket}>
          <h2 className="font-display text-2xl sm:col-span-2">New ticket for {selectedEvent.title}</h2>
          <Field label="Ticket name"><Input name="name" required maxLength={150} /></Field>
          <Field label="Price"><Input name="price" type="number" min={0} step="0.01" required /></Field>
          <Field label="Quantity"><Input name="quantity" type="number" min={1} required /></Field>
          <Field label="Sale starts" error={dateErrors.saleStartDate}>
            <Input
              name="saleStartDate"
              type="datetime-local"
              step="60"
              required
              aria-invalid={Boolean(dateErrors.saleStartDate)}
              onChange={() => setDateErrors({})}
            />
          </Field>
          <Field label="Sale ends" error={dateErrors.saleEndDate}>
            <Input
              name="saleEndDate"
              type="datetime-local"
              step="60"
              required
              aria-invalid={Boolean(dateErrors.saleEndDate)}
              onChange={() => setDateErrors({})}
            />
          </Field>
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Create ticket"}</Button>
        </form>
      ) : null}
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      {loading ? <p className="mt-4 text-sm text-ink/55">Loading tickets…</p> : null}
      <div className="mt-6 overflow-x-auto rounded-3xl border border-ink/8 bg-white/70">
        <table className="w-full min-w-[1000px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-ink/45">
            <tr>
              <th className="px-4 py-3">Ticket</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Quantity</th>
              <th className="px-4 py-3">Available</th>
              <th className="px-4 py-3">Sale starts</th>
              <th className="px-4 py-3">Sale ends</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {ticketRequest?.eventId === eventId && ticketRequest.status === "loaded" ? tickets.map((ticket) => (
              <ManagedTicketRow
                key={ticket._id}
                ticket={ticket}
                eventStartDate={selectedEvent?.startDate ?? ""}
                onSaved={() => {
                  push({ title: "Ticket updated" });
                  setTicketLoading(true);
                  setTicketRefresh((version) => version + 1);
                }}
                onDeleted={() => {
                  push({ title: "Ticket deleted" });
                  setTicketLoading(true);
                  setTicketRefresh((version) => version + 1);
                }}
                onError={(message) => push({ title: "Could not update ticket", description: message, tone: "err" })}
              />
            )) : null}
            {!loading && ticketRequest?.eventId === eventId && ticketRequest.status === "loaded" && tickets.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-7 text-center text-ink/55">{debouncedTicketSearch ? "No tickets match your search." : "No tickets for this event."}</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {ticketPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={ticketPage <= 1} onClick={() => { setTicketLoading(true); setTicketPage((page) => page - 1); }}>Previous</Button>
          <span>Page {ticketPage} of {ticketPages}</span>
          <Button size="sm" variant="outline" disabled={ticketPage >= ticketPages} onClick={() => { setTicketLoading(true); setTicketPage((page) => page + 1); }}>Next</Button>
        </div>
      ) : null}
    </AdminShell>
  );
}

function ManagedTicketRow({
  ticket,
  eventStartDate,
  onSaved,
  onDeleted,
  onError,
}: {
  ticket: TicketRecord;
  eventStartDate: string;
  onSaved: () => void;
  onDeleted: () => void;
  onError: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(ticket.name);
  const [price, setPrice] = useState(String(ticket.price));
  const [quantity, setQuantity] = useState(String(ticket.quantity));
  const [saleStartDate, setSaleStartDate] = useState(dateTimeToLocalInput(ticket.saleStartDate));
  const [saleEndDate, setSaleEndDate] = useState(dateTimeToLocalInput(ticket.saleEndDate));
  const [dateErrors, setDateErrors] = useState<{
    saleStartDate?: string;
    saleEndDate?: string;
  }>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    const originalSaleStart = dateTimeToLocalInput(ticket.saleStartDate);
    const originalSaleEnd = dateTimeToLocalInput(ticket.saleEndDate);
    const saleStartChanged = saleStartDate !== originalSaleStart;
    const saleEndChanged = saleEndDate !== originalSaleEnd;
    const dateChanged = saleStartChanged || saleEndChanged;
    if (dateChanged) {
      const validation = validateTicketSaleDates(
        saleStartDate,
        saleEndDate,
        eventStartDate,
        new Date(),
        saleStartChanged,
      );
      setDateErrors(validation);
      if (Object.keys(validation).length > 0) return;
    }
    setSaving(true);
    try {
      await updateTicketRequest(ticket._id, {
        name: name.trim(),
        price: Number(price),
        quantity: Number(quantity),
        ...(saleStartChanged ? { saleStartDate: dateTimeLocalToIso(saleStartDate) } : {}),
        ...(saleEndChanged ? { saleEndDate: dateTimeLocalToIso(saleEndDate) } : {}),
      });
      setEditing(false);
      onSaved();
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not update ticket");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ticket "${ticket.name}"?`)) return;
    setSaving(true);
    try {
      await deleteTicketRequest(ticket._id);
      onDeleted();
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not delete ticket");
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr className="border-t border-ink/8">
      <td className="px-4 py-3">{editing ? <Input value={name} onChange={(event) => setName(event.target.value)} required /> : ticket.name}</td>
      <td className="px-4 py-3">{editing ? <Input type="number" min={0} step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required /> : ticket.price}</td>
      <td className="px-4 py-3">{editing ? <Input type="number" min={1} value={quantity} onChange={(event) => setQuantity(event.target.value)} required /> : ticket.quantity}</td>
      <td className="px-4 py-3">{ticket.availableQuantity}</td>
      <td className="px-4 py-3">
        {editing ? (
          <div className="grid gap-1">
            <Input
              type="datetime-local"
              step="60"
              value={saleStartDate}
              onChange={(event) => {
                setSaleStartDate(event.target.value);
                setDateErrors({});
              }}
              aria-label="Ticket sale starts"
              aria-invalid={Boolean(dateErrors.saleStartDate)}
              required
            />
            {dateErrors.saleStartDate ? <p role="alert" className="text-xs text-red-600">{dateErrors.saleStartDate}</p> : null}
          </div>
        ) : <time>{formatDateTime(ticket.saleStartDate)}</time>}
      </td>
      <td className="px-4 py-3">
        {editing ? (
          <div className="grid gap-1">
            <Input
              type="datetime-local"
              step="60"
              value={saleEndDate}
              onChange={(event) => {
                setSaleEndDate(event.target.value);
                setDateErrors({});
              }}
              aria-label="Ticket sale ends"
              aria-invalid={Boolean(dateErrors.saleEndDate)}
              required
            />
            {dateErrors.saleEndDate ? <p role="alert" className="text-xs text-red-600">{dateErrors.saleEndDate}</p> : null}
          </div>
        ) : <time>{formatDateTime(ticket.saleEndDate)}</time>}
      </td>
      <td className="px-4 py-3">{ticket.status}</td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-2">
          {editing ? (
            <>
              <Button size="sm" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save"}</Button>
              <Button size="sm" variant="outline" disabled={saving} onClick={() => {
                setName(ticket.name);
                setPrice(String(ticket.price));
                setQuantity(String(ticket.quantity));
                setSaleStartDate(dateTimeToLocalInput(ticket.saleStartDate));
                setSaleEndDate(dateTimeToLocalInput(ticket.saleEndDate));
                setDateErrors({});
                setEditing(false);
              }}>Cancel</Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="outline" onClick={() => {
                setSaleStartDate(dateTimeToLocalInput(ticket.saleStartDate));
                setSaleEndDate(dateTimeToLocalInput(ticket.saleEndDate));
                setDateErrors({});
                setEditing(true);
              }}>Edit</Button>
              <Button size="sm" variant="danger" disabled={saving} onClick={() => void remove()}>Delete</Button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}
