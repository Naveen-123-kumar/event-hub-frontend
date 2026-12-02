"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { EventGrid } from "@/components/events/event-grid";
import { EventPagination } from "@/components/events/event-pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { listEvents } from "@/lib/api/services";
import type { EventRecord, Paginated } from "@/lib/types";

export function EventCatalogue() {
  const params = useSearchParams();
  const q = params.get("q") ?? undefined;
  const city = params.get("city") ?? undefined;
  const sort = params.get("sort") ?? undefined;
  const status = params.get("status") ?? undefined;
  const page = Number(params.get("page") ?? 1) || 1;
  const [listed, setListed] = useState<Paginated<EventRecord> | null>(null);

  useEffect(() => {
    let active = true;
    listEvents({ q, city, sort, status, page }).then((result) => {
      if (active) setListed(result);
    });
    return () => {
      active = false;
    };
  }, [q, city, sort, status, page]);

  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (city) query.set("city", city);
  if (sort) query.set("sort", sort);
  if (status) query.set("status", status);

  if (!listed) {
    return (
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  return (
    <>
      <EventGrid events={listed.data} />
      <EventPagination page={listed.pagination.page} pages={listed.pagination.pages} query={query.toString()} />
    </>
  );
}
