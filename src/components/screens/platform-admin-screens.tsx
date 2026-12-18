"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/layout/admin-shell";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import {
  getPlatformSettings,
  listAuditEvents,
  listEventReports,
  listRolePermissions,
  listSupportTickets,
  listSupportQueue,
  getSupportTicket,
  addSupportMessage,
  reviewEventReport,
  updatePlatformSettings,
  updateSupportTicket,
} from "@/lib/api/services";
import type {
  AuditLogRecord,
  PlatformSettingsRecord,
  SupportTicketRecord,
  UserRole,
} from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { roleLabel } from "@/lib/roles";
import { useToastStore } from "@/stores/toast-store";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useAuthStore } from "@/stores/auth-store";

type EventReport = {
  _id: string;
  eventId: { _id: string; title: string; organizationId: string; status: string };
  reporterId: { _id: string; email: string };
  reason: string;
  status: string;
  createdAt: string;
};

export function AdminEventReportsScreen() {
  const [reports, setReports] = useState<EventReport[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim());
  const requestId = useRef(0);
  const push = useToastStore((state) => state.push);

  const reload = useCallback(() => {
    const request = ++requestId.current;
    listEventReports({ page, limit: 20, q: debouncedSearch }).then((result) => {
      if (request !== requestId.current) return;
      setReports(result.data);
      setTotalPages(result.pagination.pages);
      setError("");
    }).catch((err: unknown) => {
      if (request === requestId.current) setError(err instanceof Error ? err.message : "Could not load event reports");
    }).finally(() => {
      if (request === requestId.current) setLoading(false);
    });
  }, [debouncedSearch, page]);

  useEffect(() => {
    reload();
    return () => { requestId.current += 1; };
  }, [reload]);

  async function review(
    report: EventReport,
    status: "under_review" | "dismissed" | "actioned",
    eventAction?: "unpublish" | "cancel",
  ) {
    const reviewNote = window.prompt(
      status === "under_review" ? "Add an optional review note:" : "Review note (required, at least 5 characters):",
    ) ?? undefined;
    if (status !== "under_review" && (!reviewNote || reviewNote.trim().length < 5)) return;
    try {
      await reviewEventReport(report._id, { status, reviewNote: reviewNote?.trim() || undefined, eventAction });
      push({ title: status === "dismissed" ? "Report dismissed" : "Event action recorded" });
      setLoading(true);
      reload();
    } catch (err) {
      push({
        title: "Could not review event report",
        description: err instanceof Error ? err.message : "Try again",
        tone: "err",
      });
    }
  }

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Event reports</h1>
      <p className="mt-2 text-sm text-ink/55">Review reports submitted against events across the platform.</p>
      <SearchInput
        className="mt-4"
        placeholder="Search event title, report, or reporter email"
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
        {!loading && reports.length === 0 && !error ? <p className="text-sm text-ink/55">{debouncedSearch ? "No reports match your search." : "No reports to review."}</p> : null}
        {reports.map((report) => (
          <Card key={report._id} className="flex flex-wrap items-start justify-between gap-4 p-4">
            <div className="min-w-[220px] flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-medium">{report.eventId?.title ?? "Event unavailable"}</h2>
                <Badge>{report.status}</Badge>
              </div>
              <p className="mt-1 text-sm text-ink/60">{report.reason}</p>
              <p className="mt-1 text-xs text-ink/45">
                Reported by {report.reporterId?.email ?? "Unknown"} · {formatDateTime(report.createdAt)}
              </p>
            </div>
            {report.status === "open" || report.status === "under_review" ? (
              <div className="flex flex-wrap gap-2">
                {report.status === "open" ? (
                  <Button size="sm" variant="outline" onClick={() => review(report, "under_review")}>Start review</Button>
                ) : (
                  <>
                    <Button size="sm" variant="outline" onClick={() => review(report, "dismissed")}>Dismiss</Button>
                    <Button size="sm" variant="outline" onClick={() => review(report, "actioned", "unpublish")}>Unpublish event</Button>
                    <Button size="sm" variant="danger" onClick={() => review(report, "actioned", "cancel")}>Cancel event</Button>
                  </>
                )}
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

export function AdminRolesScreen() {
  const [roles, setRoles] = useState<Array<{ role: UserRole; permissions: string[] }>>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    listRolePermissions().then(setRoles).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Could not load role permissions");
    });
  }, []);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Roles & permissions</h1>
      <p className="mt-2 text-sm text-ink/55">
        Platform roles and permissions are managed in backend policy code. This page is read-only.
      </p>
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {roles.map(({ role, permissions }) => (
          <Card key={role} className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl">{roleLabel(role)}</h2>
              <Badge>{permissions.length} permissions</Badge>
            </div>
            <ul className="mt-4 grid gap-2 text-sm text-ink/65">
              {permissions.map((permission) => <li key={permission}>{permission}</li>)}
            </ul>
          </Card>
        ))}
      </div>
    </AdminShell>
  );
}

export function AdminSupportScreen() {
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<SupportTicketRecord["status"] | "">("");
  const [priorityFilter, setPriorityFilter] = useState<SupportTicketRecord["priority"] | "">("");
  const [queue, setQueue] = useState<"all" | "mine" | "unassigned">("all");
  const debouncedSearch = useDebouncedValue(search.trim());
  const requestId = useRef(0);
  const push = useToastStore((state) => state.push);

  const reload = useCallback(() => {
    const request = ++requestId.current;
    listSupportQueue({
      page,
      q: debouncedSearch,
      status: statusFilter || undefined,
      priority: priorityFilter || undefined,
      queue,
    }).then((result) => {
      if (request !== requestId.current) return;
      setTickets(result.data);
      setTotalPages(result.pagination.pages);
      setError("");
    }).catch((err: unknown) => {
      if (request === requestId.current) setError(err instanceof Error ? err.message : "Could not load support tickets");
    }).finally(() => {
      if (request === requestId.current) setLoading(false);
    });
  }, [debouncedSearch, page, priorityFilter, queue, statusFilter]);

  useEffect(() => {
    reload();
    return () => { requestId.current += 1; };
  }, [reload]);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Support tickets</h1>
      <SearchInput
        className="mt-4"
        placeholder="Search subject, description, booking, or customer email"
        value={search}
        loading={loading || search.trim() !== debouncedSearch}
        onChange={(value) => {
          setPage(1);
          setLoading(true);
          setSearch(value);
        }}
      />
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <Select aria-label="Queue" value={queue} onChange={(event) => { setQueue(event.target.value as "all" | "mine" | "unassigned"); setPage(1); }}>
          <option value="all">All tickets</option>
          <option value="mine">Assigned to me</option>
          <option value="unassigned">Unassigned</option>
        </Select>
        <Select aria-label="Status filter" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value as SupportTicketRecord["status"] | ""); setPage(1); }}>
          <option value="">All statuses</option>
          {["open", "in_progress", "waiting", "resolved", "closed"].map((item) => <option key={item} value={item}>{item}</option>)}
        </Select>
        <Select aria-label="Priority filter" value={priorityFilter} onChange={(event) => { setPriorityFilter(event.target.value as SupportTicketRecord["priority"] | ""); setPage(1); }}>
          <option value="">All priorities</option>
          {["low", "normal", "high", "urgent"].map((item) => <option key={item} value={item}>{item}</option>)}
        </Select>
      </div>
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      <div className="mt-6 grid gap-3">
        {!loading && tickets.length === 0 && !error ? <p className="text-sm text-ink/55">{debouncedSearch ? "No tickets match your search." : "No support tickets."}</p> : null}
        {tickets.map((ticket) => (
          <SupportTicketCard
            key={ticket._id}
            ticket={ticket}
            onSaved={() => {
              push({ title: "Support ticket updated" });
              setLoading(true);
              reload();
            }}
            onError={(message) => push({ title: "Could not update ticket", description: message, tone: "err" })}
          />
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

function SupportTicketCard({
  ticket,
  onSaved,
  onError,
}: {
  ticket: SupportTicketRecord;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [status, setStatus] = useState(ticket.status);
  const [priority, setPriority] = useState(ticket.priority);
  const [resolution, setResolution] = useState(ticket.resolution ?? "");
  const [saving, setSaving] = useState(false);
  const userEmail = typeof ticket.userId === "string" ? ticket.userId : ticket.userId?.email;
  const organizationName = typeof ticket.organizationId === "string"
    ? ticket.organizationId
    : ticket.organizationId?.name;

  return (
    <Card className="grid gap-4 p-4 lg:grid-cols-[1fr_auto]">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/admin/support/${ticket._id}`} className="font-medium underline">{ticket.subject}</Link>
          <Badge>{ticket.status}</Badge>
          <Badge>{ticket.priority}</Badge>
        </div>
        <p className="mt-2 whitespace-pre-wrap text-sm text-ink/65">{ticket.description}</p>
        <p className="mt-2 text-xs text-ink/45">
          {userEmail ?? "Unknown user"}{organizationName ? ` · ${organizationName}` : ""} · {formatDateTime(ticket.createdAt)}
        </p>
        <Textarea
          className="mt-3"
          placeholder="Resolution or internal response"
          value={resolution}
          onChange={(event) => setResolution(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-start gap-2 lg:w-64 lg:flex-col">
        <Select aria-label="Ticket status" value={status} onChange={(event) => setStatus(event.target.value as SupportTicketRecord["status"])}>
          {["open", "in_progress", "waiting", "resolved", "closed"].map((item) => <option key={item} value={item}>{item}</option>)}
        </Select>
        <Select aria-label="Ticket priority" value={priority} onChange={(event) => setPriority(event.target.value as SupportTicketRecord["priority"])}>
          {["low", "normal", "high", "urgent"].map((item) => <option key={item} value={item}>{item}</option>)}
        </Select>
        <Button
          size="sm"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await updateSupportTicket(ticket._id, { status, priority, resolution: resolution.trim() || undefined });
              onSaved();
            } catch (err) {
              onError(err instanceof Error ? err.message : "Try again");
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? "Saving…" : "Save ticket"}
        </Button>
      </div>
    </Card>
  );
}

export function SupportTicketDetailsScreen({ ticketId }: { ticketId: string }) {
  const actor = useAuthStore((state) => state.user);
  const push = useToastStore((state) => state.push);
  const [data, setData] = useState<Awaited<ReturnType<typeof getSupportTicket>> | null>(null);
  const [status, setStatus] = useState<SupportTicketRecord["status"]>("open");
  const [priority, setPriority] = useState<SupportTicketRecord["priority"]>("normal");
  const [category, setCategory] = useState<NonNullable<SupportTicketRecord["category"]>>("general");
  const [resolution, setResolution] = useState("");
  const [message, setMessage] = useState("");
  const [visibility, setVisibility] = useState<"customer" | "internal">("customer");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getSupportTicket(ticketId);
      setData(result);
      setStatus(result.ticket.status);
      setPriority(result.ticket.priority);
      setCategory(result.ticket.category ?? "general");
      setResolution(result.ticket.resolution ?? "");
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

  if (loading) return <AdminShell><p className="text-sm text-ink/55">Loading ticket…</p></AdminShell>;
  if (error) return <AdminShell><p role="alert" className="text-sm text-red-600">{error}</p></AdminShell>;
  if (!data) return null;

  const customer = typeof data.ticket.userId === "string"
    ? data.ticket.userId
    : data.ticket.userId.email;

  return (
    <AdminShell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/support" className="text-sm underline">← Support queue</Link>
          <h1 className="mt-3 font-display text-4xl">{data.ticket.subject}</h1>
          <p className="mt-2 text-sm text-ink/55">{customer}</p>
        </div>
        <Badge>{data.ticket.status}</Badge>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="grid gap-4">
          <Card className="p-5">
            <p className="text-xs uppercase tracking-[0.16em] text-ink/45">Customer request</p>
            <p className="mt-3 whitespace-pre-wrap text-sm">{data.ticket.description}</p>
            {data.booking ? (
              <div className="mt-4 rounded-xl border border-ink/8 p-3 text-sm">
                <p className="font-medium">Related booking · {data.booking.bookingNumber}</p>
                <p className="mt-1 text-ink/55">{data.booking.eventTitle ?? data.booking.eventId} · {data.booking.status} · {data.booking.paymentStatus}</p>
              </div>
            ) : null}
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-2xl">Conversation</h2>
            <div className="mt-4 grid gap-3">
              {data.messages
                .filter((item) => item.visibility === "customer")
                .map((item) => (
                  <div key={item._id} className="rounded-xl bg-ink/[0.04] p-3">
                    <p className="text-sm">{item.message}</p>
                    <p className="mt-2 text-xs text-ink/45">{typeof item.senderId === "string" ? item.senderRole : item.senderId.email} · {formatDateTime(item.createdAt)}</p>
                  </div>
                ))}
              {!data.messages.some((item) => item.visibility === "customer") ? (
                <p className="text-sm text-ink/55">No public replies yet.</p>
              ) : null}
            </div>
            {data.messages.some((item) => item.visibility === "internal") ? (
              <div className="mt-5">
                <h3 className="text-sm font-medium">Internal notes</h3>
                <div className="mt-2 grid gap-2">
                  {data.messages.filter((item) => item.visibility === "internal").map((item) => (
                    <div key={item._id} className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                      <p className="text-sm">{item.message}</p>
                      <p className="mt-2 text-xs text-ink/45">{formatDateTime(item.createdAt)}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="mt-5 grid gap-3">
              <Select value={visibility} onChange={(event) => setVisibility(event.target.value as "customer" | "internal")} aria-label="Message visibility">
                <option value="customer">Customer response</option>
                <option value="internal">Internal note</option>
              </Select>
              <Textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder={visibility === "customer" ? "Write a response…" : "Add an internal note…"} />
              <Button
                disabled={!message.trim()}
                onClick={async () => {
                  try {
                    await addSupportMessage(ticketId, { message: message.trim(), visibility });
                    setMessage("");
                    await reload();
                    push({ title: visibility === "customer" ? "Response sent" : "Internal note added" });
                  } catch (sendError) {
                    push({ title: "Could not add response", description: sendError instanceof Error ? sendError.message : "Try again", tone: "err" });
                  }
                }}
              >
                {visibility === "customer" ? "Send response" : "Add note"}
              </Button>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-2xl">History</h2>
            <div className="mt-3 grid gap-2">
              {data.history.map((item) => (
                <p key={item._id} className="text-sm text-ink/65">
                  {item.action} · {typeof item.actorId === "string" ? item.actorRole : item.actorId.email} · {formatDateTime(item.createdAt)}
                </p>
              ))}
              {!data.history.length ? <p className="text-sm text-ink/55">No history recorded.</p> : null}
            </div>
          </Card>
        </div>

        <Card className="h-fit p-5">
          <h2 className="font-display text-2xl">Manage</h2>
          <div className="mt-4 grid gap-3">
            <Select aria-label="Ticket status" value={status} onChange={(event) => setStatus(event.target.value as SupportTicketRecord["status"])}>
              {["open", "in_progress", "waiting", "resolved", "closed"].map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
            <Select aria-label="Ticket priority" value={priority} onChange={(event) => setPriority(event.target.value as SupportTicketRecord["priority"])}>
              {["low", "normal", "high", "urgent"].map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
            <Select aria-label="Ticket category" value={category} onChange={(event) => setCategory(event.target.value as NonNullable<SupportTicketRecord["category"]>)}>
              {["general", "booking", "payment", "refund", "event", "account", "technical"].map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
            <Textarea value={resolution} onChange={(event) => setResolution(event.target.value)} placeholder="Resolution" />
            <Button
              onClick={async () => {
                try {
                  await updateSupportTicket(ticketId, {
                    status,
                    priority,
                    category,
                    resolution: resolution.trim() || undefined,
                    ...(actor?.role === "support_agent" ? { assignedTo: actor.id } : {}),
                  });
                  await reload();
                  push({ title: "Support ticket updated" });
                } catch (updateError) {
                  push({ title: "Could not update ticket", description: updateError instanceof Error ? updateError.message : "Try again", tone: "err" });
                }
              }}
            >
              Save ticket
            </Button>
          </div>
        </Card>
      </div>
    </AdminShell>
  );
}

export function AdminAuditScreen() {
  const [events, setEvents] = useState<AuditLogRecord[]>([]);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebouncedValue(search.trim());
  const requestId = useRef(0);

  useEffect(() => {
    const request = ++requestId.current;
    listAuditEvents(page, debouncedSearch).then((result) => {
      if (request !== requestId.current) return;
      setEvents(result.data);
      setTotalPages(result.pagination.pages);
      setError("");
    }).catch((err: unknown) => {
      if (request === requestId.current) setError(err instanceof Error ? err.message : "Could not load audit log");
    }).finally(() => {
      if (request === requestId.current) setLoading(false);
    });
    return () => { requestId.current += 1; };
  }, [debouncedSearch, page]);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Audit log</h1>
      <p className="mt-2 text-sm text-ink/55">Recent privileged platform changes and security-sensitive actions.</p>
      <SearchInput
        className="mt-4"
        placeholder="Search actor, action, target, or reason"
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
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-ink/45">
            <tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Target</th><th className="px-4 py-3">Reason</th></tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event._id} className="border-t border-ink/8">
                <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(event.createdAt)}</td>
                <td className="px-4 py-3">{event.actorEmail}</td>
                <td className="px-4 py-3">{event.action}</td>
                <td className="px-4 py-3">{event.targetType}{event.targetId ? ` · ${event.targetId}` : ""}</td>
                <td className="px-4 py-3">{event.reason ?? "—"}</td>
              </tr>
            ))}
            {!loading && events.length === 0 && !error ? <tr><td className="px-4 py-6 text-ink/50" colSpan={5}>{debouncedSearch ? "No audit events match your search." : "No audit events."}</td></tr> : null}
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

export function AdminSettingsScreen() {
  const [settings, setSettings] = useState<PlatformSettingsRecord | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const push = useToastStore((state) => state.push);

  useEffect(() => {
    getPlatformSettings().then(setSettings).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Could not load platform settings");
    });
  }, []);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Platform settings</h1>
      <p className="mt-2 text-sm text-ink/55">Global booking policy, commission, support and notification configuration.</p>
      {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
      {!settings && !error ? <Card className="mt-6 h-40 animate-pulse" /> : null}
      {settings ? (
        <form
          className="mt-6 grid max-w-xl gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setSaving(true);
            try {
              const saved = await updatePlatformSettings({
                bookingHoldMinutes: Number(form.get("bookingHoldMinutes")),
                commissionRateBps: Number(form.get("commissionRateBps")),
                supportEmail: String(form.get("supportEmail") ?? "").trim() || null,
                notificationsEnabled: form.get("notificationsEnabled") === "on",
              });
              setSettings(saved);
              push({ title: "Platform settings saved" });
            } catch (err) {
              push({
                title: "Could not save settings",
                description: err instanceof Error ? err.message : "Try again",
                tone: "err",
              });
            } finally {
              setSaving(false);
            }
          }}
        >
          <Field label="Booking hold (minutes)" hint="Allowed range: 1–120.">
            <Input name="bookingHoldMinutes" type="number" min={1} max={120} defaultValue={settings.bookingHoldMinutes} required />
          </Field>
          <Field label="Commission (basis points)" hint="100 basis points = 1%.">
            <Input name="commissionRateBps" type="number" min={0} max={10000} defaultValue={settings.commissionRateBps} required />
          </Field>
          <Field label="Support email">
            <Input name="supportEmail" type="email" defaultValue={settings.supportEmail ?? ""} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input name="notificationsEnabled" type="checkbox" defaultChecked={settings.notificationsEnabled} />
            Enable platform notifications
          </label>
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save settings"}</Button>
        </form>
      ) : null}
    </AdminShell>
  );
}
