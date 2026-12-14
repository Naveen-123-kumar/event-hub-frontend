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
      <span className="pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-ink/40">
        <Search aria-hidden className="h-4 w-4" />
      </span>
      <Input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="pl-10 pr-16"
      />
      {loading ? (
        <span className="pointer-events-none absolute inset-y-0 right-10 flex items-center text-ink/45">
          <LoaderCircle aria-label="Searching" className="h-4 w-4 animate-spin" />
        </span>
      ) : null}
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute inset-y-0 right-1.5 my-auto grid h-7 w-7 place-items-center rounded-full text-ink/45 hover:bg-ink/5 hover:text-ink"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
