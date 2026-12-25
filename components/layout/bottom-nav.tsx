"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { NavItem } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { InstallApp } from "./install-app";
import { isCurrent, NAV_ICONS, NavLinks, navRow } from "./nav-links";

const tab = "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";
const pill = "flex h-7 w-14 items-center justify-center rounded-full transition-colors";

/** Replaces the sidebar on phones and tablets. Everything without a tab is under More. */
export function BottomNav({ items, unread, children }: { items: NavItem[]; unread: number; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const rest = items.filter((item) => !item.tab);
  const moreActive = rest.some((item) => isCurrent(pathname, item.href));
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] xl:hidden">
      <div className="mx-auto flex h-16 max-w-2xl">
        {items.filter((item) => item.tab).map(({ href, icon, tab: label }) => {
          const Icon = NAV_ICONS[icon];
          const active = isCurrent(pathname, href);
          const count = icon === "inbox" ? unread : 0;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn(tab, active && "font-semibold text-primary")}>
              <span className={cn(pill, "relative", active && "bg-primary text-primary-foreground")}>
                <Icon className="size-5" aria-hidden />
                {count > 0 && <span aria-hidden className="absolute -top-1 right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full border-2 border-card bg-destructive px-1 text-[0.65rem] leading-none font-bold text-white tabular-nums">{count > 99 ? "99+" : count}</span>}
              </span>
              {label}{count > 0 && <span className="sr-only">, {count} unread</span>}
            </Link>
          );
        })}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger className={cn(tab, moreActive && "font-semibold text-primary")}>
            <span className={cn(pill, moreActive && "bg-primary text-primary-foreground")}><Menu className="size-5" aria-hidden /></span>
            More
          </SheetTrigger>
          <SheetContent
            side="bottom"
            tabIndex={-1}
            // By default focus skips links and lands on a button. Start on the panel instead.
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }}
            className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-2xl border-0 bg-sidebar pb-[env(safe-area-inset-bottom)] text-sidebar-foreground outline-none"
          >
            <SheetHeader>
              <SheetTitle className="text-white">More</SheetTitle>
              <SheetDescription className="sr-only">Other pages and your account</SheetDescription>
            </SheetHeader>
            <div className="mx-auto w-full max-w-2xl space-y-4 px-3 pb-4">
              <NavLinks items={rest} unread={unread} onNavigate={() => setOpen(false)} />
              <InstallApp className={cn(navRow, "w-full hover:bg-white/5")} />
              {children}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
