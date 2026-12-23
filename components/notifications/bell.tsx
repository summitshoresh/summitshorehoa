"use client";

import { Bell as BellIcon } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { openBell } from "@/app/(portal)/notifications/actions";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NotificationRow } from "@/lib/queries/community";
import { MarkAllRead, NotificationList } from "./notification-list";

export function Bell({ count }: { count: number }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useOptimistic(count);
  const [, startTransition] = useTransition();

  function change(next: boolean) {
    setOpen(next);
    if (!next) return;
    setFailed(false);
    startTransition(async () => {
      setShown(0);
      try {
        setItems(await openBell());
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label={shown ? `Notifications, ${shown} new` : "Notifications"}
          className="relative text-white hover:bg-sidebar-accent hover:text-white xl:text-foreground xl:hover:bg-accent xl:hover:text-foreground">
          <BellIcon className="size-5" />
          {shown > 0 && (
            <span aria-hidden className="absolute top-0.5 right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-destructive px-1 text-[0.65rem] leading-none font-bold text-white tabular-nums">{shown > 99 ? "99+" : shown}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={8} aria-label="Notifications" className="w-[min(24rem,calc(100vw-1rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="font-semibold">Notifications</h2>
          {items?.some((item) => !item.read_at) && <MarkAllRead onDone={() => setItems(items.map((item) => ({ ...item, read_at: item.read_at ?? "now" })))} />}
        </div>
        <div className="max-h-[min(26rem,60dvh)] overflow-y-auto">
          {failed ? <p role="alert" className="px-4 py-8 text-center text-sm text-muted-foreground">Notifications could not be loaded. Close and try again.</p>
            : !items ? <p role="status" className="px-4 py-8 text-center text-sm text-muted-foreground">Loading…</p>
            : items.length ? <NotificationList items={items} onOpen={() => setOpen(false)} />
            : <p className="px-4 py-8 text-center text-sm text-muted-foreground">No notifications yet. Announcements and events will appear here.</p>}
        </div>
        <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t px-4 py-3 text-center text-sm font-medium text-primary outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">See all notifications</Link>
      </PopoverContent>
    </Popover>
  );
}
