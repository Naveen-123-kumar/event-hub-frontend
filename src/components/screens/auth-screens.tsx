"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Formik, Form } from "formik";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, PasswordInput } from "@/components/ui/input";
import {
  forgotPasswordRequest,
  generateOtpRequest,
  loginWithOtpRequest,
  oauthUrl,
  registerRequest,
  requestLoginOtp,
  resetPasswordRequest,
  verifyEmailByTokenRequest,
  verifyEmailRequest,
} from "@/lib/api/services";
import {
  emailOtpOnlySchema,
  forgotPasswordSchema,
  loginOtpSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from "@/lib/validation/schemas";
import { isAdminRole } from "@/lib/roles";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";
import { OtpResendTimer } from "@/components/ui/otp-resend-timer";

function notifyEmailOtp(
  push: (toast: { title: string; description?: string; tone?: "err" }) => void,
  payload?: { email?: string },
) {
  push({
    title: "OTP sent to email",
    description: `Enter the 6-digit code sent to ${payload?.email ?? "your email"}. Resend unlocks after 50s.`,
  });
}

function AuthFrame({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6 lg:max-w-6xl lg:px-8 lg:py-20">
      <p className="text-xs uppercase tracking-[0.24em] text-rust">EventHub</p>
      <h1 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">{title}</h1>
      <p className="mt-3 max-w-md text-ink/65">{body}</p>
      <Card className="mt-8 p-6 sm:p-8 lg:max-w-md">{children}</Card>
    </div>
  );
}

function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-sm text-red-600" role="alert">
      {message}
    </p>
  );
}

