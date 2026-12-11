"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Select } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { mockCities } from "@/lib/mocks/data";

export function EventFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [city, setCity] = useState(params.get("city") ?? "");
  const [sort, setSort] = useState(params.get("sort") ?? "startDate");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const debouncedQ = useDebouncedValue(q.trim());
  const skipFirst = useRef(true);

  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    const next = new URLSearchParams();
    if (debouncedQ) next.set("q", debouncedQ);
    if (city) next.set("city", city);
    if (sort && sort !== "startDate") next.set("sort", sort);
    if (status) next.set("status", status);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }, [city, debouncedQ, pathname, router, sort, status]);

  return (
    <div className="grid w-full min-w-0 gap-2 sm:grid-cols-2 lg:w-[40rem] lg:grid-cols-4">
      <SearchInput
        className="max-w-none"
        placeholder="Search title, venue, city"
        value={q}
        loading={q.trim() !== debouncedQ}
        onChange={setQ}
        ariaLabel="Search events"
      />
      <Select value={city} onChange={(e) => setCity(e.target.value)} aria-label="Filter city">
        <option value="">All cities</option>
        {mockCities.map((cityName) => (
          <option key={cityName}>{cityName}</option>
        ))}
      </Select>
      <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
        <option value="">Any status</option>
        <option value="PUBLISHED">Published</option>
        <option value="DRAFT">Draft</option>
        <option value="CANCELLED">Cancelled</option>
        <option value="COMPLETED">Completed</option>
      </Select>
      <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort events">
        <option value="startDate">Date</option>
        <option value="-startDate">Date, latest</option>
        <option value="title">Title</option>
        <option value="-title">Title, reverse</option>
        <option value="city">City</option>
        <option value="-city">City, reverse</option>
        <option value="price">Price</option>
        <option value="-price">Price, high first</option>
      </Select>
    </div>
  );
}
