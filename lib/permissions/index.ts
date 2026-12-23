import type { UserRole } from "@/types/database";

export const STAFF_ROLES: readonly UserRole[] = ["board_member", "super_admin"];
export const ADMIN_ROLES: readonly UserRole[] = ["super_admin"];

export const isStaff = (role: UserRole) => STAFF_ROLES.includes(role);
export const isAdmin = (role: UserRole) => ADMIN_ROLES.includes(role);
export const homePath = (role: UserRole) => (isStaff(role) ? "/admin/dashboard" : "/dashboard");

export type NavIcon = "dashboard" | "announcements" | "calendar" | "inbox" | "manage" | "homeowners" | "reports" | "profile";
export type NavItem = { href: string; label: string; icon: NavIcon; section?: string; /** Short label. Items that have one get a tab on phones and tablets. */ tab?: string };

/** Only modules that work are listed. Hiding a link is not a permission check. */
export function navigationFor(role: UserRole): NavItem[] {
  const section = isAdmin(role) ? "Admin tools" : "Board tools";
  return [
    { href: homePath(role), label: "Dashboard", icon: "dashboard", tab: "Home" },
    { href: "/announcements", label: "Announcements", icon: "announcements", tab: "News" },
    { href: "/calendar", label: "Calendar", icon: "calendar", tab: "Calendar" },
    { href: "/messages", label: "Inbox", icon: "inbox", tab: "Inbox" },
    { href: "/profile", label: "My profile", icon: "profile" },
    ...(isStaff(role) ? [{ href: "/admin/announcements", label: "Manage announcements", icon: "manage", section } as const] : []),
    ...(isAdmin(role) ? [
      { href: "/admin/homeowners", label: "Homeowners", icon: "homeowners", section } as const,
      { href: "/admin/reports", label: "Reported messages", icon: "reports", section } as const,
    ] : []),
  ];
}
