"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  Flag,
  LayoutDashboard,
  MessageCircle,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  UserRound,
} from "lucide-react";
import { Building2, UserRoundCog } from "lucide-react";
import { Suspense } from "react";
import { cn } from "@/lib/cn";
import { dashboardPathForRole } from "@/lib/roles";
import { useAuthStore } from "@/stores/auth-store";
import { RequireAuth } from "./require-auth";

const nav: {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: string[];
}[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/organizations", label: "Organizations", icon: Building2, roles: ["super_admin", "organization_admin"] },
  { href: "/admin/organizationadmin", label: "Organization Admin", icon: UserRoundCog, roles: ["super_admin"] },
  { href: "/admin/events", label: "Events", icon: CalendarDays, roles: ["super_admin", "organization_admin", "event_manager"] },
  { href: "/organization/event-managers", label: "Event Managers", icon: Users, roles: ["organization_admin"] },
  { href: "/admin/bookings", label: "Bookings", icon: Ticket, roles: ["super_admin", "organization_admin", "event_manager", "support_agent"] },
  { href: "/admin/customers", label: "Customers", icon: Users, roles: ["super_admin", "organization_admin", "support_agent"] },
  { href: "/admin/payments", label: "Payments", icon: CreditCard, roles: ["super_admin", "organization_admin", "support_agent"] },
  { href: "/admin/notifications", label: "Notifications", icon: Bell, roles: ["super_admin"] },
  { href: "/notifications", label: "Notifications", icon: Bell, roles: ["organization_admin"] },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3, roles: ["super_admin", "organization_admin"] },
  { href: "/admin/event-reports", label: "Event reports", icon: Flag, roles: ["super_admin"] },
  { href: "/admin/support", label: "Support", icon: MessageCircle, roles: ["super_admin", "support_agent"] },
  { href: "/admin/roles", label: "Roles & permissions", icon: ShieldCheck, roles: ["super_admin"] },
  { href: "/admin/audit", label: "Audit log", icon: FileText, roles: ["super_admin"] },
  { href: "/admin/settings", label: "Platform settings", icon: Settings, roles: ["super_admin"] },
];

const eventManagerNav: {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { href: "/event-manager/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/event-manager/events", label: "My Assigned Events", icon: CalendarDays },
  { href: "/event-manager/registrations", label: "Event Registrations", icon: ClipboardList },
  { href: "/event-manager/tickets", label: "Ticket Management", icon: Ticket },
  { href: "/event-manager/notifications", label: "Notifications", icon: Bell },
  { href: "/event-manager/profile", label: "Profile", icon: UserRound },
];

const supportAgentNav: {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { href: "/support/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/support", label: "Support", icon: MessageCircle },
  { href: "/admin/bookings", label: "Bookings", icon: Ticket },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/profile", label: "Profile", icon: UserRound },
];

export function AdminShell({ children }: { children: import("react").ReactNode }) {
  const role = useAuthStore((s) => s.user?.role);
  return (
    <RequireAuth admin>
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:px-8">
        <aside className="lg:w-60">
          <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/45">
            {role === "super_admin"
              ? "Platform administration"
              : role === "event_manager"
                ? "Event Manager workspace"
                : role === "support_agent"
                  ? "Support workspace"
                  : "Organization administration"}
          </p>
          <Suspense fallback={<div className="h-10" />}>
            <AdminNav />
          </Suspense>
        </aside>
        <section className="min-w-0 flex-1">{children}</section>
      </div>
    </RequireAuth>
  );
}

function AdminNav() {
  const pathname = usePathname();
  const role = useAuthStore((s) => s.user?.role);
  const visible = role === "event_manager"
    ? eventManagerNav
    : role === "support_agent"
      ? supportAgentNav
      : nav
        .filter((item) => item.href === "/admin" || !item.roles || (role && item.roles.includes(role)))
        .map((item) =>
          item.href === "/admin" ? { ...item, href: dashboardPathForRole(role) } : item,
        );
  return (
    <nav className="flex gap-2 overflow-x-auto pb-2 lg:grid lg:gap-1 lg:overflow-visible">
      {visible.map((item) => {
        const active =
          item.label === "Dashboard" ? pathname === item.href : pathname.startsWith(item.href);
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
    </nav>
  );
}
