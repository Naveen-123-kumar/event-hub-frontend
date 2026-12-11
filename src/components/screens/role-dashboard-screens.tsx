"use client";

import Link from "next/link";
import { AdminShell } from "@/components/layout/admin-shell";
import { Card } from "@/components/ui/card";
import { RequireAuth } from "@/components/layout/require-auth";

export function CustomerDashboardScreen() {
  return (
    <RequireAuth>
      <div className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="font-display text-4xl">Customer Dashboard</h1>
        <p className="mt-2 text-sm text-ink/55">Find events and keep track of your bookings.</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Link href="/events">
            <Card className="p-5 transition hover:bg-white">
              <h2 className="font-display text-2xl">Browse events</h2>
              <p className="mt-2 text-sm text-ink/55">Explore upcoming events and book tickets.</p>
            </Card>
          </Link>
          <Link href="/bookings">
            <Card className="p-5 transition hover:bg-white">
              <h2 className="font-display text-2xl">My bookings</h2>
              <p className="mt-2 text-sm text-ink/55">Review your booking history.</p>
            </Card>
          </Link>
        </div>
      </div>
    </RequireAuth>
  );
}

export function SupportDashboardScreen() {
  return (
    <AdminShell>
      <h1 className="font-display text-4xl">Support Dashboard</h1>
      <p className="mt-2 text-sm text-ink/55">Open the support workspace to review assigned customer requests.</p>
      <Card className="mt-6 p-5">
        <Link href="/admin/support" className="font-medium underline">Open support workspace</Link>
      </Card>
    </AdminShell>
  );
}
