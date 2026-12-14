"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Form, Formik } from "formik";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Field, Input, PasswordInput, Select } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { CustomerShell } from "@/components/layout/customer-shell";
import {
  createBooking,
  createPayment,
  getBooking,
  listMyBookings,
  requestBookingRefund,
  validateCouponRequest,
  verifyPayment,
} from "@/lib/api/services";
import { axiosMessage } from "@/lib/http/axios-client";
import { paymentSchema } from "@/lib/validation/schemas";
import { bookingTotal } from "@/lib/booking-math";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { createIdempotencyKey } from "@/lib/idempotency";
import { useCartStore } from "@/stores/cart-store";
import { useToastStore } from "@/stores/toast-store";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useAuthStore } from "@/stores/auth-store";

type RazorpaySuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

declare global {
  interface Window {
    Razorpay?: new (options: {
      key: string;
      order_id: string;
      amount?: number;
      currency?: string;
      handler: (response: RazorpaySuccess) => void;
      modal?: { ondismiss?: () => void };
    }) => { open: () => void };
  }
}

function loadRazorpay() {
  if (typeof window === "undefined") return Promise.reject(new Error("Payment provider is not configured"));
  if (window.Razorpay) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Razorpay"));
    document.body.appendChild(script);
  });
}

function payWithRazorpay(order: {
  keyId?: string;
  razorpayOrderId?: string;
  amountPaise?: number;
  currency?: string;
}) {
  return new Promise<RazorpaySuccess>((resolve, reject) => {
    const RazorpayCheckout = window.Razorpay;
    if (!RazorpayCheckout || !order.keyId || !order.razorpayOrderId) {
      reject(new Error("Payment provider is not configured"));
      return;
    }
    const checkout = new RazorpayCheckout({
      key: order.keyId,
      order_id: order.razorpayOrderId,
      amount: order.amountPaise,
      currency: order.currency ?? "INR",
      handler: (response: RazorpaySuccess) => resolve(response),
      modal: { ondismiss: () => reject(new Error("Payment cancelled")) },
    });
    checkout.open();
  });
}

