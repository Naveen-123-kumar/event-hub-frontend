 "use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Form, Formik } from "formik";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, PasswordInput } from "@/components/ui/input";
import { dashboardPathForRole } from "@/lib/roles";
import {
  forgotPasswordRequest,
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
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from "@/lib/validation/schemas";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";
import { apiClient } from "@/lib/http/axios-client";

async function authenticatedSessionUser() {
  await useAuthStore.getState().hydrate();
  const user = useAuthStore.getState().user;
  if (!user) throw new Error("Could not verify the authenticated session");
  return user;
}

function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-sm text-red-600" role="alert">
      {message}
    </p>
  );
}

function AuthFrame({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: import("react").ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <p className="text-xs uppercase tracking-[0.24em] text-rust">EventHub</p>
      <h1 className="mt-3 font-display text-4xl">{title}</h1>
      <p className="mt-3 text-ink/65">{body}</p>
      <Card className="mt-8 p-6 sm:p-8">{children}</Card>
    </div>
  );
}

function LoginEmailOtpScreen({
  challenge,
  onBack,
}: {
  challenge: import("@/lib/types").EmailOtpChallenge;
  onBack: () => void;
}) {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const push = useToastStore((s) => s.push);
  const [resendSeconds, setResendSeconds] = useState(challenge.resendAfterSeconds ?? 50);
  const [isResendingOtp, setIsResendingOtp] = useState(false);

  useEffect(() => {
    if (resendSeconds <= 0) return;

    const timer = window.setTimeout(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  const finishSession = async () => {
    const user = await authenticatedSessionUser();
    push({ title: "Welcome back", description: user.email });
    router.replace(dashboardPathForRole(user.role));
  };

  const resendEmailOtp = async () => {
    if (isResendingOtp || resendSeconds > 0) return;

    setIsResendingOtp(true);
    try {
      const result = await requestLoginOtp(challenge.email, challenge.password);
      setResendSeconds(result.resendAfterSeconds ?? 50);
      push({
        title: "OTP request received",
        description: "Check your email for the code.",
      });
    } catch (error) {
      push({
        title: "Could not resend OTP",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setIsResendingOtp(false);
    }
  };

  return (
    <AuthFrame
      title="Verify your email OTP."
      body={`Enter the 6-digit code sent to ${challenge.email}.`}
    >
      <Formik
        key={`login-otp-${challenge.email}`}
        initialValues={{ otp: "" }}
        validationSchema={emailOtpOnlySchema}
        onSubmit={async (values, helpers) => {
          try {
            const tokens = await loginWithOtpRequest(
              challenge.email,
              challenge.password,
              values.otp,
            );
            const user = setSession(tokens.accessToken, tokens.refreshToken, challenge.email);
            if (!user) throw new Error("Could not read session");
            await finishSession();
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Invalid OTP");
          } finally {
            helpers.setSubmitting(false);
          }
        }}
      >
        {({ values, handleChange, handleBlur, isSubmitting, status, touched, errors }) => (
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
                placeholder="6-digit code"
              />
            </Field>
            <FormError message={status} />
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Verifying…" : "Verify OTP"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={resendSeconds > 0 || isResendingOtp}
              onClick={resendEmailOtp}
            >
              {isResendingOtp
                ? "Requesting…"
                : resendSeconds > 0
                  ? `Resend OTP in ${resendSeconds}s`
                  : "Resend OTP"}
            </Button>
            <button type="button" className="text-left text-sm underline" onClick={onBack}>
              Back to password
            </button>
          </Form>
        )}
      </Formik>
    </AuthFrame>
  );
}

export function LoginScreen() {
  const router = useRouter();
  const beginPasswordLogin = useAuthStore((s) => s.beginPasswordLogin);
  const pendingEmailOtp = useAuthStore((s) => s.pendingEmailOtp);
  const clearPendingEmailOtp = useAuthStore((s) => s.clearPendingEmailOtp);
  const push = useToastStore((s) => s.push);

  const finishSession = async () => {
    const user = await authenticatedSessionUser();
    push({ title: "Welcome back", description: user.email });
    router.replace(dashboardPathForRole(user.role));
  };

  if (pendingEmailOtp) {
    return <LoginEmailOtpScreen challenge={pendingEmailOtp} onBack={clearPendingEmailOtp} />;
  }

  return (
    <AuthFrame
      title="Come in quietly."
      body="Enter your password. We email a 6-digit OTP to your registered email."
    >
      <Formik
        initialValues={{ email: "", password: "" }}
        validationSchema={loginSchema}
        onSubmit={async (values, helpers) => {
          try {
            const result = await beginPasswordLogin(values.email, values.password);
            if (result.kind === "email_otp") {
              push({ title: "OTP sent to email", description: values.email });
              return;
            }
            await finishSession();
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Try again");
          } finally {
            helpers.setSubmitting(false);
          }
        }}
      >
        {({ values, handleChange, handleBlur, isSubmitting, status, touched, errors }) => (
          <Form className="grid gap-4" noValidate>
            <Field label="Email" error={touched.email ? errors.email : undefined}>
              <Input
                name="email"
                type="email"
                value={values.email ?? ""}
                onChange={handleChange}
                onBlur={handleBlur}
              />
            </Field>
            <Field label="Password" error={touched.password ? errors.password : undefined}>
              <PasswordInput
                name="password"
                value={values.password ?? ""}
                onChange={handleChange}
                onBlur={handleBlur}
                autoComplete="current-password"
              />
            </Field>
            <FormError message={status} />
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Signing in…" : "Sign in"}
            </Button>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={() => window.location.assign(oauthUrl("google"))}>
                Google
              </Button>
              <Button variant="outline" onClick={() => window.location.assign(oauthUrl("linkedin"))}>
                LinkedIn
              </Button>
            </div>
            <p className="text-sm text-ink/60">
              <Link href="/forgot-password" className="underline">Forgot password</Link>
              {" · "}
              <Link href="/register" className="underline">Create account</Link>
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
    <AuthFrame title="Join the room." body="We email a verification link.">
      <Formik
        initialValues={{ email: "", password: "", confirmPassword: "" }}
        validationSchema={registerSchema}
        onSubmit={async (values, helpers) => {
          try {
            await registerRequest(values.email, values.password);
            push({ title: "Check your inbox", description: "Click the verification link." });
            router.push(`/verify-email?email=${encodeURIComponent(values.email)}`);
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Try another email");
          } finally {
            helpers.setSubmitting(false);
          }
        }}
      >
        {({ values, handleChange, handleBlur, isSubmitting, status, touched, errors }) => (
          <Form className="grid gap-4" noValidate>
            <Field label="Email" error={touched.email ? errors.email : undefined}>
              <Input name="email" type="email" value={values.email ?? ""} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Password" error={touched.password ? errors.password : undefined}>
              <PasswordInput name="password" value={values.password ?? ""} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Confirm password" error={touched.confirmPassword ? errors.confirmPassword : undefined}>
              <PasswordInput name="confirmPassword" value={values.confirmPassword ?? ""} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <FormError message={status} />
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Creating…" : "Create account"}</Button>
          </Form>
        )}
      </Formik>
    </AuthFrame>
  );
}

export function ForgotPasswordScreen() {
  const push = useToastStore((s) => s.push);
  return (
    <AuthFrame title="Reset your password." body="We email a secure reset link.">
      <Formik
        initialValues={{ email: "" }}
        validationSchema={forgotPasswordSchema}
        onSubmit={async (values, helpers) => {
          try {
            await forgotPasswordRequest(values.email);
            push({ title: "Check your inbox", description: "Reset link sent if the account exists." });
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Could not send reset email");
          } finally {
            helpers.setSubmitting(false);
          }
        }}
      >
        {({ values, handleChange, handleBlur, isSubmitting, status, touched, errors }) => (
          <Form className="grid gap-4" noValidate>
            <Field label="Email" error={touched.email ? errors.email : undefined}>
              <Input name="email" type="email" value={values.email ?? ""} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <FormError message={status} />
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Sending…" : "Send reset link"}</Button>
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
  return (
    <AuthFrame title="Choose a new password." body="Use at least eight characters.">
      <Formik
        initialValues={{ password: "", confirmPassword: "" }}
        validationSchema={resetPasswordSchema}
        onSubmit={async (values, helpers) => {
          try {
            await resetPasswordRequest(token, values.password);
            router.replace("/login");
          } catch (error) {
            helpers.setStatus(error instanceof Error ? error.message : "Could not reset password");
          } finally {
            helpers.setSubmitting(false);
          }
        }}
      >
        {({ values, handleChange, handleBlur, isSubmitting, status }) => (
          <Form className="grid gap-4" noValidate>
            <Field label="New password">
              <PasswordInput name="password" value={values.password ?? ""} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <Field label="Confirm password">
              <PasswordInput name="confirmPassword" value={values.confirmPassword ?? ""} onChange={handleChange} onBlur={handleBlur} />
            </Field>
            <FormError message={status} />
            <Button type="submit" disabled={isSubmitting || !token}>Update password</Button>
          </Form>
        )}
      </Formik>
    </AuthFrame>
  );
}

export function VerifyEmailScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState("");
  const token = params.get("token");
  const email = params.get("email") ?? "";
  useEffect(() => {
    if (token) {
      verifyEmailByTokenRequest(token)
        .then(() => router.replace("/login?verified=1"))
        .catch((error) => setStatus(error instanceof Error ? error.message : "Invalid verification link"));
    }
  }, [token, router]);
  return (
    <AuthFrame title="Verify your email." body="The verification link was sent to your inbox.">
      {token ? <FormError message={status} /> : (
        <Formik
          initialValues={{ email, otp: "" }}
          validationSchema={verifyOtpSchema}
          onSubmit={async (values, helpers) => {
            try {
              await verifyEmailRequest(values.email, values.otp);
              router.replace("/login?verified=1");
            } catch (error) {
              helpers.setStatus(error instanceof Error ? error.message : "Could not verify email");
            } finally {
              helpers.setSubmitting(false);
            }
          }}
        >
          {({ values, handleChange, handleBlur, isSubmitting, status, touched, errors }) => (
            <Form className="grid gap-4" noValidate>
              <Field label="Email" error={touched.email ? errors.email : undefined}>
                <Input name="email" type="email" value={values.email ?? ""} onChange={handleChange} onBlur={handleBlur} />
              </Field>
              <Field label="Verification OTP" error={touched.otp ? errors.otp : undefined}>
                <Input name="otp" inputMode="numeric" maxLength={6} value={values.otp ?? ""} onChange={handleChange} onBlur={handleBlur} />
              </Field>
              <FormError message={status} />
              <Button type="submit" disabled={isSubmitting}>Verify email</Button>
            </Form>
          )}
        </Formik>
      )}
    </AuthFrame>
  );
}

export function OAuthSuccessScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const push = useToastStore((s) => s.push);

  useEffect(() => {
    const code = params.get("code");
    if (!code) {
      push({ title: "Social login failed", description: "No OAuth code returned", tone: "err" });
      router.replace("/login");
      return;
    }

    apiClient
      .post("/auth/oauth/exchange", { code })
      .then(async ({ data }) => {
        const accessToken = data?.data?.accessToken;
        const refreshToken = data?.data?.refreshToken;
        if (!accessToken || !refreshToken) throw new Error("No session returned");
        const user = setSession(accessToken, refreshToken);
        if (!user) throw new Error("Could not read session");
        const sessionUser = await authenticatedSessionUser();
        router.replace(dashboardPathForRole(sessionUser.role));
      })
      .catch((error) => {
        push({
          title: "Social login failed",
          description: error instanceof Error ? error.message : "OAuth exchange failed",
          tone: "err",
        });
        router.replace("/login");
      });
  }, [params, push, router, setSession]);

  return <p className="px-6 py-20 text-center">Finishing sign-in…</p>;
}
