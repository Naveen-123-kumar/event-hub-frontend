import {
  catalogIfEmpty,
  mockBanners,
  mockBookings,
  mockEvents,
  mockFaqs,
  mockTickets,
  mockUsers,
} from "../mocks/data";
import { bookingTotal, lineTotal } from "../booking-math";
import { pageCache } from "../cache";
import { createIdempotencyKey, trackIdempotentRequest } from "../idempotency";
import type {
  BookingRecord,
  AuditLogRecord,
  CartItem,
  CmsBanner,
  CmsFaq,
  EventRecord,
  NotificationRecord,
  Paginated,
  PaymentRecord,
  TicketRecord,
  OrganizationRecord,
  PlatformSettingsRecord,
  PaymentRefundRecord,
  SupportTicketRecord,
  UserRecord,
} from "../types";
import { apiClient, axiosMessage } from "@/lib/http/axios-client";
import { cmsFetch } from "./client";

let live: boolean | null = null;
const forceMocks = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export async function isLiveApi() {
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

async function paginatedData<T>(
  promise: Promise<{ data: { data?: T[]; pagination?: Paginated<T>["pagination"] } }>,
): Promise<Paginated<T>> {
  const { data } = await promise;
  if (!Array.isArray(data.data) || !data.pagination) {
    throw new Error("The API returned an invalid paginated response");
  }
  return {
    data: data.data,
    pagination: { ...data.pagination, pages: Math.max(1, data.pagination.pages) },
  };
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
  if (!(await isLiveApi())) {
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
  if (!(await isLiveApi())) {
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

export async function requestLoginOtp(email: string, password: string) {
  if (!(await isLiveApi())) {
    return { emailOtpRequired: true as const, email };
  }
  try {
    return await bffData<{
      emailOtpRequired: true;
      email: string;
      expiresAt?: string;
      resendAfterSeconds?: number;
    }>(apiClient.post("/auth/otp/request", { email, password }));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function loginWithOtpRequest(email: string, password: string, otp: string) {
  if (!(await isLiveApi())) {
    if (!/^\d{6}$/.test(otp)) throw new Error("OTP must be 6 digits");
    return {
      accessToken: mockJwt(email, "customer"),
      refreshToken: "mock_refresh",
    };
  }
  try {
    return await bffData<{ accessToken: string; refreshToken: string }>(
      apiClient.post("/auth/otp/login", { email, password, otp }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function generateOtpRequest(email: string) {
  if (!(await isLiveApi())) return { sent: true };
  try {
    return await apiClient.post("/auth/generate-otp", { email });
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function verifyEmailRequest(email: string, otp: string) {
  if (!(await isLiveApi())) {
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
  if (!(await isLiveApi())) {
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
  if (!(await isLiveApi())) return { sent: true };
  try {
    const { data } = await apiClient.post("/auth/forgot-password", { email });
    return data;
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function resetPasswordRequest(token: string, password: string) {
  if (!(await isLiveApi())) {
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

export async function listOrganizations(): Promise<OrganizationRecord[]>;
export async function listOrganizations(query: {
  page: number;
  limit: number;
  search?: string;
}): Promise<Paginated<OrganizationRecord>>;
export async function listOrganizations(query?: {
  page: number;
  limit: number;
  search?: string;
}): Promise<OrganizationRecord[] | Paginated<OrganizationRecord>> {
  try {
    const { data } = await apiClient.get("/organizations", query ? { params: query } : undefined);
    const rows = (data?.data ?? []) as Array<OrganizationRecord & { id?: string }>;
    if (!query) return rows.map(asOrganization);
    if (!data.pagination || typeof data.pagination.total !== "number") {
      throw new Error("The API returned invalid organization pagination data");
    }
    return {
      data: rows.map(asOrganization),
      pagination: {
        page: Number(data.pagination.page) || query.page,
        limit: Number(data.pagination.limit) || query.limit,
        total: data.pagination.total,
        pages: Math.max(1, Number(data.pagination.pages) || 1),
      },
    };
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

export async function updateOrganizationStatus(
  id: string,
  status: OrganizationRecord["status"],
  reason?: string,
) {
  try {
    return await bffData<OrganizationRecord>(
      apiClient.patch(`/organizations/${id}/status`, { status, reason }),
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

export async function createSupportAgent(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
  organizationId: string;
}) {
  try {
    return await bffData<UserRecord>(apiClient.post("/users/support-agents", input));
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

export async function updateUserDetails(
  userId: string,
  input: { email?: string; organizationId?: string | null },
) {
  try {
    return await bffData<UserRecord>(apiClient.patch(`/users/${userId}`, input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function deleteUserRequest(userId: string) {
  if (!(await isLiveApi())) {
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
  if (!(await isLiveApi())) return { deleted: true };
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
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  liveOnly?: boolean;
}) {
  const page = opts?.page ?? 1;
  const limit = 9;
  const cacheKey = `events:${opts?.liveOnly ? "live" : "catalog"}:${opts?.q ?? ""}:${opts?.city ?? ""}:${opts?.sort ?? ""}:${opts?.status ?? ""}:${opts?.category ?? ""}:${opts?.minPrice ?? ""}:${opts?.maxPrice ?? ""}:${page}`;

  return pageCache.wrap(cacheKey, 30_000, async () => {
    if (await isLiveApi()) {
      try {
        const { data } = await apiClient.get("/events", {
          params: {
            q: opts?.q,
            city: opts?.city,
            page,
            limit,
            sort: opts?.sort,
            status: opts?.status,
            category: opts?.category,
            minPrice: opts?.minPrice,
            maxPrice: opts?.maxPrice,
          },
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

export async function listAssignedEvents(page = 1, limit = 50, q?: string) {
  try {
    return await paginatedData<EventRecord>(
      apiClient.get("/events", { params: { page, limit, q } }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function getEvent(id: string) {
  if (await isLiveApi()) {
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
  if (await isLiveApi()) {
    try {
      const rows = await bffData<TicketRecord[]>(apiClient.get(`/tickets/events/${eventId}`));
      return catalogIfEmpty(Array.isArray(rows) ? rows : [], local);
    } catch {
      return local;
    }
  }
  return local;
}

export async function listManagedEventTickets(
  eventId: string,
  query: { page?: number; limit?: number; q?: string } = {},
) {
  try {
    const { data } = await apiClient.get(`/tickets/events/${eventId}`, {
      params: { page: query.page ?? 1, limit: query.limit ?? 50, q: query.q },
    });
    if (!Array.isArray(data?.data)) {
      throw new Error("The API returned invalid ticket data");
    }
    if (!data.pagination) {
      throw new Error("The API returned invalid ticket pagination data");
    }
    return {
      data: data.data as TicketRecord[],
      pagination: data.pagination as Paginated<TicketRecord>["pagination"],
    };
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updateTicketRequest(
  ticketId: string,
  input: Partial<TicketRecord>,
) {
  try {
    return await bffData<TicketRecord>(apiClient.patch(`/tickets/${ticketId}`, input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function deleteTicketRequest(ticketId: string) {
  try {
    return await apiClient.delete(`/tickets/${ticketId}`);
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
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
  if (await isLiveApi()) {
    try {
      return await bffData<EventRecord>(apiClient.post("/events", input));
    } catch (error) {
      throw new Error(axiosMessage(error));
    }
  }
  return { ...mockEvents[0], ...input, _id: `evt_${Date.now()}`, status: "DRAFT" as const };
}

export async function updateEvent(id: string, input: Partial<EventRecord>) {
  if (await isLiveApi()) {
    try {
      return await bffData<EventRecord>(apiClient.patch(`/events/${id}`, input));
    } catch (error) {
      throw new Error(axiosMessage(error));
    }
  }
  return { ...(await getEvent(id)), ...input };
}

export async function publishEvent(id: string) {
  requireStoredEvent(id);
  if (await isLiveApi()) {
    return liveWrite(apiClient.patch(`/events/${id}/publish`));
  }
  return { ok: true };
}

export async function unpublishEvent(id: string) {
  requireStoredEvent(id);
  if (await isLiveApi()) {
    return liveWrite(apiClient.patch(`/events/${id}/unpublish`));
  }
  return { ok: true };
}

export async function setEventStatus(id: string, status: EventRecord["status"]) {
  requireStoredEvent(id);
  if (await isLiveApi()) {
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

export async function listEventRegistrations(
  eventId: string,
  query: { page?: number; limit?: number; q?: string } = {},
) {
  requireStoredEvent(eventId);
  try {
    return await bffData<{
      title: string;
      registrations: BookingRecord[];
      pagination: Paginated<BookingRecord>["pagination"];
    }>(
      apiClient.get(`/events/${eventId}/registrations`, {
        params: { page: query.page ?? 1, limit: query.limit ?? 50, q: query.q },
      }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listStaffBookings(query: {
  page?: number;
  limit?: number;
  q?: string;
} = {}) {
  try {
    return await paginatedData<BookingRecord>(
      apiClient.get("/bookings", {
        params: { page: query.page ?? 1, limit: query.limit ?? 20, q: query.q },
      }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function getPlatformReport() {
  try {
    return await bffData<{
      organizations: number;
      users: number;
      events: number;
      publishedEvents: number;
      bookings: number;
      revenue: number;
      grossRevenue: number;
      refundAmount: number;
      refunds: number;
      paymentCount: number;
      successfulPayments: number;
      commissionRevenue: number;
      confirmedBookings: number;
      openHolds: number;
    }>(apiClient.get("/reports/platform"));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function getOrganizationReport() {
  try {
    return await bffData<{
      events: number;
      publishedEvents: number;
      bookings: number;
      revenue: number;
      grossRevenue: number;
      refundAmount: number;
      refunds: number;
      paymentCount: number;
      successfulPayments: number;
      commissionRevenue: number;
      confirmedBookings: number;
      openHolds: number;
    }>(apiClient.get("/reports/organization"));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function createTicket(eventId: string, input: Partial<TicketRecord>) {
  if (await isLiveApi()) {
    return liveWrite(apiClient.post(`/tickets/events/${eventId}`, input));
  }
  return { _id: `tkt_${Date.now()}`, eventId, ...input };
}

export async function createBooking(
  eventId: string,
  items: CartItem[],
  idempotencyKey?: string,
  couponCode?: string,
) {
  const payload = {
    eventId,
    items: items.map((item) => ({ ticketId: item.ticketId, quantity: item.quantity })),
    ...(couponCode?.trim() ? { couponCode: couponCode.trim().toUpperCase() } : {}),
  };
  const liveIds = isMongoId(eventId) && items.every((item) => isMongoId(item.ticketId));
  if (liveIds && (await isLiveApi())) {
    try {
      const key = idempotencyKey ?? createIdempotencyKey("booking");
      return await bffData<BookingRecord>(
        apiClient.post("/bookings", payload, { headers: { "Idempotency-Key": key } }),
      );
    } catch (error) {
      throw new Error(axiosMessage(error));
    }
  }
  return holdCatalogBooking(eventId, items);
}

export async function requestBookingRefund(bookingId: string, reason: string) {
  if (!(await isLiveApi())) {
    return { requested: true };
  }
  try {
    return await bffData<{ booking: BookingRecord; ticket: SupportTicketRecord }>(
      apiClient.post(`/bookings/${bookingId}/refund-request`, { reason }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listMyPayments(query: { page?: number; limit?: number } = {}) {
  if (!(await isLiveApi())) {
    return {
      data: [] as PaymentRecord[],
      pagination: { page: 1, limit: 20, total: 0, pages: 1 },
    };
  }
  try {
    return await paginatedData<PaymentRecord>(
      apiClient.get("/payments/me", {
        params: { page: query.page ?? 1, limit: query.limit ?? 20 },
      }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updateProfileRequest(input: { name?: string; phone?: string | null }) {
  if (!(await isLiveApi())) {
    return { ...input, id: "usr_customer", email: "customer@eventhub.dev", role: "customer" as const };
  }
  try {
    return await bffData<{
      id: string;
      email: string;
      name?: string;
      phone?: string;
      role: UserRecord["role"];
      organizationId?: string;
      isEmailVerified?: boolean;
    }>(apiClient.patch("/auth/profile", input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function changePasswordRequest(input: {
  currentPassword: string;
  newPassword: string;
}) {
  if (!(await isLiveApi())) return { success: true };
  try {
    await apiClient.post("/auth/change-password", input);
    return { success: true };
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function createSupportTicketRequest(input: {
  subject: string;
  description: string;
  bookingId?: string;
}) {
  if (!(await isLiveApi())) {
    return {
      _id: `tkt_${Date.now()}`,
      userId: "usr_customer",
      subject: input.subject,
      description: input.description,
      bookingId: input.bookingId,
      status: "open" as const,
      priority: "normal" as const,
      createdAt: new Date().toISOString(),
    };
  }
  try {
    return await bffData<SupportTicketRecord>(apiClient.post("/support/tickets", input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function reportEventRequest(eventId: string, reason: string) {
  try {
    return await bffData<{ _id: string }>(apiClient.post(`/events/${eventId}/reports`, { reason }));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function getCustomerPreferences() {
  try {
    return await bffData<{
      notificationPreferences?: {
        booking?: boolean;
        payment?: boolean;
        event?: boolean;
        marketing?: boolean;
      };
      wishlistEventIds?: string[];
      recentlyViewedEventIds?: string[];
    }>(apiClient.get("/customer/preferences"));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updateNotificationPreferences(prefs: {
  booking?: boolean;
  payment?: boolean;
  event?: boolean;
  marketing?: boolean;
}) {
  try {
    return await bffData(apiClient.patch("/customer/preferences/notifications", prefs));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listWishlist() {
  try {
    return await bffData<EventRecord[]>(apiClient.get("/customer/wishlist"));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function toggleWishlist(eventId: string) {
  try {
    return await bffData<{ wishlisted: boolean; wishlistEventIds: string[] }>(
      apiClient.post(`/customer/wishlist/${eventId}`),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listRecentlyViewed() {
  try {
    return await bffData<EventRecord[]>(apiClient.get("/customer/recently-viewed"));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function trackRecentlyViewed(eventId: string) {
  try {
    return await bffData<string[]>(apiClient.post(`/customer/recently-viewed/${eventId}`));
  } catch {
    return [];
  }
}

export async function listEventReviews(eventId: string, page = 1) {
  try {
    const { data } = await apiClient.get(`/customer/reviews/${eventId}`, {
      params: { page, limit: 20 },
    });
    return {
      data: (data?.data ?? []) as Array<{
        _id: string;
        rating: number;
        title?: string;
        body?: string;
        userId?: { name?: string; email?: string };
        createdAt: string;
      }>,
      averageRating: Number(data?.averageRating ?? 0),
      reviewCount: Number(data?.reviewCount ?? 0),
      pagination: data?.pagination ?? { page, limit: 20, total: 0, pages: 1 },
    };
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function createEventReview(input: {
  eventId: string;
  rating: number;
  title?: string;
  body?: string;
}) {
  try {
    return await bffData(apiClient.post("/customer/reviews", input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function validateCouponRequest(input: {
  code: string;
  organizationId?: string;
  totalAmount: number;
}) {
  try {
    return await bffData<{
      code: string;
      description?: string;
      percentOff?: number;
      amountOff?: number;
      discount: number;
      finalAmount: number;
    }>(apiClient.post("/customer/coupons/validate", input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listMyBookings(): Promise<BookingRecord[]>;
export async function listMyBookings(query: {
  page: number;
  limit: number;
  q?: string;
}): Promise<Paginated<BookingRecord>>;
export async function listMyBookings(query?: {
  page: number;
  limit: number;
  q?: string;
}): Promise<BookingRecord[] | Paginated<BookingRecord>> {
  if (!(await isLiveApi())) {
    if (!query) return mockBookings;
    const term = query.q?.trim().toLowerCase();
    const rows = term
      ? mockBookings.filter((booking) =>
          [booking.bookingNumber, booking.eventTitle, booking.status, booking.paymentStatus]
            .some((value) => value?.toLowerCase().includes(term)),
        )
      : mockBookings;
    return paginate(rows, query.page, query.limit);
  }
  if (await isLiveApi()) {
    try {
      if (query) {
        return await paginatedData<BookingRecord>(
          apiClient.get("/bookings/me", { params: query }),
        );
      }
      const rows = await bffData<BookingRecord[]>(apiClient.get("/bookings/me"));
      return catalogIfEmpty(Array.isArray(rows) ? rows : [], mockBookings);
    } catch {
      return mockBookings;
    }
  }
  return mockBookings;
}

export async function getBooking(id: string) {
  if (await isLiveApi()) {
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
  if (isMongoId(id) && (await isLiveApi())) {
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

  return trackIdempotentRequest(key, async () => {
    if (isMongoId(bookingId) && (await isLiveApi())) {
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
        return { duplicate: false as const, key, paymentMethod, ...payload };
      } catch (error) {
        throw new Error(axiosMessage(error));
      }
    }
    return {
      duplicate: false as const,
      key,
      razorpayOrderId: `order_${key.slice(-8)}`,
      amount: mockBookings.find((b) => b._id === bookingId)?.totalAmount ?? 0,
      amountPaise: Math.round((mockBookings.find((b) => b._id === bookingId)?.totalAmount ?? 0) * 100),
      currency: "INR",
      paymentMethod,
    };
  });
}

export async function verifyPayment(payload: {
  bookingId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  if (isMongoId(payload.bookingId) && (await isLiveApi())) {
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

export async function listUsers(page = 1, search?: string) {
  if (await isLiveApi()) {
    try {
      const { data } = await apiClient.get("/users", { params: { page, limit: 20, search } });
      const rows = ((data.data ?? []) as Array<UserRecord & { _id?: string }>).map((row) => ({
        ...row,
        id: row.id ?? String(row._id ?? ""),
      }));
      const pagination = data.pagination as {
        page: number;
        limit: number;
        total: number;
        totalPages?: number;
        pages?: number;
      } | undefined;
      if (!pagination || typeof pagination.total !== "number") {
        throw new Error("The API returned invalid user pagination data");
      }
      return {
        data: rows,
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total: pagination.total,
          pages: Math.max(1, pagination.pages ?? pagination.totalPages ?? 1),
        },
      };
    } catch (error) {
      throw new Error(axiosMessage(error));
    }
  }
  const term = search?.trim().toLowerCase();
  const filtered = term
    ? mockUsers.filter((user) =>
        [user.email, user.name, user.phone, user.role]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term)),
      )
    : mockUsers;
  return paginate(filtered, page, 20);
}

export async function listEventManagers(page = 1, search?: string) {
  try {
    const { data } = await apiClient.get("/users/event-managers", {
      params: { page, limit: 20, search },
    });
    const rows = ((data.data ?? []) as Array<UserRecord & { _id?: string }>).map((row) => ({
      ...row,
      id: row.id ?? String(row._id ?? ""),
    }));
    const pagination = data.pagination as {
      page: number;
      limit: number;
      total: number;
      totalPages?: number;
      pages?: number;
    } | undefined;
    if (!pagination || typeof pagination.total !== "number") {
      throw new Error("The API returned invalid Event Manager pagination data");
    }
    return {
      data: rows,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total: pagination.total,
        pages: Math.max(1, pagination.pages ?? pagination.totalPages ?? 1),
      },
    };
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function createEventManager(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
}) {
  try {
    return await bffData<UserRecord>(apiClient.post("/users/event-managers", input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updateEventManager(
  userId: string,
  input: { name: string; email: string; phone?: string },
) {
  try {
    return await bffData<UserRecord>(apiClient.patch(`/users/event-managers/${userId}`, input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updateEventManagerStatus(
  userId: string,
  accountStatus: "active" | "blocked",
  reason?: string,
) {
  try {
    return await bffData<UserRecord>(
      apiClient.patch(`/users/event-managers/${userId}/status`, {
        accountStatus,
        ...(reason ? { reason } : {}),
      }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function getEventManagerAssignments(userId: string) {
  try {
    return await bffData<{ eventIds: string[] }>(
      apiClient.get(`/users/event-managers/${userId}/events`),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updateEventManagerAssignments(userId: string, eventIds: string[]) {
  try {
    return await bffData<{ eventIds: string[] }>(
      apiClient.put(`/users/event-managers/${userId}/events`, { eventIds }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listOrganizationEventsForAssignment(page = 1) {
  try {
    const { data } = await apiClient.get("/events", {
      params: { page, limit: 50 },
    });
    if (!Array.isArray(data.data) || !data.pagination) {
      throw new Error("The API returned invalid event pagination data");
    }
    return {
      data: data.data as EventRecord[],
      pagination: {
        page: Number(data.pagination.page) || page,
        limit: Number(data.pagination.limit) || 50,
        total: Number(data.pagination.total) || 0,
        pages: Math.max(1, Number(data.pagination.pages) || 1),
      },
    };
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listPayments() {
  return (await listAdminPayments(1, 100)).data;
}

export async function listAdminPayments(page = 1, limit = 20, q?: string) {
  try {
    return await paginatedData<PaymentRecord>(apiClient.get("/payments", { params: { page, limit, q } }));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function requestPaymentRefund(
  paymentId: string,
  input: { amount?: number; reason: string },
  idempotencyKey: string,
) {
  try {
    return await bffData<PaymentRefundRecord>(
      apiClient.post(`/payments/${paymentId}/refunds`, input, {
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listPaymentRefunds(paymentId: string) {
  try {
    return await bffData<PaymentRefundRecord[]>(apiClient.get(`/payments/${paymentId}/refunds`));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updateUserStatus(
  userId: string,
  input: { accountStatus?: "active" | "blocked"; isEmailVerified?: boolean; reason?: string },
) {
  try {
    return await bffData<UserRecord>(apiClient.patch(`/users/${userId}/status`, input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listRolePermissions() {
  try {
    return await bffData<Array<{ role: UserRecord["role"]; permissions: string[] }>>(
      apiClient.get("/roles"),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listEventReports(query: { page?: number; limit?: number; q?: string } = {}) {
  try {
    return await paginatedData<{
      _id: string;
      eventId: { _id: string; title: string; organizationId: string; status: string };
      reporterId: { _id: string; email: string };
      reason: string;
      status: string;
      createdAt: string;
    }>(apiClient.get("/events/reports", {
      params: { page: query.page ?? 1, limit: query.limit ?? 20, q: query.q },
    }));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function reviewEventReport(
  reportId: string,
  input: { status: "under_review" | "dismissed" | "actioned"; reviewNote?: string; eventAction?: "unpublish" | "cancel" },
) {
  try {
    return await apiClient.patch(`/events/reports/${reportId}`, input);
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listSupportTickets(page = 1, q?: string) {
  try {
    return await paginatedData<SupportTicketRecord>(
      apiClient.get("/support/tickets", { params: { page, limit: 50, q } }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listSupportQueue(query: {
  page?: number;
  q?: string;
  status?: SupportTicketRecord["status"];
  priority?: SupportTicketRecord["priority"];
  queue?: "all" | "mine" | "unassigned";
} = {}) {
  try {
    return await paginatedData<SupportTicketRecord>(
      apiClient.get("/support/tickets", {
        params: {
          page: query.page ?? 1,
          limit: 50,
          q: query.q,
          status: query.status,
          priority: query.priority,
          queue: query.queue,
        },
      }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function getSupportDashboard() {
  try {
    return await bffData<{
      total: number;
      open: number;
      inProgress: number;
      waiting: number;
      resolved: number;
      closed: number;
      assigned: number;
      unassigned: number;
      recent: SupportTicketRecord[];
    }>(apiClient.get("/support/dashboard"));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function getSupportTicket(id: string) {
  try {
    return await bffData<{
      ticket: SupportTicketRecord;
      messages: Array<{ _id: string; senderId: { _id: string; name?: string; email: string } | string; senderRole: string; visibility: "customer" | "internal"; message: string; createdAt: string }>;
      history: Array<{ _id: string; actorId: { _id: string; name?: string; email: string } | string; actorRole: string; action: string; details?: Record<string, unknown>; createdAt: string }>;
      booking: BookingRecord | null;
    }>(apiClient.get(`/support/tickets/${id}`));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function addSupportMessage(
  id: string,
  input: { message: string; visibility: "customer" | "internal" },
) {
  try {
    return await bffData<unknown>(apiClient.post(`/support/tickets/${id}/messages`, input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updateSupportTicket(
  id: string,
  input: {
    status?: SupportTicketRecord["status"];
    priority?: SupportTicketRecord["priority"];
    resolution?: string;
    assignedTo?: string | null;
    category?: SupportTicketRecord["category"];
    escalate?: boolean;
  },
) {
  try {
    return await apiClient.patch(`/support/tickets/${id}`, input);
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listAuditEvents(page = 1, q?: string) {
  try {
    return await paginatedData<AuditLogRecord>(
      apiClient.get("/audit", { params: { page, limit: 50, q } }),
    );
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function getPlatformSettings() {
  try {
    return await bffData<PlatformSettingsRecord>(apiClient.get("/settings"));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function updatePlatformSettings(
  input: Omit<Partial<PlatformSettingsRecord>, "supportEmail"> & { supportEmail?: string | null },
) {
  try {
    return await bffData<PlatformSettingsRecord>(apiClient.patch("/settings", input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function listNotifications(): Promise<NotificationRecord[]>;
export async function listNotifications(query: {
  page: number;
  limit: number;
  q?: string;
}): Promise<Paginated<NotificationRecord>>;
export async function listNotifications(query?: {
  page: number;
  limit: number;
  q?: string;
}): Promise<NotificationRecord[] | Paginated<NotificationRecord>> {
  if (forceMocks) {
    return query
      ? {
          data: [],
          pagination: { page: query.page, limit: query.limit, total: 0, pages: 1 },
        }
      : [];
  }
  try {
    const result = await paginatedData<NotificationRecord & { _id?: string; readAt?: string }>(
      apiClient.get("/notifications", {
        params: query ?? { page: 1, limit: 50 },
      }),
    );
    const data = result.data.map((item) => ({
      ...item,
      id: item.id ?? item._id ?? "",
      read: Boolean(item.readAt),
    }));
    return query ? { ...result, data } : data;
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function markNotificationRead(id: string) {
  try {
    return await apiClient.patch(`/notifications/${id}/read`);
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function getUnreadNotificationCount() {
  if (forceMocks) return { count: 0 };
  try {
    return await bffData<{ count: number }>(apiClient.get("/notifications/unread-count"));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function markAllNotificationsRead() {
  if (forceMocks) return { updated: 0 };
  try {
    return await bffData<{ updated: number }>(apiClient.patch("/notifications/read-all"));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function dismissNotification(id: string) {
  try {
    return await apiClient.delete(`/notifications/${id}`);
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
}

export async function broadcastNotification(input: {
  title: string;
  body: string;
  type: NotificationRecord["type"];
}) {
  try {
    return await bffData<{ recipients: number }>(apiClient.post("/notifications/broadcast", input));
  } catch (error) {
    throw new Error(axiosMessage(error));
  }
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