export function CheckoutScreen() {
  const items = useCartStore((s) => s.items);
  const setBookingId = useCartStore((s) => s.setBookingId);
  const router = useRouter();
  const push = useToastStore((s) => s.push);
  const [loading, setLoading] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [appliedCode, setAppliedCode] = useState("");
  const [couponNote, setCouponNote] = useState("");
  const [discount, setDiscount] = useState(0);
  const [couponBusy, setCouponBusy] = useState(false);
  const bookingKey = useRef(createIdempotencyKey("booking"));
  const total = bookingTotal(items);
  const payable = Math.max(0, total - discount);

  function clearCoupon() {
    setAppliedCode("");
    setDiscount(0);
    setCouponNote("");
  }

  return (
    <CustomerShell>
      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <h1 className="font-display text-4xl">Hold these seats</h1>
          <p className="mt-2 text-sm text-ink/55">
            Creating a booking decrements inventory in a Mongo transaction. You have 15 minutes to pay.
          </p>
          <div className="mt-6 grid gap-3">
            {items.map((item) => (
              <Card key={item.ticketId} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">{item.ticketName}</p>
                  <p className="text-sm text-ink/55">
                    {item.eventTitle} · ×{item.quantity}
                  </p>
                </div>
                <p>{formatCurrency(item.unitPrice * item.quantity)}</p>
              </Card>
            ))}
          </div>
        </div>
        <Card className="h-fit p-6">
          <p className="text-sm text-ink/55">Order summary</p>
          <div className="mt-3 grid gap-1 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-ink/55">Ticket subtotal</span>
              <span>{formatCurrency(total)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-ink/55">Discount{appliedCode ? ` (${appliedCode})` : ""}</span>
              <span>{discount > 0 ? `−${formatCurrency(discount)}` : formatCurrency(0)}</span>
            </div>
            <div className="mt-2 flex justify-between gap-3 border-t border-ink/10 pt-2">
              <span className="font-medium">Payable</span>
              <span className="font-display text-3xl">{formatCurrency(payable)}</span>
            </div>
          </div>
          <div className="mt-4 grid gap-2">
            <Field label="Promo code">
              <Input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="e.g. EH_TEST10"
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!couponCode.trim() || couponBusy}
                onClick={async () => {
                  setCouponBusy(true);
                  try {
                    const result = await validateCouponRequest({
                      code: couponCode.trim(),
                      totalAmount: total,
                    });
                    setDiscount(result.discount);
                    setAppliedCode(result.code);
                    setCouponNote(result.description || `${result.code} applied`);
                    push({
                      title: "Promo applied",
                      description: `${result.code}: save ${formatCurrency(result.discount)}`,
                    });
                  } catch (error) {
                    clearCoupon();
                    push({
                      title: "Promo not applied",
                      description: axiosMessage(error),
                      tone: "err",
                    });
                  } finally {
                    setCouponBusy(false);
                  }
                }}
              >
                {couponBusy ? "Checking…" : "Apply"}
              </Button>
              {appliedCode ? (
                <Button type="button" size="sm" variant="ghost" onClick={clearCoupon}>
                  Remove
                </Button>
              ) : null}
            </div>
            {couponNote ? <p className="text-xs text-ink/50">{couponNote}</p> : null}
            <p className="text-xs text-ink/45">
              Discount is re-validated on the server when you reserve. Payment charges the booking total only.
            </p>
          </div>
          <Button
            className="mt-6 w-full"
            variant="accent"
            disabled={items.length === 0 || loading}
            onClick={async () => {
              setLoading(true);
              try {
                const booking = await createBooking(
                  items[0].eventId,
                  items,
                  bookingKey.current,
                  appliedCode || undefined,
                );
                setBookingId(booking._id);
                router.push(`/payment?bookingId=${booking._id}`);
              } catch (error) {
                push({
                  title: "Hold failed",
                  description: axiosMessage(error),
                  tone: "err",
                });
              } finally {
                setLoading(false);
              }
            }}
          >
            {loading ? "Reserving…" : "Reserve and pay"}
          </Button>
        </Card>
      </div>
    </CustomerShell>
  );
}

const paymentMethods = [
  { value: "upi", label: "UPI" },
  { value: "card", label: "Debit / credit card" },
  { value: "netbanking", label: "Net banking" },
  { value: "wallet", label: "Wallet" },
];

