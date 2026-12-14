"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Input, Select } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { mockCities } from "@/lib/mocks/data";

const CATEGORIES = [
  "Music",
  "Comedy",
  "Theatre",
  "Sports",
  "Conference",
  "Workshop",
  "Festival",
  "Other",
];

export function EventFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [city, setCity] = useState(params.get("city") ?? "");
  const [sort, setSort] = useState(params.get("sort") ?? "startDate");
  const [category, setCategory] = useState(params.get("category") ?? "");
  const [minPrice, setMinPrice] = useState(params.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(params.get("maxPrice") ?? "");
  const debouncedQ = useDebouncedValue(q.trim());
  const debouncedMin = useDebouncedValue(minPrice.trim());
  const debouncedMax = useDebouncedValue(maxPrice.trim());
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
    if (category) next.set("category", category);
    if (debouncedMin) next.set("minPrice", debouncedMin);
    if (debouncedMax) next.set("maxPrice", debouncedMax);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }, [category, city, debouncedMax, debouncedMin, debouncedQ, pathname, router, sort]);

  return (
    <div className="grid w-full min-w-0 gap-2 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,0.85fr))_minmax(11rem,0.9fr)]">
      <SearchInput
        className="max-w-none md:col-span-2 xl:col-span-1"
        placeholder="Search title, venue, city, organizer"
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
      <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter category">
        <option value="">All categories</option>
        {CATEGORIES.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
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
      <div className="grid grid-cols-2 gap-2">
        <Input
          type="number"
          min={0}
          inputMode="numeric"
          placeholder="Min ₹"
          value={minPrice}
          onChange={(e) => setMinPrice(e.target.value)}
          aria-label="Minimum price"
          className="[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <Input
          type="number"
          min={0}
          inputMode="numeric"
          placeholder="Max ₹"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          aria-label="Maximum price"
          className="[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
      </div>
    </div>
  );
}
