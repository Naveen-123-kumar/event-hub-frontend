"use client";

import { Form, Formik } from "formik";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CustomerShell } from "@/components/layout/customer-shell";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Field, Input, PasswordInput } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import {
  changePasswordRequest,
  deleteMyAccountRequest,
  dismissNotification,
  getCustomerPreferences,
  listFaqs,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
  updateProfileRequest,
} from "@/lib/api/services";
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
} from "@/lib/validation/schemas";
import { useToastStore } from "@/stores/toast-store";
import { DismissButton } from "@/components/ui/dismiss-button";
import { formatDateTime } from "@/lib/format";
import { roleLabel } from "@/lib/roles";
import type { CmsFaq, NotificationRecord } from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

export function NotificationsScreen() {
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim());

  useEffect(() => {
    let active = true;
    listNotifications({ page, limit: 20, q: debouncedSearch })
      .then((result) => {
        if (!active) return;
        setItems(result.data);
        setPages(result.pagination.pages);
        setError("");
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load notifications");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, page]);

  return (
    <CustomerShell>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-4xl">Notifications</h1>
          <Button
            size="sm"
            variant="outline"
            disabled={markingAll || loading}
            onClick={async () => {
              setMarkingAll(true);
              try {
                await markAllNotificationsRead();
                setItems((prev) => prev.map((item) => ({ ...item, read: true })));
                setError("");
              } catch (actionError) {
                setError(actionError instanceof Error ? actionError.message : "Could not mark notifications as read");
              } finally {
                setMarkingAll(false);
              }
            }}
          >
            {markingAll ? "Updating..." : "Mark all read"}
          </Button>
        </div>
        <p className="mt-2 text-sm text-ink/55">Booking, payment, and event alerts.</p>
        <SearchInput
          className="mt-4"
          placeholder="Search notifications"
          value={search}
          loading={loading || search.trim() !== debouncedSearch}
          onChange={(value) => {
            setPage(1);
            setLoading(true);
            setSearch(value);
          }}
        />
        {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
        <div className="mt-6 grid gap-3">
          {!loading && !error && items.length === 0 ? (
            <p className="text-sm text-ink/55">{debouncedSearch ? "No notifications match your search." : "No notifications."}</p>
          ) : null}
          {items.map((item) => (
            <Card key={item.id} className="p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{item.title}</p>
                  <p className="mt-1 text-sm text-ink/65">{item.body}</p>
                  <p className="mt-2 text-xs text-ink/40">{formatDateTime(item.createdAt)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {!item.read ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await markNotificationRead(item.id);
                          setItems((prev) =>
                            prev.map((row) => (row.id === item.id ? { ...row, read: true } : row)),
                          );
                          setError("");
                        } catch (actionError) {
                          setError(actionError instanceof Error ? actionError.message : "Could not update notification");
                        }
                      }}
                    >
                      Mark read
                    </Button>
                  ) : (
                    <Badge>Read</Badge>
                  )}
                  <DismissButton
                    onClick={async () => {
                      try {
                        await dismissNotification(item.id);
                        setItems((prev) => prev.filter((row) => row.id !== item.id));
                        setError("");
                      } catch (actionError) {
                        setError(actionError instanceof Error ? actionError.message : "Could not dismiss notification");
                      }
                    }}
                  />
                </div>
              </div>
            </Card>
          ))}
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

export function ProfileScreen() {
  const router = useRouter();
  const { user, logout, patchUser, hydrate } = useAuthStore();
  const push = useToastStore((s) => s.push);
  const [prefs, setPrefs] = useState({
    booking: true,
    payment: true,
    event: true,
    marketing: false,
  });
  const [prefsLoading, setPrefsLoading] = useState(false);

  useEffect(() => {
    getCustomerPreferences()
      .then((data) => {
        if (data.notificationPreferences) {
          setPrefs({
            booking: data.notificationPreferences.booking ?? true,
            payment: data.notificationPreferences.payment ?? true,
            event: data.notificationPreferences.event ?? true,
            marketing: data.notificationPreferences.marketing ?? false,
          });
        }
      })
      .catch(() => undefined);
  }, []);

  return (
    <CustomerShell>
      <div className="max-w-xl">
        <h1 className="font-display text-4xl">Profile</h1>
        <p className="mt-2 text-sm text-ink/55">Update your details, password, and notification preferences.</p>

        <Card className="mt-6 grid gap-3 p-6">
          <Row label="Email" value={user?.email} />
          <Row label="Role" value={user?.role ? roleLabel(user.role) : ""} />
          <Formik
            enableReinitialize
            initialValues={{ name: user?.name ?? "", phone: user?.phone ?? "" }}
            validationSchema={updateProfileSchema}
            onSubmit={async (values, helpers) => {
              try {
                const profile = await updateProfileRequest({
                  name: values.name.trim(),
                  phone: values.phone.trim() || null,
                });
                patchUser({
                  name: profile.name,
                  phone: profile.phone ?? undefined,
                });
                await hydrate();
                push({ title: "Profile updated" });
              } catch (error) {
                helpers.setStatus(error instanceof Error ? error.message : "Could not update profile");
              } finally {
                helpers.setSubmitting(false);
              }
            }}
          >
            {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status }) => (
              <Form className="mt-2 grid gap-4" noValidate>
                <Field label="Name" error={touched.name ? errors.name : undefined}>
                  <Input
                    name="name"
                    value={values.name}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.name && errors.name)}
                  />
                </Field>
                <Field label="Phone" error={touched.phone ? errors.phone : undefined}>
                  <Input
                    name="phone"
                    value={values.phone}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.phone && errors.phone)}
                  />
                </Field>
                {status ? <p className="text-sm text-red-600">{status}</p> : null}
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Saving…" : "Save profile"}
                </Button>
              </Form>
            )}
          </Formik>
          <Button variant="outline" onClick={logout}>
            Sign out
          </Button>
        </Card>

        <Card className="mt-6 grid gap-3 p-6">
          <h2 className="font-display text-2xl">Change password</h2>
          <Formik
            initialValues={{ currentPassword: "", newPassword: "", confirmPassword: "" }}
            validationSchema={changePasswordSchema}
            onSubmit={async (values, helpers) => {
              try {
                await changePasswordRequest({
                  currentPassword: values.currentPassword,
                  newPassword: values.newPassword,
                });
                helpers.resetForm();
                push({ title: "Password updated" });
              } catch (error) {
                helpers.setStatus(error instanceof Error ? error.message : "Could not change password");
              } finally {
                helpers.setSubmitting(false);
              }
            }}
          >
            {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status }) => (
              <Form className="grid gap-4" noValidate>
                <Field label="Current password" error={touched.currentPassword ? errors.currentPassword : undefined}>
                  <PasswordInput
                    name="currentPassword"
                    value={values.currentPassword}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.currentPassword && errors.currentPassword)}
                  />
                </Field>
                <Field label="New password" error={touched.newPassword ? errors.newPassword : undefined}>
                  <PasswordInput
                    name="newPassword"
                    value={values.newPassword}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.newPassword && errors.newPassword)}
                  />
                </Field>
                <Field label="Confirm new password" error={touched.confirmPassword ? errors.confirmPassword : undefined}>
                  <PasswordInput
                    name="confirmPassword"
                    value={values.confirmPassword}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.confirmPassword && errors.confirmPassword)}
                  />
                </Field>
                {status ? <p className="text-sm text-red-600">{status}</p> : null}
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Updating…" : "Update password"}
                </Button>
              </Form>
            )}
          </Formik>
        </Card>

        <Card className="mt-6 grid gap-3 p-6">
          <h2 className="font-display text-2xl">Notification preferences</h2>
          <p className="text-sm text-ink/60">Choose which alerts land in your inbox.</p>
          {(
            [
              ["booking", "Booking updates"],
              ["payment", "Payment updates"],
              ["event", "Event updates"],
              ["marketing", "Marketing"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-3 text-sm">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={(event) => setPrefs((prev) => ({ ...prev, [key]: event.target.checked }))}
              />
            </label>
          ))}
          <Button
            variant="outline"
            disabled={prefsLoading}
            onClick={async () => {
              setPrefsLoading(true);
              try {
                await updateNotificationPreferences(prefs);
                push({ title: "Preferences saved" });
              } catch (error) {
                push({
                  title: "Could not save preferences",
                  description: error instanceof Error ? error.message : "",
                  tone: "err",
                });
              } finally {
                setPrefsLoading(false);
              }
            }}
          >
            {prefsLoading ? "Saving…" : "Save preferences"}
          </Button>
        </Card>

        <Card className="mt-6 grid gap-3 p-6">
          <h2 className="font-display text-2xl">Delete account</h2>
          <p className="text-sm text-ink/60">
            This removes your user record and sessions. Type your email and DELETE to confirm.
          </p>
          <Formik
            initialValues={{ email: "", confirm: "" }}
            validationSchema={deleteAccountSchema}
            onSubmit={async (values, helpers) => {
              if (values.email !== user?.email) {
                helpers.setFieldError("email", "Email must match your account");
                helpers.setSubmitting(false);
                return;
              }
              try {
                await deleteMyAccountRequest();
                helpers.resetForm();
                logout();
                push({ title: "Account deleted" });
                router.replace("/register");
              } catch (error) {
                helpers.setStatus(error instanceof Error ? error.message : "Could not delete account");
              } finally {
                helpers.setSubmitting(false);
              }
            }}
          >
            {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status }) => (
              <Form className="grid gap-4" noValidate>
                <Field label="Email" error={touched.email ? errors.email : undefined}>
                  <Input
                    name="email"
                    type="email"
                    value={values.email}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.email && errors.email)}
                  />
                </Field>
                <Field label='Type DELETE' error={touched.confirm ? errors.confirm : undefined}>
                  <Input
                    name="confirm"
                    value={values.confirm}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.confirm && errors.confirm)}
                  />
                </Field>
                {status ? <p className="text-sm text-red-600">{status}</p> : null}
                <Button type="submit" variant="danger" disabled={isSubmitting}>
                  {isSubmitting ? "Deleting…" : "Delete my account"}
                </Button>
              </Form>
            )}
          </Formik>
        </Card>
      </div>
    </CustomerShell>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-[0.16em] text-ink/45">{label}</p>
      <p className="break-all text-sm">{value}</p>
    </div>
  );
}

