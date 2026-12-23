"use client";

import { Bell, CalendarDays, FileText, type LucideIcon, Megaphone, MessageSquare, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { markNotificationsRead } from "@/app/(portal)/notifications/actions";
import type { NotificationRow } from "@/lib/queries/community";
import { cn } from "@/lib/utils";
import type { NotificationType } from "@/types/database";

const ICONS: Record<NotificationType, LucideIcon> = {
  announcement: Megaphone, alert: TriangleAlert, event: CalendarDays, document: FileText, request_reply: MessageSquare, request_status: MessageSquare,
};

export function NotificationList({ items, onOpen }: { items: NotificationRow[]; onOpen?: () => void }) {
  return (
    <ul className="divide-y">
      {items.map((item) => {
        const Icon = ICONS[item.type] ?? Bell;
        return (
          <li key={item.id}>
            <Link href={item.link_path ?? "/notifications"} onClick={() => { if (!item.read_at) void markNotificationsRead(item.id); onOpen?.(); }}
              className={cn("flex gap-3 px-4 py-3 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset", !item.read_at && "bg-accent/60")}>
              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", item.type === "alert" ? "bg-destructive text-white" : "bg-secondary text-primary")}><Icon className="size-4" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className={cn("block break-words", !item.read_at && "font-semibold")}>{item.title}{!item.read_at && <span className="sr-only"> (unread)</span>}</span>
                {item.body && <span className="line-clamp-2 break-words text-muted-foreground">{item.body}</span>}
                <span className="mt-0.5 block text-xs text-muted-foreground">{item.when}</span>
              </span>
              {!item.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function MarkAllRead({ onDone }: { onDone?: () => void }) {
  return (
    <button type="button" onClick={async () => { await markNotificationsRead(null); onDone?.(); }} className="rounded text-sm font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
      Mark all as read
    </button>
  );
}
