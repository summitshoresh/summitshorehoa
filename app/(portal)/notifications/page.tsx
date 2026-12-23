import type { Metadata } from "next";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { MarkAllRead, NotificationList } from "@/components/notifications/notification-list";
import { Pager } from "@/components/pager";
import { requireUser } from "@/lib/auth/session";
import { listNotifications, PER_PAGE } from "@/lib/queries/community";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  await requireUser();
  const page = z.coerce.number().int().min(1).max(10_000).catch(1).parse((await searchParams).page);
  const { rows, total } = await listNotifications(page);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Notifications">{rows.some((row) => !row.read_at) && <MarkAllRead />}</PageHeader>
      <div className="overflow-hidden rounded-lg border bg-card">
        {rows.length ? <NotificationList items={rows} /> : <p className="px-5 py-12 text-sm text-muted-foreground">No notifications yet. Announcements and events will appear here.</p>}
      </div>
      <Pager page={page} total={total} size={PER_PAGE} href={(target) => `/notifications?page=${target}`} />
    </div>
  );
}
