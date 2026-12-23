import type { Metadata } from "next";
import Link from "next/link";
import { ConversationPanel, Panel, PanelRow, Stats } from "@/components/dashboard/panels";
import { InviteDialog } from "@/components/homeowners/member-forms";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/session";
import { AUDIT_LABELS } from "@/lib/labels";
import { isAdmin } from "@/lib/permissions";
import { adminDashboard, boardDashboard } from "@/lib/queries/dashboard";
import { listProperties } from "@/lib/queries/members";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminDashboardPage() {
  const viewer = await requireStaff();
  return isAdmin(viewer.role) ? <AdminView /> : <BoardView userId={viewer.id} />;
}

async function AdminView() {
  const [data, properties] = await Promise.all([adminDashboard(), listProperties()]);
  return (
    <>
      <PageHeader title="Association overview">
        <div className="flex flex-wrap gap-2">
          <Button asChild size="lg"><Link href="/admin/announcements/new">New announcement</Link></Button>
          <Button asChild size="lg" variant="outline"><Link href="/calendar">Schedule event</Link></Button>
          <InviteDialog properties={properties} variant="outline" />
        </div>
      </PageHeader>
      <Stats items={[
        { label: "Registered homeowners", value: data.homeowners },
        { label: "Active board members", value: data.boardMembers },
        { label: "Open requests", value: data.openRequests },
        { label: "Pending approvals", value: data.approvals },
        { label: "Announcements", value: data.announcements },
      ]} />
      <Panel title="Recent activity" empty="Administrative changes will be recorded here.">
        {data.activity.map((item) => (
          <PanelRow key={item.id} title={AUDIT_LABELS[item.action] ?? item.action} meta={item.actor_name ?? "System"} date={item.created_at} />
        ))}
      </Panel>
    </>
  );
}

async function BoardView({ userId }: { userId: string }) {
  const data = await boardDashboard(userId);
  return (
    <>
      <PageHeader title="Board overview" description="Requests assigned to you and your announcement drafts." />
      <Stats items={[
        { label: "Homeowners", value: data.homeowners },
        { label: "Pending requests", value: data.pending },
        { label: "In progress", value: data.inProgress },
        { label: "Draft announcements", value: data.draftCount },
      ]} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Recent messages" empty="No messages on your assigned requests yet.">
          {data.messages.map((item) => (
            <PanelRow key={item.id} title={item.body} meta={`${item.sender?.full_name ?? "Association"}, ${item.conversation.reference_number}`} date={item.created_at} />
          ))}
        </Panel>
        <ConversationPanel title="Recent activity" empty="No requests are assigned to you." items={data.activity} />
        <Panel title="Draft announcements" empty="You have no drafts.">
          {data.drafts.map((item) => <PanelRow key={item.id} title={item.title} date={item.updated_at} href={`/admin/announcements/${item.id}`} />)}
        </Panel>
      </div>
    </>
  );
}