export function PaymentScreen() {
  const router = useRouter();
  const items = useCartStore((s) => s.items);
  const bookingIdFromStore = useCartStore((s) => s.bookingId);
  const paymentKey = useCartStore((s) => s.paymentKey);
  const setPaymentKey = useCartStore((s) => s.setPaymentKey);
  const push = useToastStore((s) => s.push);
  const clicking = useRef(false);
  const [bookingId, setBookingId] = useState(bookingIdFromStore ?? "");
  const [heldBooking, setHeldBooking] = useState<Awaited<ReturnType<typeof getBooking>> | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("bookingId");
    if (q) setBookingId(q);
  }, []);

  useEffect(() => {
    if (!bookingId) return;
    let active = true;
    getBooking(bookingId)
      .then((booking) => {
        if (!active) return;
        setHeldBooking(booking);
        if (booking.status === "CONFIRMED" && booking.paymentStatus === "SUCCESS") {
          router.replace(`/confirmation/${booking._id}`);
        }
      })
      .catch(() => {
        if (active) setHeldBooking(null);
      });
    return () => {
      active = false;
    };
  }, [bookingId, router]);

  const payableAmount = heldBooking?.totalAmount ?? bookingTotal(items);
  const subtotalAmount = heldBooking?.subtotalAmount ?? payableAmount;
  const discountAmount = heldBooking?.discountAmount ?? 0;
  const clearCart = useCartStore((s) => s.clear);

  return (
    <CustomerShell>
      <div className="max-w-xl">
        <Card className="p-6 sm:p-8">
          <Badge tone="warn">Razorpay sandbox</Badge>
          <h1 className="mt-3 font-display text-4xl">Pay now</h1>
          <p className="mt-2 text-sm text-ink/55">
            Double-clicks share one in-flight payment request. If checkout was cancelled, tap Pay Now again.
          </p>
          <div className="mt-4 grid gap-1 text-sm">
            <p>{heldBooking?.eventTitle ?? items[0]?.eventTitle ?? "Held booking"}</p>
            {discountAmount > 0 ? (
              <>
                <div className="flex justify-between gap-3 text-ink/55">
                  <span>Subtotal</span>
                  <span>{formatCurrency(subtotalAmount)}</span>
                </div>
                <div className="flex justify-between gap-3 text-ink/55">
                  <span>Discount{heldBooking?.couponCode ? ` (${heldBooking.couponCode})` : ""}</span>
                  <span>−{formatCurrency(discountAmount)}</span>
                </div>
              </>
            ) : null}
            <div className="flex justify-between gap-3 font-medium">
              <span>Payable</span>
              <span>{formatCurrency(payableAmount)}</span>
            </div>
          </div>
          <Formik
            initialValues={{
              method: "",
              upiId: "",
              cardNumber: "",
              cardName: "",
              cardExpiry: "",
              cardCvv: "",
              bank: "",
              wallet: "",
            }}
            validationSchema={paymentSchema}
            onSubmit={async (values, helpers) => {
              if (!bookingId) {
                helpers.setStatus("Missing booking. Go back to checkout and reserve again.");
                helpers.setSubmitting(false);
                return;
              }
              if (clicking.current) {
                push({
                  title: "Payment already in flight",
                  description: "Please wait for the current checkout to finish.",
                });
                helpers.setSubmitting(false);
                return;
              }
              clicking.current = true;
              const key = paymentKey ?? createIdempotencyKey(bookingId || "pay");
              setPaymentKey(key);
              try {
                const latest = await getBooking(bookingId);
                setHeldBooking(latest);
                if (latest.status === "CONFIRMED" && latest.paymentStatus === "SUCCESS") {
                  clearCart();
                  router.replace(`/confirmation/${bookingId}`);
                  return;
                }

                const order = await createPayment(bookingId, key, values.method);
                if (!order.razorpayOrderId && !order.keyId) {
                  throw new Error("Payment provider did not return a checkout order");
                }
                await loadRazorpay();
                const paid = await payWithRazorpay(order);
                await verifyPayment({
                  bookingId,
                  razorpay_order_id: paid.razorpay_order_id,
                  razorpay_payment_id: paid.razorpay_payment_id,
                  razorpay_signature: paid.razorpay_signature,
                });
                helpers.resetForm();
                clearCart();
                router.replace(`/confirmation/${bookingId}`);
              } catch (error) {
                // Allow a fresh attempt after cancel / failure; keep booking hold.
                setPaymentKey(createIdempotencyKey(bookingId || "pay"));
                const message =
                  error instanceof Error ? error.message : "Payment could not complete";
                if (/cancelled/i.test(message)) {
                  helpers.setStatus("Payment cancelled. You can tap Pay Now again.");
                  push({
                    title: "Payment cancelled",
                    description: "Your seats are still held until the timer expires.",
                  });
                } else {
                  // Already paid / webhook confirmed — leave Pay Now instead of dead-ending.
                  try {
                    const latest = await getBooking(bookingId);
                    setHeldBooking(latest);
                    if (latest.status === "CONFIRMED" && latest.paymentStatus === "SUCCESS") {
                      clearCart();
                      router.replace(`/confirmation/${bookingId}`);
                      return;
                    }
                  } catch {
                    /* keep user on pay screen */
                  }
                  helpers.setStatus(message);
                  push({
                    title: "Payment could not complete",
                    description: message,
                    tone: "err",
                  });
                }
              } finally {
                clicking.current = false;
                helpers.setSubmitting(false);
              }
            }}
          >
            {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status }) => (
              <Form className="mt-6 grid gap-4" noValidate>
                <Field label="Payment method" error={touched.method ? errors.method : undefined}>
                  <Select
                    name="method"
                    value={values.method}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.method && errors.method)}
                  >
                    <option value="">Select a method</option>
                    {paymentMethods.map((method) => (
                      <option key={method.value} value={method.value}>
                        {method.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                {values.method === "upi" ? (
                  <Field label="UPI ID" error={touched.upiId ? errors.upiId : undefined}>
                    <Input
                      name="upiId"
                      placeholder="name@upi"
                      value={values.upiId}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      aria-invalid={Boolean(touched.upiId && errors.upiId)}
                    />
                  </Field>
                ) : null}
                {values.method === "card" ? (
                  <>
                    <Field label="Name on card" error={touched.cardName ? errors.cardName : undefined}>
                      <Input
                        name="cardName"
                        value={values.cardName}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        aria-invalid={Boolean(touched.cardName && errors.cardName)}
                      />
                    </Field>
                    <Field
                      label="Card number"
                      error={touched.cardNumber ? errors.cardNumber : undefined}
                    >
                      <Input
                        name="cardNumber"
                        inputMode="numeric"
                        maxLength={16}
                        value={values.cardNumber}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        aria-invalid={Boolean(touched.cardNumber && errors.cardNumber)}
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field
                        label="Expiry (MM/YY)"
                        error={touched.cardExpiry ? errors.cardExpiry : undefined}
                      >
                        <Input
                          name="cardExpiry"
                          placeholder="12/28"
                          value={values.cardExpiry}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          aria-invalid={Boolean(touched.cardExpiry && errors.cardExpiry)}
                        />
                      </Field>
                      <Field label="CVV" error={touched.cardCvv ? errors.cardCvv : undefined}>
                        <PasswordInput
                          name="cardCvv"
                          inputMode="numeric"
                          maxLength={4}
                          value={values.cardCvv}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          aria-invalid={Boolean(touched.cardCvv && errors.cardCvv)}
                          autoComplete="cc-csc"
                        />
                      </Field>
                    </div>
                  </>
                ) : null}
                {values.method === "netbanking" ? (
                  <Field label="Bank" error={touched.bank ? errors.bank : undefined}>
                    <Select
                      name="bank"
                      value={values.bank}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      aria-invalid={Boolean(touched.bank && errors.bank)}
                    >
                      <option value="">Select a bank</option>
                      <option value="hdfc">HDFC Bank</option>
                      <option value="icici">ICICI Bank</option>
                      <option value="sbi">State Bank of India</option>
                      <option value="axis">Axis Bank</option>
                    </Select>
                  </Field>
                ) : null}
                {values.method === "wallet" ? (
                  <Field label="Wallet" error={touched.wallet ? errors.wallet : undefined}>
                    <Select
                      name="wallet"
                      value={values.wallet}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      aria-invalid={Boolean(touched.wallet && errors.wallet)}
                    >
                      <option value="">Select a wallet</option>
                      <option value="paytm">Paytm</option>
                      <option value="phonepe">PhonePe</option>
                      <option value="amazonpay">Amazon Pay</option>
                    </Select>
                  </Field>
                ) : null}
                {status ? (
                  <p className="text-sm text-red-600" role="alert">
                    {status}
                  </p>
                ) : null}
                <Button className="w-full" variant="accent" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Paying…" : "Pay Now"}
                </Button>
              </Form>
            )}
          </Formik>
        </Card>
      </div>
    </CustomerShell>
  );
}

