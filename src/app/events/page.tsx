import { Suspense } from "react";
import type { Metadata } from "next";
import { EventCatalogue } from "@/components/events/event-catalogue";
import { EventFilters } from "@/components/events/event-filters";
import { CustomerShell } from "@/components/layout/customer-shell";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Events",
  description: "Browse live events, filter by city, and hold tickets for 15 minutes.",
  alternates: { canonical: "/events" },
};

export default function Page() {
  return (
    <CustomerShell>
      <div className="grid gap-5">
        <div>
          <h1 className="font-display text-4xl">Browse events</h1>
          <p className="mt-2 text-sm text-ink/55">Search, filter, and hold tickets for 15 minutes.</p>
        </div>
        <Suspense fallback={<Skeleton className="h-11 w-full" />}>
          <EventFilters />
        </Suspense>
      </div>
      <div className="mt-8">
        <Suspense
          fallback={
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              <Skeleton className="h-72" />
              <Skeleton className="h-72" />
              <Skeleton className="h-72" />
            </div>
          }
        >
          <EventCatalogue />
        </Suspense>
      </div>
    </CustomerShell>
  );
}