export function LoginScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const beginPasswordLogin = useAuthStore((s) => s.beginPasswordLogin);
  const setSession = useAuthStore((s) => s.setSession);
  const pendingEmailOtp = useAuthStore((s) => s.pendingEmailOtp);
  const clearPendingEmailOtp = useAuthStore((s) => s.clearPendingEmailOtp);
  const push = useToastStore((s) => s.push);
  const [otpMode, setOtpMode] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [otpEmail, setOtpEmail] = useState("");
  const [passwordChallenge, setPasswordChallenge] = useState(false);
  const [otpTimerKey, setOtpTimerKey] = useState(0);

  useEffect(() => {
    const error = params.get("error");
    if (error) {
      push({ title: "Social login failed", description: error, tone: "err" });
    }
    if (params.get("verified") === "1") {
      push({ title: "Email verified", description: "You can sign in now." });
    }
  }, [params, push]);

  const finishSession = (user: { email: string; role: import("@/lib/types").UserRole }) => {
    push({ title: "Welcome back", description: user.email });
    router.replace(isAdminRole(user.role) ? "/admin" : "/events");
  };

  if (passwordChallenge && pendingEmailOtp) {
    return (
      <AuthFrame
        title="Verify your email OTP."
        body={`We sent a 6-digit code to ${pendingEmailOtp.email}. OTP is email-only — check your inbox.`}
      >
        <Formik
          key={`password-otp-${pendingEmailOtp.email}`}
          initialValues={{ otp: "" }}
          validationSchema={emailOtpOnlySchema}
          onSubmit={async (values, helpers) => {
            try {
              const tokens = await loginWithOtpRequest(pendingEmailOtp.email, values.otp);
              const user = setSession(tokens.accessToken, tokens.refreshToken, pendingEmailOtp.email);
              if (!user) throw new Error("Could not read session");
              helpers.resetForm();
              setPasswordChallenge(false);
              finishSession(user);
            } catch (error) {
              helpers.setStatus(error instanceof Error ? error.message : "Invalid OTP");
            } finally {
              helpers.setSubmitting(false);
            }
          }}
        >
          {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status, setStatus }) => (
            <Form className="grid gap-4" noValidate>
              <Field label="Email OTP" error={touched.otp ? errors.otp : undefined}>
                <Input
                  name="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={values.otp ?? ""}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={Boolean(touched.otp && errors.otp)}
                  placeholder="6-digit code"
                />
              </Field>
              <FormError message={status} />
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Verifying…" : "Verify OTP"}
              </Button>
              <OtpResendTimer
                resetKey={otpTimerKey}
                label="Resend OTP to email"
                onResend={async () => {
                  try {
                    const payload = await requestLoginOtp(pendingEmailOtp.email);
                    notifyEmailOtp(push, {
                      email: pendingEmailOtp.email,
                    });
                    setOtpTimerKey((k) => k + 1);
                    setStatus("");
                  } catch (error) {
                    setStatus(error instanceof Error ? error.message : "Could not resend OTP");
                  }
                }}
              />
              <button
                type="button"
                className="text-left text-sm underline"
                onClick={() => {
                  clearPendingEmailOtp();
                  setPasswordChallenge(false);
                }}
              >
                Back to password
              </button>
            </Form>
          )}
        </Formik>
      </AuthFrame>
    );
  }

  if (otpMode) {
    return (
      <AuthFrame
        title="Sign in with a code."
        body="We email a 6-digit OTP (email only). Resend unlocks after 50 seconds."
      >
        <Formik
          initialValues={{ email: otpEmail, otp: "" }}
          validationSchema={codeSent ? loginOtpSchema : forgotPasswordSchema}
          onSubmit={async (values, helpers) => {
            try {
              const tokens = await loginWithOtpRequest(values.email, values.otp);
              const user = setSession(tokens.accessToken, tokens.refreshToken, values.email);
              if (!user) throw new Error("Could not read session");
              helpers.resetForm();
              finishSession(user);
            } catch (error) {
              helpers.setStatus(error instanceof Error ? error.message : "Invalid OTP");
            } finally {
              helpers.setSubmitting(false);
            }
          }}
        >
          {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status, setFieldError, setStatus }) => (
            <Form className="grid gap-4" noValidate>
              <Field label="Email" error={touched.email ? errors.email : undefined}>
                <Input
                  name="email"
                  type="email"
                  value={values.email ?? ""}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={Boolean(touched.email && errors.email)}
                />
              </Field>
              {codeSent ? (
                <Field label="Email OTP" error={touched.otp ? errors.otp : undefined}>
                  <Input
                    name="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={values.otp ?? ""}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(touched.otp && errors.otp)}
                    placeholder="6-digit code"
                  />
                </Field>
              ) : null}
              <FormError message={status} />
              {!codeSent ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={async () => {
                    try {
                      await forgotPasswordSchema.validate({ email: values.email });
                      const payload = await requestLoginOtp(values.email);
                      setOtpEmail(values.email);
                      setCodeSent(true);
                      setOtpTimerKey((k) => k + 1);
                      setStatus("");
                      notifyEmailOtp(push, { email: values.email });
                    } catch (error) {
                      const message = error instanceof Error ? error.message : "Could not send OTP";
                      if (message.toLowerCase().includes("email")) setFieldError("email", message);
                      else setStatus(message);
                    }
                  }}
                >
                  Email me a code
                </Button>
              ) : (
                <>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? "Signing in…" : "Sign in with OTP"}
                  </Button>
                  <OtpResendTimer
                    resetKey={otpTimerKey}
                    label="Resend OTP to email"
                    onResend={async () => {
                      try {
                        const payload = await requestLoginOtp(values.email);
                        notifyEmailOtp(push, { email: values.email });
                        setOtpTimerKey((k) => k + 1);
                        setStatus("");
                      } catch (error) {
                        setStatus(error instanceof Error ? error.message : "Could not resend OTP");
                      }
                    }}
                  />
                </>
              )}
              <button
                type="button"
                className="text-left text-sm underline"
                onClick={() => {
                  setOtpMode(false);
                  setCodeSent(false);
                }}
              >
                Use password instead
              </button>
            </Form>
          )}
        </Formik>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title="Come in quietly."
      body="After your password, we email a 6-digit OTP to your registered email. Enter it to finish signing in."
    >
      <Formik
        initialValues={{ email: "", password: "" }}
        validationSchema={loginSchema}
        onSubmit={async (values, helpers) => {
          try {
            const result = await beginPasswordLogin(values.email, values.password);
            if (result.kind === "email_otp") {
              setPasswordChallenge(true);
              setOtpTimerKey((k) => k + 1);
              notifyEmailOtp(push, {
                email: result.challenge.email,
              });
              return;
            }
            helpers.resetForm();
            if (result.kind === "session_already_active") {
              push({
                title: "Your session is already active.",
                description: "Redirecting you to the dashboard.",
              });
              finishSession(result.user);
              return;
            }
            finishSession(result.user);
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Try again");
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
                value={values.email ?? ""}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.email && errors.email)}
              />
            </Field>
            <Field label="Password" error={touched.password ? errors.password : undefined}>
              <PasswordInput
                name="password"
                value={values.password ?? ""}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.password && errors.password)}
                autoComplete="current-password"
              />
            </Field>
            <FormError message={status} />
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Signing in…" : "Sign in"}
            </Button>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  window.location.assign(oauthUrl("google"));
                }}
              >
                Google
              </Button>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  window.location.assign(oauthUrl("linkedin"));
                }}
              >
                LinkedIn
              </Button>
            </div>
            <p className="text-sm text-ink/60">
              <button type="button" className="underline" onClick={() => setOtpMode(true)}>
                Sign in with a code
              </button>
              {" · "}
              <Link href="/forgot-password" className="underline">
                Forgot password
              </Link>
              {" · "}
              <Link href="/register" className="underline">
                Create account
              </Link>
            </p>
          </Form>
        )}
      </Formik>
    </AuthFrame>
  );
}

