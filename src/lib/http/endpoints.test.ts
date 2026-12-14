import { describe, expect, it } from "vitest";
import { mapBffPathToBackend } from "./endpoints";

describe("BFF path map", () => {
  it("keeps health on the single api prefix", () => {
    expect(mapBffPathToBackend(["health"])).toBe("/api/health");
  });

  it("forwards bookings without a second /api", () => {
    expect(mapBffPathToBackend(["bookings", "me"])).toBe("/api/bookings/me");
  });

  it("forwards a cancel path", () => {
    expect(mapBffPathToBackend(["bookings", "abc", "cancel"])).toBe("/api/bookings/abc/cancel");
  });

  it("forwards customer wishlist paths", () => {
    expect(mapBffPathToBackend(["customer", "wishlist"])).toBe("/api/customer/wishlist");
  });
});
