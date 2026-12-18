"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/layout/admin-shell";
import { CustomerShell } from "@/components/layout/customer-shell";
import { Badge, Card } from "@/components/ui/card";
import {
  getSupportDashboard,
  listMyBookings,
  listNotifications,
  listWishlist,
} from "@/lib/api/services";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { BookingRecord, EventRecord, NotificationRecord, SupportTicketRecord } from "@/lib/types";

const HOLD_STATUSES = new Set(["PENDING", "RESERVED", "PAYMENT_PENDING"]);
const CLOSED_STATUSES = new Set(["CANCELLED", "FAILED", "EXPIRED"]);

function holdMsLeft(booking: BookingRecord) {
  if (!HOLD_STATUSES.has(booking.status) || !booking.expiresAt) return null;
  return Math.max(0, new Date(booking.expiresAt).getTime() - Date.now());
}

function formatCountdown(ms: number) {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function CustomerDashboardScreen() {
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [alerts, setAlerts] = useState<NotificationRecord[]>([]);
  const [wishlist, setWishlist] = useState<EventRecord[]>([]);
  const [now, setNow] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      listMyBookings({ page: 1, limit: 50 }).catch(() => null),
      listNotifications({ page: 1, limit: 10 }).catch(() => null),
      listWishlist().catch(() => [] as EventRecord[]),
    ]).then(([bookingResult, notificationResult, wish]) => {
      if (!active) return;
      if (bookingResult && !Array.isArray(bookingResult)) setBookings(bookingResult.data);
      if (notificationResult && !Array.isArray(notificationResult)) setAlerts(notificationResult.data);
      setWishlist(Array.isArray(wish) ? wish.slice(0, 4) : []);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const openHold = useMemo(
    () => bookings.find((booking) => HOLD_STATUSES.has(booking.status) && holdMsLeft(booking)),
    // re-evaluate countdown each tick
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings, now],
  );

  const upcoming = useMemo(
    () =>
      bookings.find(
        (booking) =>
          booking.status === "CONFIRMED" && booking.paymentStatus === "SUCCESS",
      ),
    [bookings],
  );

  const unread = alerts.filter((item) => !item.read).length;
  const holdLeft = openHold ? holdMsLeft(openHold) : null;

  return (
    <CustomerShell>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Dashboard</h1>
          <p className="mt-2 text-sm text-ink/55">Your next event, open holds, and quick actions.</p>
        </div>
      </div>

      {loading ? <p className="mt-6 text-sm text-ink/55">Loading…</p> : null}

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Card className="p-5 md:col-span-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/45">Next up</p>
          {upcoming ? (
            <>
              <h2 className="mt-2 font-display text-2xl">{upcoming.eventTitle ?? upcoming.bookingNumber}</h2>
              <p className="mt-1 text-sm text-ink/55">
                {upcoming.bookingNumber} · {formatCurrency(upcoming.totalAmount)}
              </p>
              <Link href={`/bookings/${upcoming._id}`} className="mt-3 inline-block text-sm underline">
                Open booking
              </Link>
            </>
          ) : (
            <p className="mt-3 text-sm text-ink/55">No confirmed bookings yet. Browse events to get started.</p>
          )}
        </Card>
        <Card className="p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/45">Alerts</p>
          <p className="mt-2 font-display text-3xl">{unread}</p>
          <p className="text-sm text-ink/55">unread</p>
          <Link href="/notifications" className="mt-3 inline-block text-sm underline">
            View inbox
          </Link>
        </Card>
      </div>

      {openHold && holdLeft !== null ? (
        <Card className="mt-4 flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">Open hold · {openHold.bookingNumber}</p>
            <p className="text-sm text-ink/55">{openHold.eventTitle ?? "Complete payment before it expires"}</p>
          </div>
          <div className="flex items-center gap-3">
            <Badge tone="warn">{formatCountdown(holdLeft)} left</Badge>
            <Link href={`/payment?bookingId=${openHold._id}`}>
              <span className="text-sm underline">Pay now</span>
            </Link>
          </div>
        </Card>
      ) : null}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { href: "/events", title: "Browse events", body: "Find something to attend." },
          { href: "/bookings", title: "My bookings", body: "Tickets, cancels, refunds." },
          { href: "/customer/tickets", title: "My tickets", body: "QR e-tickets for confirmed bookings." },
          { href: "/customer/support", title: "Support", body: "Ask for help or track tickets." },
          { href: "/customer/payments", title: "Payments", body: "Your payment history." },
          { href: "/customer/wishlist", title: "Wishlist", body: "Saved events." },
          { href: "/profile", title: "Profile", body: "Name, phone, password." },
          { href: "/faq", title: "FAQ", body: "Common answers." },
          { href: "/notifications", title: "Alerts", body: "Booking and payment notices." },
        ].map((item) => (
          <Link key={item.href} href={item.href}>
            <Card className="h-full p-5 transition hover:bg-white">
              <h2 className="font-display text-2xl">{item.title}</h2>
              <p className="mt-2 text-sm text-ink/55">{item.body}</p>
            </Card>
          </Link>
        ))}
      </div>

      {wishlist.length ? (
        <div className="mt-8">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-display text-2xl">Wishlist</h2>
            <Link href="/customer/wishlist" className="text-sm underline">
              See all
            </Link>
          </div>
          <div className="mt-3 grid gap-2">
            {wishlist.map((event) => (
              <Link key={event._id} href={`/events/${event._id}`} className="text-sm underline">
                {event.title} · {event.city}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {bookings.filter((b) => !CLOSED_STATUSES.has(b.status)).length ? (
        <div className="mt-8">
          <h2 className="font-display text-2xl">Recent bookings</h2>
          <div className="mt-3 grid gap-2">
            {bookings.slice(0, 5).map((booking) => (
              <Link
                key={booking._id}
                href={`/bookings/${booking._id}`}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span>
                  {booking.eventTitle ?? booking.bookingNumber} · {formatDateTime(booking.createdAt)}
                </span>
                <Badge tone={booking.status === "CONFIRMED" ? "ok" : "warn"}>{booking.status}</Badge>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </CustomerShell>
  );
}

export function SupportDashboardScreen() {
  const [metrics, setMetrics] = useState<{
    total: number;
    open: number;
    inProgress: number;
    waiting: number;
    resolved: number;
    closed: number;
    assigned: number;
    unassigned: number;
    recent: SupportTicketRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getSupportDashboard()
      .then(setMetrics)
      .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : "Could not load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Support Dashboard</h1>
      <p className="mt-2 text-sm text-ink/55">Review support workload and recently updated customer requests.</p>
      {loading ? <p className="mt-6 text-sm text-ink/55">Loading…</p> : null}
      {error ? <p role="alert" className="mt-6 text-sm text-red-600">{error}</p> : null}
      {metrics ? (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Total", metrics.total],
              ["Open", metrics.open],
              ["In progress", metrics.inProgress],
              ["Waiting", metrics.waiting],
              ["Resolved", metrics.resolved],
              ["Closed", metrics.closed],
              ["Assigned", metrics.assigned],
              ["Unassigned", metrics.unassigned],
            ].map(([label, value]) => (
              <Card key={String(label)} className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/45">{label}</p>
                <p className="mt-2 font-display text-3xl">{String(value)}</p>
              </Card>
            ))}
          </div>
          <Card className="mt-6 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl">Recently updated</h2>
              <Link href="/admin/support" className="text-sm underline">Open support workspace</Link>
            </div>
            <div className="mt-4 grid gap-2">
              {metrics.recent.map((ticket) => (
                <Link key={ticket._id} href={`/admin/support/${ticket._id}`} className="flex items-center justify-between gap-3 rounded-xl border border-ink/8 p-3 text-sm hover:bg-white">
                  <span>
                    <span className="block font-medium">{ticket.subject}</span>
                    <span className="text-ink/55">{formatDateTime(ticket.createdAt)}</span>
                  </span>
                  <Badge>{ticket.status}</Badge>
                </Link>
              ))}
              {!metrics.recent.length ? <p className="text-sm text-ink/55">No support tickets yet.</p> : null}
            </div>
          </Card>
        </>
      ) : null}
    </AdminShell>
  );
}
