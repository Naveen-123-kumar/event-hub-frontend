"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { listAdminPayments, listEvents } from "@/lib/api/services";
import type { EventRecord, PaymentRecord } from "@/lib/types";

export function AnalyticsCharts() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      listAdminPayments(1, 100).then((result) => result.data),
      listEvents({ page: 1, liveOnly: true }).then((result) => result.data),
    ])
      .then(([paymentRows, eventRows]) => {
        setPayments(paymentRows);
        setEvents(eventRows);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load analytics"));
  }, []);

  const revenue = [...payments]
    .filter((payment) => payment.status.toLowerCase() === "success")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((payment) => ({
      name: payment.bookingNumber?.slice(-6) ?? payment.id.slice(-6),
      value: payment.amount / 1000,
    }));

  const occupancy = events
    .filter((event) => event.status === "PUBLISHED")
    .map((event) => ({
      name: event.title.split(" ").slice(0, 2).join(" "),
      value: Math.round((event.registeredCount / Math.max(event.capacity, 1)) * 100),
    }));

  return (
    <div>
      {error ? <p role="alert" className="mb-4 text-sm text-red-600">{error}</p> : null}
      <div className="grid gap-6 lg:grid-cols-2">
      <div className="h-64 rounded-3xl border border-ink/8 bg-white/60 p-4">
        <p className="mb-2 text-sm text-ink/55">Successful payments (₹ thousands)</p>
        {revenue.length === 0 ? <p className="text-sm text-ink/45">No payment data available.</p> : null}
        <ResponsiveContainer width="100%" height="90%">
          <AreaChart data={revenue}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1A181420" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Area type="monotone" dataKey="value" stroke="#E85D04" fill="#E85D0422" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="h-64 rounded-3xl border border-ink/8 bg-white/60 p-4">
        <p className="mb-2 text-sm text-ink/55">Capacity used %</p>
        {occupancy.length === 0 ? <p className="text-sm text-ink/45">No published event data available.</p> : null}
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={occupancy}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1A181420" />
            <XAxis dataKey="name" hide />
            <YAxis />
            <Tooltip />
            <Bar dataKey="value" fill="#0F4C5C" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      </div>
    </div>
  );
}
