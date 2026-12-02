import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "./schemas";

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
});
