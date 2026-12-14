"use client";

import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { Form, Formik } from "formik";
import { useEffect, useMemo, useState } from "react";
import { EventCard } from "@/components/events/event-card";
import { EventDateTime } from "@/components/events/event-date-time";
import { CustomerShell } from "@/components/layout/customer-shell";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { EmptyState, Skeleton } from "@/components/ui/skeleton";
import {
  createEventReview,
  getCustomerPreferences,
  getEvent,
  getEventTickets,
  listEventReviews,
  listEvents,
  reportEventRequest,
  toggleWishlist,
  trackRecentlyViewed,
} from "@/lib/api/services";
import { mockCities } from "@/lib/mocks/data";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { assertTicketAvailability } from "@/lib/booking-math";
import type { CartItem, EventRecord, TicketRecord } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { useToastStore } from "@/stores/toast-store";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { eventReviewSchema } from "@/lib/validation/schemas";

function organizerLabel(event: EventRecord) {
  if (event.organizationName) return event.organizationName;
  if (event.organizationId && typeof event.organizationId === "object") {
    return event.organizationId.name ?? "Organizer";
  }
  return null;
}

function buildCalendarUrl(event: EventRecord) {
  const start = new Date(event.startDate).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = new Date(event.endDate).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${start}/${end}`,
    details: event.description ?? "",
    location: `${event.venue}, ${event.city}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function EventListScreen() {
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q.trim());
  const [city, setCity] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [pages, setPages] = useState(1);

  useEffect(() => {
    let active = true;
    listEvents({ q: debouncedQ, city: city || undefined, page })
      .then((res) => {
        if (!active) return;
        setEvents(res.data);
        setPages(res.pagination.pages);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQ, city, page]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-rust">Calendar</p>
          <h1 className="font-display text-4xl sm:text-5xl">What is on</h1>
        </div>
        <div className="flex w-full flex-col gap-2 sm:flex-row md:w-auto">
          <SearchInput
            placeholder="Search title or city"
            value={q}
            loading={loading || q.trim() !== debouncedQ}
            onChange={(value) => {
              setPage(1);
              setLoading(true);
              setQ(value);
            }}
          />
          <Select
            value={city}
            onChange={(e) => {
              setPage(1);
              setLoading(true);
              setCity(e.target.value);
            }}
          >
            <option value="">All cities</option>
            {mockCities.map((cityName) => (
              <option key={cityName}>{cityName}</option>
            ))}
          </Select>
        </div>
      </div>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {loading
          ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-72" />)
          : events.map((event) => <EventCard key={event._id} event={event} />)}
      </div>
      {!loading && events.length === 0 ? (
        <EmptyState title="No rooms tonight" body="Try another city or clear the search." />
      ) : null}
      <div className="mt-8 flex justify-center gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => { setLoading(true); setPage((p) => p - 1); }}>
          Previous
        </Button>
        <Button variant="outline" disabled={page >= pages} onClick={() => { setLoading(true); setPage((p) => p + 1); }}>
          Next
        </Button>
      </div>
    </div>
  );
}

export function EventDetailScreen({ initialEvent }: { initialEvent?: EventRecord }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setItems = useCartStore((s) => s.setItems);
  const push = useToastStore((s) => s.push);
  const [event, setEvent] = useState<EventRecord | null>(initialEvent ?? null);
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [wishlisted, setWishlisted] = useState(false);
  const [reviews, setReviews] = useState<Awaited<ReturnType<typeof listEventReviews>> | null>(null);

  useEffect(() => {
    const eventId = initialEvent?._id ?? id;
    if (!eventId) return;
    Promise.all([
      initialEvent ? Promise.resolve(initialEvent) : getEvent(eventId),
      getEventTickets(eventId),
      listEventReviews(eventId).catch(() => null),
    ]).then(([e, t, reviewResult]) => {
      setEvent(e);
      setTickets(t);
      if (reviewResult) setReviews(reviewResult);
    });
    if (user) {
      void trackRecentlyViewed(eventId);
      getCustomerPreferences()
        .then((prefs) => {
          setWishlisted((prefs.wishlistEventIds ?? []).includes(eventId));
        })
        .catch(() => undefined);
    }
  }, [id, initialEvent, user]);

  const selected = useMemo(() => {
    if (!event) return [] as CartItem[];
    return tickets
      .filter((ticket) => (qty[ticket._id] ?? 0) > 0)
      .map((ticket) => ({
        eventId: event._id,
        eventTitle: event.title,
        ticketId: ticket._id,
        ticketName: ticket.name,
        unitPrice: ticket.price,
        quantity: qty[ticket._id],
        availableQuantity: ticket.availableQuantity,
      }));
  }, [event, qty, tickets]);

  const total = selected.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const organizer = event ? organizerLabel(event) : null;

  if (!event) {
    return (
      <CustomerShell>
        <Skeleton className="h-[420px]" />
      </CustomerShell>
    );
  }

  return (
    <CustomerShell>
      <div className="grid gap-8 lg:grid-cols-[1.3fr_0.9fr]">
        <div>
          <div className="relative aspect-[16/9] overflow-hidden rounded-[2rem]">
            <Image
              src={event.imageUrl ?? "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1600&q=80"}
              alt={event.title}
              fill
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 60vw"
              priority
            />
          </div>
          <div className="mt-6">
            <div className="flex flex-wrap gap-2">
              <Badge>{event.city}</Badge>
              {event.category ? <Badge>{event.category}</Badge> : null}
            </div>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl">{event.title}</h1>
            {organizer ? <p className="mt-2 text-sm text-ink/60">Organized by {organizer}</p> : null}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <EventDateTime label="Event Starts" value={event.startDate} />
              <EventDateTime label="Event Ends" value={event.endDate} />
            </div>
            <p className="mt-4 max-w-2xl text-ink/80">{event.description}</p>
            <p className="mt-4 text-sm text-ink/55">
              {event.venue} · {event.registeredCount}/{event.capacity} registered
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {user ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      const result = await toggleWishlist(event._id);
                      setWishlisted(result.wishlisted);
                      push({ title: result.wishlisted ? "Saved to wishlist" : "Removed from wishlist" });
                    } catch (error) {
                      push({
                        title: "Wishlist update failed",
                        description: error instanceof Error ? error.message : "",
                        tone: "err",
                      });
                    }
                  }}
                >
                  {wishlisted ? "Saved" : "Save"}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(window.location.href);
                    push({ title: "Link copied" });
                  } catch {
                    push({ title: "Could not copy link", tone: "err" });
                  }
                }}
              >
                Share
              </Button>
              <a href={buildCalendarUrl(event)} target="_blank" rel="noreferrer">
                <Button size="sm" variant="outline">
                  Add to calendar
                </Button>
              </a>
              {user ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    const reason = window.prompt("Why are you reporting this event? (min 10 characters)");
                    if (!reason || reason.trim().length < 10) return;
                    try {
                      await reportEventRequest(event._id, reason.trim());
                      push({ title: "Report submitted" });
                    } catch (error) {
                      push({
                        title: "Could not report event",
                        description: error instanceof Error ? error.message : "",
                        tone: "err",
                      });
                    }
                  }}
                >
                  Report
                </Button>
              ) : null}
            </div>
          </div>

          <div className="mt-10">
            <h2 className="font-display text-2xl">Reviews</h2>
            {reviews ? (
              <p className="mt-1 text-sm text-ink/55">
                {reviews.reviewCount
                  ? `${reviews.averageRating.toFixed(1)} average · ${reviews.reviewCount} reviews`
                  : "No reviews yet"}
              </p>
            ) : null}
            <div className="mt-4 grid gap-3">
              {reviews?.data.map((review) => (
                <Card key={review._id} className="p-4">
                  <p className="font-medium">
                    {review.rating}/5{review.title ? ` · ${review.title}` : ""}
                  </p>
                  {review.body ? <p className="mt-1 text-sm text-ink/65">{review.body}</p> : null}
                  <p className="mt-2 text-xs text-ink/40">
                    {review.userId?.name || review.userId?.email || "Attendee"} · {formatDateTime(review.createdAt)}
                  </p>
                </Card>
              ))}
            </div>
            {user ? (
              <Card className="mt-4 p-5">
                <h3 className="font-medium">Leave a review</h3>
                <p className="mt-1 text-xs text-ink/50">Available after the event ends for confirmed attendees.</p>
                <Formik
                  initialValues={{ rating: 5, title: "", body: "" }}
                  validationSchema={eventReviewSchema}
                  onSubmit={async (values, helpers) => {
                    try {
                      await createEventReview({
                        eventId: event._id,
                        rating: values.rating,
                        title: values.title.trim() || undefined,
                        body: values.body.trim() || undefined,
                      });
                      const next = await listEventReviews(event._id);
                      setReviews(next);
                      helpers.resetForm();
                      push({ title: "Review saved" });
                    } catch (error) {
                      helpers.setStatus(error instanceof Error ? error.message : "Could not save review");
                    } finally {
                      helpers.setSubmitting(false);
                    }
                  }}
                >
                  {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status, setFieldValue }) => (
                    <Form className="mt-3 grid gap-3" noValidate>
                      <Field label="Rating" error={touched.rating ? errors.rating : undefined}>
                        <Select
                          value={String(values.rating)}
                          onChange={(e) => setFieldValue("rating", Number(e.target.value))}
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Title" error={touched.title ? errors.title : undefined}>
                        <Input name="title" value={values.title} onChange={handleChange} onBlur={handleBlur} />
                      </Field>
                      <Field label="Review" error={touched.body ? errors.body : undefined}>
                        <Textarea name="body" value={values.body} onChange={handleChange} onBlur={handleBlur} />
                      </Field>
                      {status ? <p className="text-sm text-red-600">{status}</p> : null}
                      <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? "Saving…" : "Submit review"}
                      </Button>
                    </Form>
                  )}
                </Formik>
              </Card>
            ) : null}
          </div>
        </div>
        <Card className="h-fit p-5 sm:p-6">
          <h2 className="font-display text-2xl">Tickets</h2>
          <div className="mt-4 grid gap-4">
            {tickets.map((ticket) => (
              <div key={ticket._id} className="rounded-2xl border border-ink/8 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{ticket.name}</p>
                    <p className="text-sm text-ink/55">{ticket.description}</p>
                    <p className="mt-1 text-sm">{formatCurrency(ticket.price)}</p>
                    <p className="text-xs text-ink/45">{ticket.availableQuantity} left</p>
                  </div>
                  <Select
                    className="w-24 shrink-0"
                    value={String(qty[ticket._id] ?? 0)}
                    onChange={(e) =>
                      setQty((prev) => ({ ...prev, [ticket._id]: Number(e.target.value) }))
                    }
                  >
                    {Array.from({ length: Math.min(8, ticket.availableQuantity) + 1 }).map(
                      (_, n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ),
                    )}
                  </Select>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between">
            <span className="text-sm text-ink/60">Total</span>
            <span className="font-display text-2xl">{formatCurrency(total)}</span>
          </div>
          <Button
            className="mt-4 w-full"
            variant="accent"
            disabled={selected.length === 0}
            onClick={() => {
              if (!user) {
                router.push("/login");
                return;
              }
              try {
                assertTicketAvailability(selected);
                setItems(selected);
                router.push("/checkout");
              } catch (error) {
                push({
                  title: "Cannot hold those tickets",
                  description: error instanceof Error ? error.message : "",
                  tone: "err",
                });
              }
            }}
          >
            Continue to checkout
          </Button>
        </Card>
      </div>
    </CustomerShell>
  );
}