export function RegisterScreen() {
  const router = useRouter();
  const push = useToastStore((s) => s.push);

  return (
    <AuthFrame
      title="Join the room."
      body="We email a verification link. Open that mail and click Verify email to activate the account."
    >
      <Formik
        initialValues={{ email: "", password: "", confirmPassword: "" }}
        validationSchema={registerSchema}
        onSubmit={async (values, helpers) => {
          try {
            const email = values.email;
            await registerRequest(email, values.password);
            helpers.resetForm();
            push({
              title: "Check your inbox",
              description: "Click the verification link in the email we sent.",
            });
            router.push(`/verify-email?email=${encodeURIComponent(email)}`);
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Try another email");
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
            <Field
              label="Password"
              hint="At least 8 characters"
              error={touched.password ? errors.password : undefined}
            >
              <PasswordInput
                name="password"
                value={values.password}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.password && errors.password)}
                autoComplete="new-password"
              />
            </Field>
            <Field
              label="Confirm password"
              error={touched.confirmPassword ? errors.confirmPassword : undefined}
            >
              <PasswordInput
                name="confirmPassword"
                value={values.confirmPassword}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.confirmPassword && errors.confirmPassword)}
                autoComplete="new-password"
              />
            </Field>
            <FormError message={status} />
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating…" : "Create account"}
            </Button>
            <Link href="/login" className="text-sm underline">
              Already have an account
            </Link>
          </Form>
        )}
      </Formik>
    </AuthFrame>
  );
}

export function VerifyEmailScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const push = useToastStore((s) => s.push);
  const [sendingCode, setSendingCode] = useState(false);
  const email = params.get("email") ?? "";
  const token = params.get("token") ?? "";
  const linkError = params.get("error");

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    verifyEmailByTokenRequest(token)
      .then(() => {
        if (cancelled) return;
        push({ title: "Email verified", description: "You can sign in now." });
        router.replace("/login?verified=1");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        push({
          title: "Verification failed",
          description: error instanceof Error ? error.message : "Invalid or expired link",
          tone: "err",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [push, router, token]);

  if (token) {
    return (
      <AuthFrame title="Verifying…" body="Hang on while we confirm the link you clicked.">
        <p className="text-sm text-ink/60">This only takes a moment.</p>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title="Confirm your inbox."
      body="Open the email we sent and click Verify email. You can also enter a 6-digit OTP if you requested one."
    >
      {linkError ? (
        <p className="mb-4 text-sm text-red-600">
          {linkError === "missing" ? "That link is missing a token." : "That verification link is invalid or expired."}
        </p>
      ) : null}
      <Formik
        initialValues={{ otp: "" }}
        validationSchema={verifyOtpSchema}
        onSubmit={async (values, helpers) => {
          try {
            await verifyEmailRequest(email, values.otp);
            helpers.resetForm();
            push({ title: "Email verified" });
            router.push("/login?verified=1");
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Invalid OTP");
          } finally {
            helpers.setSubmitting(false);
          }
        }}
      >
        {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status }) => (
          <Form className="grid gap-4" noValidate>
            <Field label="Email">
              <Input value={email} readOnly />
            </Field>
            <Field label="OTP" error={touched.otp ? errors.otp : undefined}>
              <Input
                name="otp"
                inputMode="numeric"
                maxLength={6}
                value={values.otp}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.otp && errors.otp)}
              />
            </Field>
            <FormError message={status} />
            <Button
              type="button"
              variant="outline"
              disabled={sendingCode || !email}
              onClick={async () => {
                setSendingCode(true);
                try {
                  await generateOtpRequest(email);
                  push({ title: "Code sent", description: "Enter the 6-digit code from your email." });
                } catch (error) {
                  push({
                    title: "Could not send a code",
                    description: error instanceof Error ? error.message : "Try again",
                    tone: "err",
                  });
                } finally {
                  setSendingCode(false);
                }
              }}
            >
              {sendingCode ? "Sending…" : "Email me a code"}
            </Button>
            <Button type="submit" disabled={isSubmitting || !email}>
              {isSubmitting ? "Verifying…" : "Verify OTP"}
            </Button>
          </Form>
        )}
      </Formik>
    </AuthFrame>
  );
}

