import { formatDateTime } from "@/lib/format";

export function EventDateTime({
  label,
  value,
  className = "",
}: {
  label: "Event Starts" | "Event Ends";
  value: string | Date | null | undefined;
  className?: string;
}) {
  return (
    <div className={className}>
      <span className="block text-[0.65rem] font-medium uppercase tracking-wider text-ink/45">
        {label}
      </span>
      <time className="block text-sm text-ink/75">{formatDateTime(value)}</time>
    </div>
  );
}
