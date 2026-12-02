import { Suspense } from "react";
import type { Metadata } from "next";
import { EventCatalogue } from "@/components/events/event-catalogue";
import { EventFilters } from "@/components/events/event-filters";
import { RequireAuth } from "@/components/layout/require-auth";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Events",
  description: "Browse live events, filter by city, and hold tickets for 15 minutes.",
  alternates: { canonical: "/events" },
};

export default function Page() {
  return (
    <RequireAuth>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-rust">Calendar</p>
            <h1 className="font-display text-4xl sm:text-5xl">What is on</h1>
          </div>
          <Suspense fallback={<Skeleton className="h-11 w-full md:w-96" />}>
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
      </div>
    </RequireAuth>
  );
}
