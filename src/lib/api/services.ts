import {
  catalogIfEmpty,
  mockBanners,
  mockBookings,
  mockEvents,
  mockFaqs,
  mockNotifications,
  mockPayments,
  mockTickets,
  mockUsers,
} from "../mocks/data";
import { bookingTotal, lineTotal } from "../booking-math";
import { pageCache } from "../cache";
import { createIdempotencyKey, consumeIdempotencyKey } from "../idempotency";
import type {
  BookingRecord,
  CartItem,
  CmsBanner,
  CmsFaq,
  EventRecord,
  NotificationRecord,
  Paginated,
  PaymentRecord,
  TicketRecord,
  OrganizationRecord,
  UserRecord,
} from "../types";
import { apiClient, axiosMessage } from "@/lib/http/axios-client";
import { cmsFetch } from "./client";

let live: boolean | null = null;
const forceMocks = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export async function useLiveApi() {
  if (forceMocks) return false;
  if (live !== null) return live;
  try {
    await apiClient.get("/health", { timeout: 1500 });
    live = true;
  } catch {
    live = false;
  }
  return live;
}

async function bffData<T>(promise: Promise<{ data: Envelope<T> | T }>): Promise<T> {
  const { data } = await promise;
  if (data && typeof data === "object" && "data" in data && (data as Envelope<T>).data !== undefined) {
    return (data as Envelope<T>).data;
  }
  return data as T;
}

type Envelope<T> = { success?: boolean; message?: string; data: T };

/** Catalog rows use ids like `evt_sunrise`. Live booking routes require a Mongo ObjectId. */
function isMongoId(id: string | undefined) {
  return Boolean(id && /^[a-f\d]{24}$/i.test(id));
}

function holdCatalogBooking(eventId: string, items: CartItem[]): BookingRecord {
  const booking: BookingRecord = {
    _id: `bkg_${Date.now()}`,
    bookingNumber: `BK-${Date.now()}-11`,
    userId: "usr_customer",
    eventId,
    eventTitle: items[0]?.eventTitle,
    items: items.map((item) => ({
      ticketId: item.ticketId,
      ticketName: item.ticketName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: lineTotal(item.quantity, item.unitPrice),
    })),
    totalAmount: bookingTotal(items),
    status: "PENDING",
    paymentStatus: "PENDING",
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
  };
  mockBookings.unshift(booking);
  return booking;
}

export type LoginResponse =
  | {
      emailOtpRequired: true;
      email: string;
      expiresAt?: string;
      resendAfterSeconds?: number;
    }
  | {
      sessionAlreadyActive: true;
      email: string;
      accessToken: string;
      refreshToken: string;
    }
  | {
      emailOtpRequired?: false;
      accessToken: string;
      refreshToken: string;
    };

