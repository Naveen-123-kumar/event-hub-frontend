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
  const category = params.get("category") ?? undefined;
  const minPriceRaw = params.get("minPrice");
  const maxPriceRaw = params.get("maxPrice");
  const minPrice = minPriceRaw !== null && minPriceRaw !== "" ? Number(minPriceRaw) : undefined;
  const maxPrice = maxPriceRaw !== null && maxPriceRaw !== "" ? Number(maxPriceRaw) : undefined;
  const page = Number(params.get("page") ?? 1) || 1;
  const [listed, setListed] = useState<Paginated<EventRecord> | null>(null);

  useEffect(() => {
    let active = true;
    listEvents({
      q,
      city,
      sort,
      category,
      minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
      page,
      status: "PUBLISHED",
    }).then((result) => {
      if (active) setListed(result);
    });
    return () => {
      active = false;
    };
  }, [q, city, sort, category, minPrice, maxPrice, page]);

  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (city) query.set("city", city);
  if (sort) query.set("sort", sort);
  if (category) query.set("category", category);
  if (minPriceRaw) query.set("minPrice", minPriceRaw);
  if (maxPriceRaw) query.set("maxPrice", maxPriceRaw);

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
