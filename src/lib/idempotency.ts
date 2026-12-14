export function createIdempotencyKey(prefix = "pay") {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

/** In-flight requests only — cleared when the request finishes so retries can proceed. */
const inFlight = new Map<string, Promise<unknown>>();

export function consumeIdempotencyKey(key: string) {
  if (inFlight.has(key)) {
    return { duplicate: true as const };
  }
  return { duplicate: false as const };
}

export function trackIdempotentRequest<T>(key: string, run: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = run().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

export function releaseIdempotencyKey(key: string) {
  inFlight.delete(key);
}

export function resetIdempotencyKeys() {
  inFlight.clear();
}
