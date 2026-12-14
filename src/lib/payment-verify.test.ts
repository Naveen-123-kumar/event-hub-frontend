import { describe, expect, it } from "vitest";
import {
  consumeIdempotencyKey,
  resetIdempotencyKeys,
  trackIdempotentRequest,
} from "./idempotency";
import { reconcileTimedOutBooking, verifyRazorpaySignature } from "./payment-verify";

describe("payment verification", () => {
  it("rejects invalid signatures", () => {
    expect(
      verifyRazorpaySignature({
        orderId: "o",
        paymentId: "p",
        signature: "a",
        expectedSignature: "b",
      }).valid,
    ).toBe(false);
  });

  it("confirms booking from webhook after API timeout", () => {
    expect(
      reconcileTimedOutBooking({
        paymentStatus: "SUCCESS",
        bookingStatus: "PENDING",
        webhookReceived: true,
      }),
    ).toBe("CONFIRMED");
  });

  it("dedupes concurrent Pay Now keys while a request is in flight", async () => {
    resetIdempotencyKeys();
    let starts = 0;
    const run = () =>
      trackIdempotentRequest("k1", async () => {
        starts += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return { ok: true };
      });

    const [a, b] = await Promise.all([run(), run()]);
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(starts).toBe(1);
    expect(consumeIdempotencyKey("k1").duplicate).toBe(false);
  });
});
