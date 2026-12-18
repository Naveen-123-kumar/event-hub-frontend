export type UserRole =
  | "super_admin"
  | "organization_admin"
  | "event_manager"
  | "customer"
  | "support_agent";
export type AccountStatus = "active" | "blocked";
export type OrganizationStatus = "pending" | "active" | "inactive" | "rejected" | "suspended";

export type EventStatus = "DRAFT" | "PUBLISHED" | "CANCELLED" | "COMPLETED";
export type TicketStatus = "ACTIVE" | "INACTIVE";
export type BookingStatus =
  | "PENDING"
  | "RESERVED"
  | "PAYMENT_PENDING"
  | "CONFIRMED"
  | "CANCELLED"
  | "FAILED"
  | "EXPIRED";
export type PaymentStatus = "PENDING" | "SUCCESS" | "FAILED" | "REFUNDED";

export interface AccessTokenPayload {
  userId: string;
  role: UserRole;
  organizationId?: string;
  email?: string;
  exp?: number;
  iat?: number;
}

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  isEmailVerified?: boolean;
  name?: string;
  phone?: string;
}

export interface EmailOtpChallenge {
  emailOtpRequired: true;
  email: string;
  password: string;
  expiresAt?: string;
  resendAfterSeconds?: number;
}

export interface EventRecord {
  _id: string;
  title: string;
  description?: string;
  venue: string;
  city: string;
  startDate: string;
  endDate: string;
  capacity: number;
  registeredCount: number;
  status: EventStatus;
  organizationId?: string | { _id: string; name?: string };
  organizationName?: string;
  imageUrl?: string;
  category?: string;
}

export interface TicketRecord {
  _id: string;
  eventId: string;
  name: string;
  description?: string;
  price: number;
  quantity: number;
  availableQuantity: number;
  saleStartDate: string;
  saleEndDate: string;
  status: TicketStatus;
}

export interface BookingItem {
  ticketId: string;
  ticketName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface BookingRecord {
  _id: string;
  bookingNumber: string;
  userId: string;
  eventId: string;
  eventTitle?: string;
  items: BookingItem[];
  subtotalAmount?: number;
  discountAmount?: number;
  couponCode?: string;
  totalAmount: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentTransactionId?: string;
  expiresAt: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  bookingId: string;
  bookingNumber?: string;
  amount: number;
  currency: string;
  status: string;
  paymentMethod?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  paidAt?: string;
  createdAt: string;
  refundedAmount?: number;
}

export interface PaymentRefundRecord {
  _id: string;
  paymentId: string;
  bookingId: string;
  razorpayRefundId?: string;
  amountPaise: number;
  reason: string;
  status: "pending" | "processed" | "failed";
  createdAt: string;
}

export interface SupportTicketRecord {
  _id: string;
  userId: { _id: string; email: string } | string;
  organizationId?: { _id: string; name: string } | string;
  bookingId?: string;
  subject: string;
  description: string;
  status: "open" | "in_progress" | "waiting" | "resolved" | "closed";
  priority: "low" | "normal" | "high" | "urgent";
  category?: "general" | "booking" | "payment" | "refund" | "event" | "account" | "technical";
  assignedTo?: { _id: string; name?: string; email: string } | string;
  resolution?: string;
  createdAt: string;
}

export interface AuditLogRecord {
  _id: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId?: string;
  organizationId?: string;
  reason?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface PlatformSettingsRecord {
  bookingHoldMinutes: number;
  commissionRateBps: number;
  notificationsEnabled: boolean;
  supportEmail?: string | null;
}

export interface OrganizationRecord {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  email?: string;
  phone?: string;
  logo?: string;
  status: OrganizationStatus;
  statusReason?: string;
}

export interface UserRecord {
  id: string;
  name?: string;
  email: string;
  phone?: string;
  role: UserRole;
  organizationId?: string | { _id: string; name?: string } | null;
  assignedEventIds?: string[];
  isEmailVerified: boolean;
  createdAt: string;
  accountStatus?: AccountStatus;
  blockedReason?: string;
}

export interface NotificationRecord {
  id: string;
  title: string;
  body: string;
  type: "booking" | "payment" | "system" | "event";
  read: boolean;
  createdAt: string;
}

export interface CartItem {
  eventId: string;
  eventTitle: string;
  ticketId: string;
  ticketName: string;
  unitPrice: number;
  quantity: number;
  availableQuantity: number;
}

export interface Paginated<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface CmsFaq {
  id: number;
  question: string;
  answer: string;
  category: string;
}

export interface CmsBanner {
  id: number;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
  imageUrl?: string;
}

export interface CmsPage {
  slug: string;
  title: string;
  excerpt?: string;
  paragraphs: string[];
}
