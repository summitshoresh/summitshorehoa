import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConversationPanel, Panel, PanelRow, Stats } from "@/components/dashboard/panels";
import { PageHeader } from "@/components/layout/page-header";
import { ThreadRowLink } from "@/components/messages/thread-list";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { formatWhen } from "@/lib/calendar";
import { localNow } from "@/lib/format";
import { ANNOUNCEMENT_LABELS, DOCUMENT_LABELS } from "@/lib/labels";
import { homePath, isStaff } from "@/lib/permissions";
import { upcomingEvents } from "@/lib/queries/community";
import { homeownerDashboard } from "@/lib/queries/dashboard";
import { listThreads, unreadThreadCount } from "@/lib/queries/messages";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const viewer = await requireUser();
  if (isStaff(viewer.role)) redirect(homePath(viewer.role));
  const [data, inbox, unread, events] = await Promise.all([homeownerDashboard(viewer.id), listThreads({ folder: "inbox", q: "", unread: false, page: 1 }, 5), unreadThreadCount(), upcomingEvents(localNow(), 5)]);
  return (
    <>
      <PageHeader title={`Welcome, ${viewer.full_name}`} description={viewer.property ? `Unit ${viewer.property.unit_number}` : undefined}>
        <Button asChild size="lg"><Link href="/messages/new">New message</Link></Button>
      </PageHeader>
      <Stats items={[{ label: "Unread messages", value: unread }, { label: "Unread notifications", value: data.unreadCount }, { label: "My open requests", value: data.openRequests }]} />
      <section className="mb-6 overflow-hidden rounded-lg border bg-card">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="font-semibold">Inbox</h2>
          <Link href="/messages" className="text-sm font-medium text-primary underline underline-offset-4">Open inbox</Link>
        </div>
        {inbox.rows.length ? (
          <ul className="divide-y">{inbox.rows.map((thread) => <li key={thread.id}><ThreadRowLink thread={thread} view={{}} /></li>)}</ul>
        ) : <p className="px-5 py-8 text-sm text-muted-foreground">No messages yet. Write to a neighbor or a board member.</p>}
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Latest announcements" empty="No announcements yet. News from the board will appear here.">
          {data.announcements.map((item) => (
            <PanelRow key={item.id} title={item.title} meta={ANNOUNCEMENT_LABELS[item.category]} date={item.published_at!} href={`/announcements/${item.id}`} />
          ))}
        </Panel>
        <Panel title="Upcoming events" empty="No events are scheduled. The community calendar will list them.">
          {events.map((event) => (
            <li key={event.id} className="px-5 py-3.5 text-sm">
              <Link href={`/calendar?event=${event.id}`} className="font-medium break-words text-primary underline-offset-4 hover:underline">{event.title}</Link>
              <p className="mt-0.5 text-muted-foreground">{formatWhen(event)}{event.location && `, ${event.location}`}</p>
            </li>
          ))}
        </Panel>
        <Panel title="Unread notifications" empty="You are all caught up.">
          {data.notifications.map((item) => <PanelRow key={item.id} title={item.title} date={item.created_at} href={item.link_path ?? undefined} />)}
        </Panel>
        <ConversationPanel title="My requests" empty="You have not submitted any requests to the association." items={data.conversations} />
        <Panel title="Recent documents" empty="No documents have been shared yet.">
          {data.documents.map((item) => <PanelRow key={item.id} title={item.title} meta={DOCUMENT_LABELS[item.category]} date={item.created_at} />)}
        </Panel>
      </div>
    </>
  );
}
