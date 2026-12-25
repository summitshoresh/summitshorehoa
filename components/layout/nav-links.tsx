"use client";

import { CalendarDays, CircleUser, FilePenLine, Flag, Inbox, LayoutDashboard, Megaphone, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import type { NavIcon, NavItem } from "@/lib/permissions";
import { cn } from "@/lib/utils";

export const NAV_ICONS: Record<NavIcon, typeof Users> = { dashboard: LayoutDashboard, announcements: Megaphone, calendar: CalendarDays, manage: FilePenLine, inbox: Inbox, reports: Flag, homeowners: Users, profile: CircleUser };

export const navRow = "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/70";
export const isCurrent = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function NavLinks({ items, unread, onNavigate }: { items: NavItem[]; unread: number; onNavigate?: () => void }) {
  const pathname = usePathname();
  const headingId = useId();
  const tools = items.filter((item) => item.section);

  const links = (group: NavItem[]) => group.map(({ href, label, icon }) => {
    const Icon = NAV_ICONS[icon];
    const active = isCurrent(pathname, href);
    return (
      <Link
        key={href}
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          navRow,
          // Hovering is fainter, so only the current page looks selected.
          active ? "bg-sidebar-accent text-white" : "hover:bg-white/5",
        )}
      >
        <Icon className="size-4.5" aria-hidden />
        {label}
        {icon === "inbox" && unread > 0 && (
          <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">{unread}<span className="sr-only"> unread</span></span>
        )}
      </Link>
    );
  });

  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {links(items.filter((item) => !item.section))}
      {tools.length > 0 && (
        <div role="group" aria-labelledby={headingId} className="mt-4 flex flex-col gap-1 border-t border-white/15 pt-5">
          <h2 id={headingId} className="px-3 pb-1 text-xs font-semibold text-sidebar-foreground/75">{tools[0].section}</h2>
          {links(tools)}
        </div>
      )}
    </nav>
  );
}
