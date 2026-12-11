export const EVENT_TIME_ZONE = "Asia/Kolkata";

const dateTimePartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: EVENT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

type DateTimeParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function getDateTimeParts(date: Date): DateTimeParts {
  const parts = dateTimePartsFormatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);
  return {
    year: part("year"),
    month: part("month"),
    day: part("day"),
    hour: part("hour"),
    minute: part("minute"),
    second: part("second"),
  };
}

function sameDateTime(left: DateTimeParts, right: DateTimeParts) {
  return (
    left.year === right.year &&
    left.month === right.month &&
    left.day === right.day &&
    left.hour === right.hour &&
    left.minute === right.minute &&
    left.second === right.second
  );
}

export function parseDateTimeLocal(value: string): Date | null {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return null;

  const requested: DateTimeParts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6] ?? "0"),
  };
  const wallTimeAsUtc = Date.UTC(
    requested.year,
    requested.month - 1,
    requested.day,
    requested.hour,
    requested.minute,
    requested.second,
  );
  const calendarCheck = new Date(wallTimeAsUtc);
  if (!sameDateTime({
    year: calendarCheck.getUTCFullYear(),
    month: calendarCheck.getUTCMonth() + 1,
    day: calendarCheck.getUTCDate(),
    hour: calendarCheck.getUTCHours(),
    minute: calendarCheck.getUTCMinutes(),
    second: calendarCheck.getUTCSeconds(),
  }, requested)) {
    return null;
  }

  let timestamp = wallTimeAsUtc;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const zoned = getDateTimeParts(new Date(timestamp));
    const zonedAsUtc = Date.UTC(
      zoned.year,
      zoned.month - 1,
      zoned.day,
      zoned.hour,
      zoned.minute,
      zoned.second,
    );
    const offset = zonedAsUtc - Math.floor(timestamp / 1000) * 1000;
    const adjusted = wallTimeAsUtc - offset;
    if (adjusted === timestamp) break;
    timestamp = adjusted;
  }

  const result = new Date(timestamp);
  return sameDateTime(getDateTimeParts(result), requested) ? result : null;
}

export function dateTimeLocalToIso(value: string): string {
  const date = parseDateTimeLocal(value);
  if (!date) throw new Error("Enter a valid date and time.");
  return date.toISOString();
}

export function dateTimeToLocalInput(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = getDateTimeParts(date);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

export interface TicketSaleDateErrors {
  saleStartDate?: string;
  saleEndDate?: string;
}

export function validateTicketSaleDates(
  saleStartLocal: string,
  saleEndLocal: string,
  eventStart: string | Date,
  now = new Date(),
  validateSaleStartNotPast = true,
): TicketSaleDateErrors {
  const errors: TicketSaleDateErrors = {};
  const saleStart = parseDateTimeLocal(saleStartLocal);
  const saleEnd = parseDateTimeLocal(saleEndLocal);
  const eventStartDate =
    eventStart instanceof Date
      ? eventStart
      : parseDateTimeLocal(eventStart) ?? new Date(eventStart);

  if (!saleStart) {
    errors.saleStartDate = "Choose a valid sale start date and time.";
  } else if (validateSaleStartNotPast && saleStart.getTime() < now.getTime()) {
    errors.saleStartDate = "Ticket sales cannot start in the past.";
  }

  if (!saleEnd) {
    errors.saleEndDate = "Choose a valid sale end date and time.";
  } else if (saleStart && saleEnd.getTime() <= saleStart.getTime()) {
    errors.saleEndDate = "Sale end must be after sale start.";
  } else if (
    Number.isFinite(eventStartDate.getTime()) &&
    saleEnd.getTime() >= eventStartDate.getTime()
  ) {
    errors.saleEndDate = "Ticket sale must end before the event starts.";
  }

  return errors;
}