export async function loginRequest(email: string, password: string): Promise<LoginResponse> {
  if (!(await useLiveApi())) {
    if (password.length < 8) throw new Error("Invalid email or password");
    return {
      emailOtpRequired: true,
      email,
    };
  }
  try {
    return await bffData<LoginResponse>(apiClient.post("/auth/login", { email, password }));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function registerRequest(email: string, password: string) {
  if (!(await useLiveApi())) {
    return { id: "usr_new", email, role: "customer", isEmailVerified: false };
  }
  try {
    return await bffData<{ id: string; email: string }>(
      apiClient.post("/auth/register", { email, password }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function requestLoginOtp(email: string) {
  if (!(await useLiveApi())) {
    return { emailOtpRequired: true as const, email };
  }
  try {
    return await bffData<{
      emailOtpRequired: true;
      email: string;
      expiresAt?: string;
    }>(apiClient.post("/auth/otp/request", { email }));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function loginWithOtpRequest(email: string, otp: string) {
  if (!(await useLiveApi())) {
    if (!/^\d{6}$/.test(otp)) throw new Error("OTP must be 6 digits");
    return {
      accessToken: mockJwt(email, "customer"),
      refreshToken: "mock_refresh",
    };
  }
  try {
    return await bffData<{ accessToken: string; refreshToken: string }>(
      apiClient.post("/auth/otp/login", { email, otp }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function generateOtpRequest(email: string) {
  if (!(await useLiveApi())) return { sent: true };
  try {
    return await apiClient.post("/auth/generate-otp", { email });
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function verifyEmailRequest(email: string, otp: string) {
  if (!(await useLiveApi())) {
    if (!/^\d{6}$/.test(otp)) throw new Error("OTP must be 6 digits");
    return { verified: true };
  }
  try {
    return await apiClient.post("/auth/verify-email", { email, otp });
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function verifyEmailByTokenRequest(token: string) {
  if (!(await useLiveApi())) {
    if (!token || token.length < 16) throw new Error("Invalid or expired verification link");
    return { verified: true };
  }
  try {
    return await apiClient.post("/auth/verify-email", { token });
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function forgotPasswordRequest(email: string) {
  if (!(await useLiveApi())) return { sent: true };
  try {
    const { data } = await apiClient.post("/auth/forgot-password", { email });
    return data;
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function resetPasswordRequest(token: string, password: string) {
  if (!(await useLiveApi())) {
    if (!token) throw new Error("Reset token is required");
    return { reset: true };
  }
  try {
    const { data } = await apiClient.post("/auth/reset-password", { token, password });
    return data;
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

function asOrganization(row: OrganizationRecord & { id?: string }): OrganizationRecord {
  return { ...row, _id: row._id ?? row.id ?? "" };
}

export async function listOrganizations() {
  try {
    const { data } = await apiClient.get("/organizations");
    const rows = (data?.data ?? []) as Array<OrganizationRecord & { id?: string }>;
    return rows.map(asOrganization);
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function getOrganization(id: string) {
  try {
    return asOrganization(
      await bffData<OrganizationRecord & { id?: string }>(apiClient.get(`/organizations/${id}`)),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function createOrganization(input: {
  name: string;
  slug: string;
  description?: string;
  email?: string;
  phone?: string;
  logo?: string;
}) {
  try {
    return asOrganization(
      await bffData<OrganizationRecord & { id?: string }>(apiClient.post("/organizations", input)),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updateOrganization(
  id: string,
  input: Partial<Pick<OrganizationRecord, "name" | "slug" | "description" | "email" | "phone" | "logo" | "status">>,
) {
  try {
    return asOrganization(
      await bffData<OrganizationRecord & { id?: string }>(apiClient.patch(`/organizations/${id}`, input)),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function deleteOrganization(id: string) {
  try {
    return await apiClient.delete(`/organizations/${id}`);
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function createOrganizationAdmin(input: {
  email: string;
  password: string;
  organizationId: string;
}) {
  try {
    return await bffData<UserRecord>(apiClient.post("/users/organization-admin", input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function assignUserRole(userId: string, role: UserRecord["role"]) {
  try {
    return await apiClient.patch(`/users/${userId}/role`, { role });
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updateUserOrganization(userId: string, organizationId: string | null) {
  try {
    return await apiClient.patch(`/users/${userId}`, { organizationId });
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function deleteUserRequest(userId: string) {
  if (!(await useLiveApi())) {
    const index = mockUsers.findIndex((user) => user.id === userId);
    if (index < 0) throw new Error("User not found");
    mockUsers.splice(index, 1);
    return { deleted: true };
  }
  try {
    const { data } = await apiClient.delete(`/users/${userId}`);
    return data;
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function deleteMyAccountRequest() {
  if (!(await useLiveApi())) return { deleted: true };
  try {
    const { data } = await apiClient.delete("/users/me");
    return data;
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export function oauthUrl(provider: "google" | "linkedin") {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";
  return `${api}/api/auth/${provider}`;
}

export async function listEvents(opts?: {
  q?: string;
  city?: string;
  page?: number;
  sort?: string;
  status?: string;
  liveOnly?: boolean;
}) {
  const page = opts?.page ?? 1;
  const limit = 9;
  const cacheKey = `events:${opts?.liveOnly ? "live" : "catalog"}:${opts?.q ?? ""}:${opts?.city ?? ""}:${opts?.sort ?? ""}:${opts?.status ?? ""}:${page}`;

  return pageCache.wrap(cacheKey, 30_000, async () => {
    if (await useLiveApi()) {
      try {
        const { data } = await apiClient.get("/events", {
          params: { q: opts?.q, city: opts?.city, page, limit, sort: opts?.sort, status: opts?.status },
        });
        const rows = (data?.data ?? []) as EventRecord[];
        if (opts?.liveOnly || (rows.length && data?.pagination)) {
          return {
            data: rows,
            pagination: data?.pagination ?? { page, limit, total: rows.length, pages: 1 },
          };
        }
        if (rows.length) return paginate(rows, page, limit);
      } catch (error) {
        if (opts?.liveOnly) throw new Error(axiosMessage(error));
      }
    }
    if (opts?.liveOnly) {
      return { data: [] as EventRecord[], pagination: { page, limit, total: 0, pages: 1 } };
    }
    const filtered = mockEvents.filter((event) => {
      if (opts?.status) {
        if (event.status !== opts.status) return false;
      } else if (event.status !== "PUBLISHED" && event.status !== "DRAFT") {
        return false;
      }
      const q = opts?.q?.toLowerCase();
      const city = opts?.city?.toLowerCase();
      const matchQ =
        !q ||
        event.title.toLowerCase().includes(q) ||
        event.city.toLowerCase().includes(q);
      const matchCity = !city || event.city.toLowerCase() === city;
      return matchQ && matchCity;
    });
    const descending = opts?.sort?.startsWith("-");
    const field = (opts?.sort ?? "startDate").replace(/^-/, "");
    filtered.sort((a, b) => {
      const direction = descending ? -1 : 1;
      if (field === "title") return a.title.localeCompare(b.title) * direction;
      if (field === "city") return a.city.localeCompare(b.city) * direction;
      return (new Date(a.startDate).getTime() - new Date(b.startDate).getTime()) * direction;
    });
    return paginate(filtered, page, limit);
  });
}

export async function getEvent(id: string) {
  if (await useLiveApi()) {
    try {
      const event = await bffData<EventRecord>(apiClient.get(`/events/${id}`));
      if (event?._id) return event;
    } catch {
      /* catalog */
    }
  }
  const event = mockEvents.find((item) => item._id === id);
  if (!event) throw new Error("Event not found");
  return event;
}

export async function getEventTickets(eventId: string) {
  const local = mockTickets.filter((ticket) => ticket.eventId === eventId);
  if (await useLiveApi()) {
    try {
      const rows = await bffData<TicketRecord[]>(apiClient.get(`/tickets/events/${eventId}`));
      return catalogIfEmpty(Array.isArray(rows) ? rows : [], local);
    } catch {
      return local;
    }
  }
  return local;
}

function requireStoredEvent(id: string) {
  if (!isMongoId(id)) {
    throw new Error("This is a sample event. Create one under your organization before changing it.");
  }
}

async function liveWrite<T>(request: Promise<{ data: T }>) {
  try {
    return await request;
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function createEvent(input: Partial<EventRecord>) {
  if (await useLiveApi()) {
    try {
      return await bffData<EventRecord>(apiClient.post("/events", input));
    } catch (error) {
      throw new Error(axiosMessage(error));
    }
  }
  return { ...mockEvents[0], ...input, _id: `evt_${Date.now()}`, status: "DRAFT" as const };
}

export async function updateEvent(id: string, input: Partial<EventRecord>) {
  if (await useLiveApi()) {
    return bffData<EventRecord>(apiClient.patch(`/events/${id}`, input));
  }
  return { ...(await getEvent(id)), ...input };
}

export async function publishEvent(id: string) {
  requireStoredEvent(id);
  if (await useLiveApi()) {
    return liveWrite(apiClient.patch(`/events/${id}/publish`));
  }
  return { ok: true };
}

export async function unpublishEvent(id: string) {
  requireStoredEvent(id);
  if (await useLiveApi()) {
    return liveWrite(apiClient.patch(`/events/${id}/unpublish`));
  }
  return { ok: true };
}

export async function setEventStatus(id: string, status: EventRecord["status"]) {
  requireStoredEvent(id);
  if (await useLiveApi()) {
    return liveWrite(apiClient.patch(`/events/${id}/status`, { status }));
  }
  return { ok: true };
}

export async function uploadEventImage(file: File) {
  const prepared = await bffData<{ uploadUrl: string; imageUrl: string; contentType: string }>(
    apiClient.post("/events/uploads", { fileName: file.name, contentType: file.type }),
  );
  const uploaded = await fetch(prepared.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": prepared.contentType || file.type },
    body: file,
  });
  if (!uploaded.ok) throw new Error("Image upload failed");
  return prepared.imageUrl;
}

export async function listEventRegistrations(eventId: string) {
  requireStoredEvent(eventId);
  try {
    return await bffData<{ title: string; registrations: BookingRecord[] }>(
      apiClient.get(`/events/${eventId}/registrations`),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listStaffBookings() {
  const { data } = await apiClient.get("/bookings");
  return (data?.data ?? []) as BookingRecord[];
}

export async function getPlatformReport() {
  return bffData<{
    organizations: number;
    users: number;
    events: number;
    publishedEvents: number;
    bookings: number;
    revenue: number;
    confirmedBookings: number;
    openHolds: number;
  }>(apiClient.get("/reports/platform"));
}

export async function getOrganizationReport() {
  return bffData<{
    events: number;
    publishedEvents: number;
    bookings: number;
    revenue: number;
    confirmedBookings: number;
    openHolds: number;
  }>(apiClient.get("/reports/organization"));
}

export async function createTicket(eventId: string, input: Partial<TicketRecord>) {
  if (await useLiveApi()) {
    return liveWrite(apiClient.post(`/tickets/events/${eventId}`, input));
  }
  return { _id: `tkt_${Date.now()}`, eventId, ...input };
}

export async function createBooking(eventId: string, items: CartItem[]) {
  const payload = {
    eventId,
    items: items.map((item) => ({ ticketId: item.ticketId, quantity: item.quantity })),
  };
  const liveIds = isMongoId(eventId) && items.every((item) => isMongoId(item.ticketId));
  if (liveIds && (await useLiveApi())) {
    try {
      return await bffData<BookingRecord>(apiClient.post("/bookings", payload));
    } catch (error) {
      throw new Error(axiosMessage(error));
    }
  }
  return holdCatalogBooking(eventId, items);
}

export async function listMyBookings() {
  if (await useLiveApi()) {
    try {
      const rows = await bffData<BookingRecord[]>(apiClient.get("/bookings/me"));
      return catalogIfEmpty(Array.isArray(rows) ? rows : [], mockBookings);
    } catch {
      return mockBookings;
    }
  }
  return mockBookings;
}

export async function getBooking(id: string) {
  if (await useLiveApi()) {
    try {
      const booking = await bffData<BookingRecord>(apiClient.get(`/bookings/${id}`));
      if (booking?._id) return booking;
    } catch {
      /* catalog */
    }
  }
  const booking = mockBookings.find((item) => item._id === id);
  if (!booking) throw new Error("Booking not found");
  return booking;
}

export async function cancelBooking(id: string) {
  if (isMongoId(id) && (await useLiveApi())) {
    try {
      return await apiClient.patch(`/bookings/${id}/cancel`);
    } catch (error) {
      throw new Error(axiosMessage(error));
    }
  }
  const booking = mockBookings.find((item) => item._id === id);
  if (booking) booking.status = "CANCELLED";
  return { cancelled: true };
}

export async function createPayment(
  bookingId: string,
  idempotencyKey?: string,
  paymentMethod?: string,
) {
  const key = idempotencyKey ?? createIdempotencyKey();
  const { duplicate } = consumeIdempotencyKey(key);
  if (duplicate) {
    return { duplicate: true, key, message: "Payment already in progress" };
  }
  if (isMongoId(bookingId) && (await useLiveApi())) {
    try {
      const { data } = await apiClient.post(
        "/payments/create",
        { bookingId, idempotencyKey: key, paymentMethod },
        { headers: { "Idempotency-Key": key } },
      );
      const payload = (data?.data ?? data) as {
        razorpayOrderId?: string;
        amount?: number;
        amountPaise?: number;
        currency?: string;
        keyId?: string;
      };
      return { duplicate: false, key, paymentMethod, ...payload };
    } catch (error) {
      throw new Error(axiosMessage(error));
    }
  }
  return {
    duplicate: false,
    key,
    razorpayOrderId: `order_${key.slice(-8)}`,
    amount: mockBookings.find((b) => b._id === bookingId)?.totalAmount ?? 0,
    paymentMethod,
  };
}

export async function verifyPayment(payload: {
  bookingId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  if (isMongoId(payload.bookingId) && (await useLiveApi())) {
    try {
      return await apiClient.post("/payments/verify", payload);
    } catch (error) {
      throw new Error(axiosMessage(error));
    }
  }
  const booking = mockBookings.find((item) => item._id === payload.bookingId);
  if (booking) {
    booking.status = "CONFIRMED";
    booking.paymentStatus = "SUCCESS";
    booking.paymentTransactionId = payload.razorpay_payment_id;
  }
  return { success: true, booking };
}

export async function listUsers(page = 1) {
  if (await useLiveApi()) {
    try {
      const { data } = await apiClient.get(`/users?page=${page}&limit=10`);
      const rows = ((data.data ?? []) as Array<UserRecord & { _id?: string }>).map((row) => ({
        ...row,
        id: row.id ?? String(row._id ?? ""),
      }));
      if (rows.length && data.pagination) {
        return {
          data: rows,
          pagination: data.pagination as Paginated<UserRecord>["pagination"],
        };
      }
    } catch {
      /* catalog */
    }
  }
  return paginate(mockUsers, page, 10);
}

export async function listPayments() {
  if (await useLiveApi()) return mockPayments;
  return mockPayments;
}

const dismissedNotificationIds = new Set<string>();

export async function listNotifications() {
  return mockNotifications.filter((item) => !dismissedNotificationIds.has(item.id));
}

export async function markNotificationRead(id: string) {
  const item = mockNotifications.find((n) => n.id === id);
  if (item) item.read = true;
  return item;
}

export async function dismissNotification(id: string) {
  dismissedNotificationIds.add(id);
  return { ok: true };
}

export async function listFaqs(): Promise<CmsFaq[]> {
  try {
    const json = await cmsFetch<{ data: { id: number; attributes?: CmsFaq }[] }>("/api/faqs");
    const mapped = (json.data ?? []).map((row) => ({
      id: row.id,
      question: row.attributes?.question ?? (row as unknown as CmsFaq).question,
      answer: row.attributes?.answer ?? (row as unknown as CmsFaq).answer,
      category: row.attributes?.category ?? "general",
    }));
    return catalogIfEmpty(mapped, mockFaqs);
  } catch {
    return mockFaqs;
  }
}

export async function listBanners(): Promise<CmsBanner[]> {
  try {
    const json = await cmsFetch<{ data: { id: number }[] }>("/api/promotional-banners");
    if (!json.data?.length) return mockBanners;
    return mockBanners;
  } catch {
    return mockBanners;
  }
}

function paginate<T>(items: T[], page: number, limit: number): Paginated<T> {
  const start = (page - 1) * limit;
  return {
    data: items.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total: items.length,
      pages: Math.max(1, Math.ceil(items.length / limit)),
    },
  };
}

function mockJwt(email: string, role: string) {
  const header = btoa(JSON.stringify({ alg: "none", typ: "JWT" }));
  const payload = btoa(
    JSON.stringify({
      userId: email.includes("admin") ? "usr_org" : "usr_customer",
      role,
      organizationId: role === "customer" ? undefined : "org_1",
      email,
      exp: Math.floor(Date.now() / 1000) + 60 * 60,
    }),
  );
  return `${header}.${payload}.mock`;
}

export type { NotificationRecord, PaymentRecord };
