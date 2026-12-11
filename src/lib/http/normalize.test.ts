import { describe, expect, it } from "vitest";
import { normalizeEvent } from "./normalize";

describe("event API normalization", () => {
  it("preserves valid event dates and safely handles missing dates", () => {
    const event = normalizeEvent({
      _id: "event-1",
      startDate: "2026-12-11T00:00:00.000Z",
      endDate: "2026-12-11T02:00:00.000Z",
    });

    expect(event.startDate).toBe("2026-12-11T00:00:00.000Z");
    expect(event.endDate).toBe("2026-12-11T02:00:00.000Z");

    const incompleteEvent = normalizeEvent({ _id: "event-2" });
    expect(incompleteEvent.startDate).toBe("");
    expect(incompleteEvent.endDate).toBe("");
  });
});
