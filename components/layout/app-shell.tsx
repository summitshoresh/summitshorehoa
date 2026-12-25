import { LogOut } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { Avatar } from "@/components/messages/avatar";
import { AutoRefresh } from "@/components/messages/thread-tools";
import { PageMotion } from "@/components/motion";
import { Bell } from "@/components/notifications/bell";
import type { Viewer } from "@/lib/auth/session";
import { photoUrl } from "@/lib/images/photo-url";
import { ROLE_LABELS } from "@/lib/labels";
import { navigationFor } from "@/lib/permissions";
import { newNotificationCount } from "@/lib/queries/community";
import { unreadThreadCount } from "@/lib/queries/messages";
import { BottomNav } from "./bottom-nav";
import { Brand } from "./brand";
import { NavLinks } from "./nav-links";

function Account({ viewer }: { viewer: Viewer }) {
  return (
    <div className="border-t border-white/15 pt-4">
      <div className="flex items-center gap-3 px-3">
        <Avatar name={viewer.full_name} photo={photoUrl(viewer.id, viewer.photo_id)} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">{viewer.full_name}</p>
          <p className="text-xs">{ROLE_LABELS[viewer.role]}</p>
        </div>
      </div>
      <form action={logout} className="mt-2">
        <button className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm font-medium outline-none hover:bg-sidebar-accent hover:text-white focus-visible:ring-2 focus-visible:ring-white/70">
          <LogOut className="size-4.5" aria-hidden /> Log out
        </button>
      </form>
    </div>
  );
}

export async function AppShell({ viewer, children }: { viewer: Viewer; children: React.ReactNode }) {
  const items = navigationFor(viewer.role);
  const [unread, notifications] = await Promise.all([unreadThreadCount(), newNotificationCount()]);
  return (
    // Clipping stops a page that is sliding in from flashing a scrollbar. Unlike hiding, it keeps the header sticky.
    <div className="overflow-clip pb-(--bottom-nav) xl:pl-64">
      <a href="#content" className="sr-only z-50 rounded-md bg-card px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col justify-between bg-sidebar p-4 text-sidebar-foreground xl:flex">
        <div className="space-y-8">
          <Brand className="px-2 pt-2 text-white" />
          <NavLinks items={items} unread={unread} />
        </div>
        <Account viewer={viewer} />
      </aside>
      {/* Keeps the bell and inbox counters current on every page. */}
      <AutoRefresh />
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-sidebar px-4 text-white xl:justify-end xl:border-b xl:bg-card xl:px-6">
        <Brand className="xl:hidden" />
        <Bell count={notifications} />
      </header>
      <main id="content" className="max-w-[90rem] px-4 py-8 has-data-wide:max-w-none has-data-wide:p-0 sm:px-6 lg:px-10"><PageMotion>{children}</PageMotion></main>
      <BottomNav items={items} unread={unread}><Account viewer={viewer} /></BottomNav>
    </div>
  );
}
