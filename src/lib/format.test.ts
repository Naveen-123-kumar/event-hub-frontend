import { describe, expect, it } from "vitest";
import { formatDateTime } from "./format";

describe("event date-time formatting", () => {
  it("formats UTC timestamps in the app event timezone", () => {
    expect(formatDateTime("2026-12-11T00:00:00.000Z")).toContain("11 Dec 2026");
    expect(formatDateTime("2026-12-11T00:00:00.000Z")).toContain("5:30");
  });

  it("uses an em dash for missing or invalid values", () => {
    expect(formatDateTime(null)).toBe("—");
    expect(formatDateTime(undefined)).toBe("—");
    expect(formatDateTime("not-a-date")).toBe("—");
  });
});
