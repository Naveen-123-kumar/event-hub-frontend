import { describe, expect, it } from "vitest";
import {
  dateTimeLocalToIso,
  dateTimeToLocalInput,
  validateTicketSaleDates,
} from "./date-time";

const now = new Date(dateTimeLocalToIso("2026-12-20T00:00"));
const eventStart = dateTimeLocalToIso("2027-01-01T10:00");

describe("event date-time handling", () => {
  it("round-trips the selected Asia/Kolkata wall time through UTC", () => {
    const stored = dateTimeLocalToIso("2026-12-25T09:00");

    expect(stored).toBe("2026-12-25T03:30:00.000Z");
    expect(dateTimeToLocalInput(stored)).toBe("2026-12-25T09:00");
  });

  it("accepts a sale window spanning dates, months, and years", () => {
    expect(
      validateTicketSaleDates(
        "2026-12-25T09:00",
        "2026-12-31T23:00",
        eventStart,
        now,
      ),
    ).toEqual({});
  });

  it("rejects a sale end equal to or later than the event start", () => {
    expect(
      validateTicketSaleDates(
        "2026-12-25T09:00",
        "2027-01-01T10:00",
        eventStart,
        now,
      ).saleEndDate,
    ).toBe("Ticket sale must end before the event starts.");
    expect(
      validateTicketSaleDates(
        "2026-12-25T09:00",
        "2027-01-01T10:01",
        eventStart,
        now,
      ).saleEndDate,
    ).toBe("Ticket sale must end before the event starts.");
  });

  it("rejects sale end before or equal to sale start and past sale starts", () => {
    expect(
      validateTicketSaleDates(
        "2026-12-25T09:00",
        "2026-12-25T09:00",
        eventStart,
        now,
      ).saleEndDate,
    ).toBe("Sale end must be after sale start.");
    expect(
      validateTicketSaleDates(
        "2026-12-25T09:00",
        "2026-12-24T23:00",
        eventStart,
        now,
      ).saleEndDate,
    ).toBe("Sale end must be after sale start.");
    expect(
      validateTicketSaleDates(
        "2026-12-19T23:00",
        "2026-12-31T23:00",
        eventStart,
        now,
      ).saleStartDate,
    ).toBe("Ticket sales cannot start in the past.");
  });

  it("uses the time component when checking a same-day event boundary", () => {
    const sameDayEventStart = "2026-12-25T10:00";

    expect(
      validateTicketSaleDates(
        "2026-12-25T09:00",
        "2026-12-25T09:59",
        sameDayEventStart,
        now,
      ),
    ).toEqual({});
    expect(
      validateTicketSaleDates(
        "2026-12-25T09:00",
        "2026-12-25T10:00",
        sameDayEventStart,
        now,
      ).saleEndDate,
    ).toBe("Ticket sale must end before the event starts.");
  });
});