export function FaqScreen() {
  const [faqs, setFaqs] = useState<CmsFaq[]>([]);
  useEffect(() => {
    listFaqs().then(setFaqs);
  }, []);
  return (
    <CustomerShell allowGuest>
      <h1 className="font-display text-4xl">FAQ</h1>
      <p className="mt-2 text-sm text-ink/55">Sourced from Strapi when the CMS is up.</p>
      <div className="mt-6 grid gap-3">
        {faqs.map((faq) => (
          <Card key={faq.id} className="p-5">
            <p className="font-medium">{faq.question}</p>
            <p className="mt-2 text-sm text-ink/65">{faq.answer}</p>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-sm text-ink/55">
        Need more help?{" "}
        <Link href="/customer/support" className="underline">
          Open a support ticket
        </Link>
        .
      </p>
    </CustomerShell>
  );
}

export function AboutScreen() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="font-display text-5xl">About EventHub</h1>
      <p className="mt-4 text-ink/70">
        Multi-tenant ticketing: Next.js for the rooms, Express for holds, Mongo for events, MySQL for money, Redis for
        the hot path, Strapi for the copy.
      </p>
    </div>
  );
}

export function TermsScreen() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="font-display text-5xl">Terms</h1>
      <p className="mt-4 text-ink/70">
        Bookings are inventory holds. Confirmed tickets require a successful payment webhook. Refunds are organization
        policy.
      </p>
    </div>
  );
}