export function ConfirmationScreen() {
  const { id } = useParams<{ id: string }>();
  const clear = useCartStore((s) => s.clear);
  const [loading, setLoading] = useState(true);
  const [number, setNumber] = useState("");
  const [amount, setAmount] = useState(0);

  useEffect(() => {
    if (!id) return;
    getBooking(id)
      .then((booking) => {
        setNumber(booking.bookingNumber);
        setAmount(booking.totalAmount);
      })
      .catch(() => {
        setNumber(id);
      })
      .finally(() => {
        setLoading(false);
        clear();
      });
  }, [clear, id]);

  return (
    <CustomerShell>
      <div className="max-w-2xl py-6 text-center sm:py-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/45">You are in</p>
        <h1 className="mt-2 font-display text-4xl">Booking confirmed</h1>
        <p className="mt-3 text-sm text-ink/55">
          {loading ? "Loading…" : `${number} · ${formatCurrency(amount)}`}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/bookings">
            <Button>My bookings</Button>
          </Link>
          <Link href="/customer/tickets">
            <Button variant="outline">My tickets</Button>
          </Link>
          <Link href="/events">
            <Button variant="outline">More events</Button>
          </Link>
        </div>
      </div>
    </CustomerShell>
  );
}

const PAST_BOOKING_STATUSES = new Set(["CANCELLED", "FAILED", "EXPIRED"]);

