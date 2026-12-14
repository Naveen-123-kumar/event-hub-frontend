"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  CreditCard,
  Heart,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  QrCode,
  Ticket,
  UserRound,
} from "lucide-react";
import { Suspense } from "react";
import { cn } from "@/lib/cn";
import { useAuthStore } from "@/stores/auth-store";
import { RequireAuth } from "./require-auth";
import { Skeleton } from "@/components/ui/skeleton";

const customerNav: {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
}[] = [
  { href: "/customer/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/events", label: "Browse Events", icon: CalendarDays },
  { href: "/bookings", label: "My Bookings", icon: Ticket },
  { href: "/customer/tickets", label: "My Tickets", icon: QrCode },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/customer/wishlist", label: "Wishlist", icon: Heart },
  { href: "/customer/payments", label: "Payments", icon: CreditCard },
  { href: "/profile", label: "Profile", icon: UserRound },
  { href: "/customer/support", label: "Support", icon: MessageCircle },
  { href: "/faq", label: "Help / FAQ", icon: HelpCircle },
];

function WorkspaceFrame({ children }: { children: import("react").ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:px-8">
      <aside className="lg:w-60">
        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/45">
          Customer workspace
        </p>
        <Suspense fallback={<div className="h-10" />}>
          <CustomerNav />
        </Suspense>
      </aside>
      <section className="min-w-0 flex-1">{children}</section>
    </div>
  );
}

/**
 * Customer workspace chrome — mirrors AdminShell layout, fonts, and nav treatment
 * so Customer pages feel like the same app as SA / OA / EM dashboards.
 *
 * `allowGuest`: keep public pages (FAQ) usable while still showing the sidebar for customers.
 */
export function CustomerShell({
  children,
  allowGuest = false,
}: {
  children: import("react").ReactNode;
  allowGuest?: boolean;
}) {
  const role = useAuthStore((s) => s.user?.role);
  const hydrated = useAuthStore((s) => s.hydrated);

  if (allowGuest) {
    if (!hydrated) {
      return (
        <div className="mx-auto max-w-5xl px-4 py-12">
          <Skeleton className="h-40 w-full" />
        </div>
      );
    }
    if (role === "customer") {
      return <WorkspaceFrame>{children}</WorkspaceFrame>;
    }
    return <div className="mx-auto max-w-3xl px-4 py-10">{children}</div>;
  }

  return (
    <RequireAuth>
      {role === "customer" ? <WorkspaceFrame>{children}</WorkspaceFrame> : children}
    </RequireAuth>
  );
}

function CustomerNav() {
  const pathname = usePathname();
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);

  return (
    <nav className="flex gap-2 overflow-x-auto pb-2 lg:grid lg:gap-1 lg:overflow-visible">
      {customerNav.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : item.href === "/events"
            ? pathname === "/events" || pathname.startsWith("/events/")
            : item.href === "/bookings"
              ? pathname === "/bookings" || pathname.startsWith("/bookings/")
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-sm lg:rounded-2xl",
              active ? "bg-ink text-parchment" : "text-ink/70 hover:bg-ink/5",
            )}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
      <button
        type="button"
        className="flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-left text-sm text-ink/70 hover:bg-ink/5 lg:mt-2 lg:rounded-2xl"
        onClick={() => {
          logout();
          router.push("/");
        }}
      >
        <LogOut className="h-4 w-4" />
        Logout
      </button>
    </nav>
  );
}
