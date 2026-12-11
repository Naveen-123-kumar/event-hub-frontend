import { describe, expect, it } from "vitest";
import { dateTimeToLocalInput } from "@/lib/date-time";
import { eventCreateSchema, eventUpdateSchema, loginSchema, registerSchema } from "./schemas";

describe("auth form schemas", () => {
  it("accepts a sign-in with any non-empty password", async () => {
    const value = await loginSchema.validate({
      email: "ada@eventhub.test",
      password: "x",
    });
    expect(value.email).toBe("ada@eventhub.test");
  });

  it("rejects a registration whose passwords differ", async () => {
    await expect(
      registerSchema.validate({
        email: "ada@eventhub.test",
        password: "longenough",
        confirmPassword: "different1",
      }),
    ).rejects.toThrow(/match/i);
  });

  it("rejects a short registration password", async () => {
    await expect(
      registerSchema.validate({
        email: "ada@eventhub.test",
        password: "short",
        confirmPassword: "short",
      }),
    ).rejects.toThrow(/8/);
  });

  it("accepts a sale window that ends before the event on a later day", async () => {
    const now = Date.now();
    const values = {
      title: "Future event",
      venue: "Main hall",
      city: "Hyderabad",
      capacity: 100,
      description: "A future event description",
      saleStart: dateTimeToLocalInput(new Date(now + 2 * 86_400_000)),
      saleEnd: dateTimeToLocalInput(new Date(now + 3 * 86_400_000)),
      startAt: dateTimeToLocalInput(new Date(now + 4 * 86_400_000)),
      endAt: dateTimeToLocalInput(new Date(now + 4 * 86_400_000 + 3_600_000)),
      ticketName: "General admission",
      price: 10,
      ticketQuantity: 50,
      imageUrl: "",
      organizationId: "",
    };

    await expect(eventCreateSchema.validate(values)).resolves.toMatchObject(values);
  });

  it("rejects a ticket sale end at the event start", async () => {
    const now = Date.now();
    const eventStart = dateTimeToLocalInput(new Date(now + 4 * 86_400_000));
    const values = {
      title: "Future event",
      venue: "Main hall",
      city: "Hyderabad",
      capacity: 100,
      description: "A future event description",
      saleStart: dateTimeToLocalInput(new Date(now + 2 * 86_400_000)),
      saleEnd: eventStart,
      startAt: eventStart,
      endAt: dateTimeToLocalInput(new Date(now + 4 * 86_400_000 + 3_600_000)),
      ticketName: "General admission",
      price: 10,
      ticketQuantity: 50,
      imageUrl: "",
      organizationId: "",
    };

    await expect(eventCreateSchema.validate(values)).rejects.toThrow(
      /before the event starts/i,
    );
  });

  it("validates the event edit form without requiring ticket fields", async () => {
    const values = {
      title: "Updated event",
      venue: "Main hall",
      city: "Hyderabad",
      capacity: 100,
      description: "Updated event description",
      startAt: "2027-01-01T10:00",
      endAt: "2027-01-01T12:00",
      imageUrl: "",
    };

    await expect(eventUpdateSchema.validate(values)).resolves.toMatchObject(values);
    await expect(
      eventUpdateSchema.validate({ ...values, endAt: "2027-01-01T10:00" }),
    ).rejects.toThrow(/end must be after the start/i);
  });
});