export function BookingsScreen() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof getBooking>>[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim());

  useEffect(() => {
    let active = true;
    listMyBookings({ page, limit: 20, q: debouncedSearch })
      .then((result) => {
        if (!active || Array.isArray(result)) return;
        setRows(result.data);
        setPages(result.pagination.pages);
        setError("");
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load bookings");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, page]);

  const upcoming = rows.filter((booking) => !PAST_BOOKING_STATUSES.has(booking.status));
  const past = rows.filter((booking) => PAST_BOOKING_STATUSES.has(booking.status));

  function BookingRow({ booking }: { booking: Awaited<ReturnType<typeof getBooking>> }) {
    return (
      <Link href={`/bookings/${booking._id}`}>
        <Card className="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">{booking.eventTitle ?? booking.bookingNumber}</p>
            <p className="text-sm text-ink/55">
              {booking.bookingNumber} · {formatDateTime(booking.createdAt)}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Badge tone={booking.status === "CONFIRMED" ? "ok" : "warn"}>{booking.status}</Badge>
            <span>{formatCurrency(booking.totalAmount)}</span>
          </div>
        </Card>
      </Link>
    );
  }

  return (
    <CustomerShell>
      <div>
        <h1 className="font-display text-4xl">My bookings</h1>
        <p className="mt-2 text-sm text-ink/55">Upcoming holds, confirmed tickets, and past bookings.</p>
        <SearchInput
          className="mt-4"
          placeholder="Search booking ID, event, or status"
          value={search}
          loading={loading || search.trim() !== debouncedSearch}
          onChange={(value) => {
            setPage(1);
            setLoading(true);
            setSearch(value);
          }}
        />
        {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
        <div className="mt-6 grid gap-6">
          {loading ? <p>Loading…</p> : null}
          {!loading && rows.length === 0 && !error ? (
            <p className="text-sm text-ink/55">{debouncedSearch ? "No bookings match your search." : "No bookings yet."}</p>
          ) : null}
          {upcoming.length ? (
            <section className="grid gap-3">
              <h2 className="font-display text-2xl">Upcoming / active</h2>
              {upcoming.map((booking) => (
                <BookingRow key={booking._id} booking={booking} />
              ))}
            </section>
          ) : null}
          {past.length ? (
            <section className="grid gap-3">
              <h2 className="font-display text-2xl">Past</h2>
              {past.map((booking) => (
                <BookingRow key={booking._id} booking={booking} />
              ))}
            </section>
          ) : null}
        </div>
        {pages > 1 ? (
          <div className="mt-4 flex items-center justify-end gap-3 text-sm">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
            <span>Page {page} of {pages}</span>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
          </div>
        ) : null}
      </div>
    </CustomerShell>
  );
}

function qrUrl(payload: string) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(payload)}`;
}

export function BookingDetailScreen() {
  const { id } = useParams<{ id: string }>();
  const push = useToastStore((s) => s.push);
  const user = useAuthStore((s) => s.user);
  const [booking, setBooking] = useState<Awaited<ReturnType<typeof getBooking>> | null>(null);
  const [refundBusy, setRefundBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    getBooking(id).then(setBooking);
  }, [id]);

  if (!booking) {
    return (
      <CustomerShell>
        <p className="text-sm text-ink/55">Loading…</p>
      </CustomerShell>
    );
  }

  const isPaidConfirmed =
    booking.status === "CONFIRMED" && booking.paymentStatus === "SUCCESS";
  const canCancelHold =
    booking.status !== "CANCELLED" &&
    booking.status !== "EXPIRED" &&
    booking.status !== "FAILED" &&
    !isPaidConfirmed;

  return (
    <CustomerShell>
      <div className="max-w-3xl">
        <div className="print:hidden">
          <h1 className="font-display text-4xl">{booking.bookingNumber}</h1>
          <p className="mt-2 text-sm text-ink/55">{booking.eventTitle}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge>{booking.status}</Badge>
            <Badge tone="teal">{booking.paymentStatus}</Badge>
          </div>
        </div>

        <div id="booking-invoice" className="mt-6">
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-ink/45">Invoice / e-ticket</p>
                <h2 className="mt-1 font-display text-3xl">{booking.bookingNumber}</h2>
                <p className="mt-1 text-sm text-ink/60">{booking.eventTitle}</p>
                <p className="mt-1 text-sm text-ink/45">{formatDateTime(booking.createdAt)}</p>
                {user?.email ? <p className="mt-1 text-sm text-ink/45">{user.email}</p> : null}
              </div>
              <p className="font-display text-2xl">{formatCurrency(booking.totalAmount)}</p>
            </div>
            <div className="mt-6 divide-y divide-ink/8 border-t border-ink/8">
              {booking.items.map((item) => (
                <div key={item.ticketId} className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">
                      {item.ticketName} × {item.quantity}
                    </p>
                    <p className="text-sm text-ink/55">
                      {formatCurrency(item.unitPrice)} each · {formatCurrency(item.totalPrice)}
                    </p>
                  </div>
                  {isPaidConfirmed ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrUrl(`${booking.bookingNumber}|${item.ticketId}|${item.ticketName}|${item.quantity}`)}
                      alt={`QR for ${item.ticketName}`}
                      width={120}
                      height={120}
                      className="rounded-lg border border-ink/10 bg-white p-2"
                    />
                  ) : null}
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="mt-6 flex flex-wrap gap-3 print:hidden">
          {isPaidConfirmed ? (
            <Button variant="outline" onClick={() => window.print()}>
              Print / save invoice
            </Button>
          ) : null}
          {canCancelHold ? (
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  const { cancelBooking } = await import("@/lib/api/services");
                  await cancelBooking(booking._id);
                  setBooking({ ...booking, status: "CANCELLED" });
                  push({ title: "Booking cancelled" });
                } catch (error) {
                  push({
                    title: "Cancellation failed",
                    description: axiosMessage(error),
                    tone: "err",
                  });
                }
              }}
            >
              Cancel booking
            </Button>
          ) : null}
          {isPaidConfirmed ? (
            <Button
              variant="outline"
              disabled={refundBusy}
              onClick={async () => {
                const reason = window.prompt("Why do you need a refund? (min 10 characters)");
                if (!reason || reason.trim().length < 10) {
                  push({ title: "Refund reason too short", tone: "err" });
                  return;
                }
                setRefundBusy(true);
                try {
                  await requestBookingRefund(booking._id, reason.trim());
                  push({
                    title: "Refund request submitted",
                    description: "A support ticket was opened for your booking.",
                  });
                } catch (error) {
                  push({
                    title: "Refund request failed",
                    description: axiosMessage(error),
                    tone: "err",
                  });
                } finally {
                  setRefundBusy(false);
                }
              }}
            >
              {refundBusy ? "Submitting…" : "Request refund"}
            </Button>
          ) : null}
          <Link href="/customer/support">
            <Button variant="ghost">Contact support</Button>
          </Link>
        </div>
      </div>
    </CustomerShell>
  );
}
