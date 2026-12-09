"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const RESEND_SECONDS = 50;

export function OtpResendTimer({
  onResend,
  label = "Resend OTP",
  resetKey = 0,
}: {
  onResend: () => Promise<void> | void;
  label?: string;
  resetKey?: number;
}) {
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSecondsLeft(RESEND_SECONDS);
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resetKey]);

  if (secondsLeft > 0) {
    return (
      <p className="text-sm text-ink/55" aria-live="polite">
        Resend available in <span className="font-medium text-ink">{secondsLeft}s</span>
      </p>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onResend();
          setSecondsLeft(RESEND_SECONDS);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Sending…" : label}
    </Button>
  );
}