export function ForgotPasswordScreen() {
  const push = useToastStore((s) => s.push);

  return (
    <AuthFrame title="Reset the lock." body="We email a one-time link. It expires in 15 minutes.">
      <Formik
        initialValues={{ email: "" }}
        validationSchema={forgotPasswordSchema}
        onSubmit={async (values, helpers) => {
          try {
            await forgotPasswordRequest(values.email);
            helpers.resetForm();
            push({ title: "If that account exists, a reset email is on the way" });
            helpers.setStatus(undefined);
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Could not send reset email");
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
            <FormError message={status} />
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Sending…" : "Send reset link"}
            </Button>
          </Form>
        )}
      </Formik>
    </AuthFrame>
  );
}

export function ResetPasswordScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const push = useToastStore((s) => s.push);

  return (
    <AuthFrame title="Choose a new one." body="Minimum 8 characters, hashed with bcrypt on the API.">
      {!token ? (
        <p className="text-sm text-red-600">This reset link is missing a token. Request a new one from Forgot password.</p>
      ) : null}
      <Formik
        initialValues={{ password: "", confirmPassword: "" }}
        validationSchema={resetPasswordSchema}
        onSubmit={async (values, helpers) => {
          if (!token) {
            helpers.setStatus("Reset token is required");
            helpers.setSubmitting(false);
            return;
          }
          try {
            await resetPasswordRequest(token, values.password);
            helpers.resetForm();
            push({ title: "Password updated" });
            router.push("/login");
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Could not reset password");
          } finally {
            helpers.setSubmitting(false);
          }
        }}
      >
        {({ values, errors, touched, handleChange, handleBlur, isSubmitting, status }) => (
          <Form className="grid gap-4" noValidate>
            <Field label="New password" error={touched.password ? errors.password : undefined}>
              <PasswordInput
                name="password"
                value={values.password}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.password && errors.password)}
                autoComplete="new-password"
              />
            </Field>
            <Field
              label="Confirm password"
              error={touched.confirmPassword ? errors.confirmPassword : undefined}
            >
              <PasswordInput
                name="confirmPassword"
                value={values.confirmPassword}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(touched.confirmPassword && errors.confirmPassword)}
                autoComplete="new-password"
              />
            </Field>
            <FormError message={status} />
            <Button type="submit" disabled={isSubmitting || !token}>
              {isSubmitting ? "Updating…" : "Update password"}
            </Button>
          </Form>
        )}
      </Formik>
    </AuthFrame>
  );
}

export function OAuthSuccessScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const push = useToastStore((s) => s.push);

  useEffect(() => {
    const token = params.get("token");
    const refresh = params.get("refresh") ?? token;
    if (!token || !refresh) {
      push({ title: "Social login failed", description: "No session token returned", tone: "err" });
      router.replace("/login");
      return;
    }
    setSession(token, refresh);
    router.replace("/events");
  }, [params, push, router, setSession]);

  return <p className="px-6 py-20 text-center">Finishing sign-in…</p>;
}
