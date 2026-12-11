"use client";

import { LoaderCircle, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Input } from "@/components/ui/input";

export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
  className,
  loading = false,
  ariaLabel = "Search records",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  loading?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div className={cn("relative w-full max-w-sm", className)}>
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
      <Input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="pl-10 pr-16"
      />
      {loading ? (
        <LoaderCircle aria-label="Searching" className="absolute right-10 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-ink/45" />
      ) : null}
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-ink/45 hover:bg-ink/5 hover:text-ink"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
