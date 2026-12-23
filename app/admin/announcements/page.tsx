import type { Metadata } from "next";
import Link from "next/link";
import { AnnouncementStatusBadge } from "@/components/announcements/badges";
import { FormMessage } from "@/components/form";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { ANNOUNCEMENT_LABELS } from "@/lib/labels";
import { isAdmin } from "@/lib/permissions";
import { managedAnnouncements } from "@/lib/queries/community";

export const metadata: Metadata = { title: "Manage announcements" };

const DONE: Record<string, string> = {
  publish: "Published. Members have been notified.", submit: "Submitted. An administrator will review it.",
  reject: "Sent back to the author.", delete: "Announcement deleted.",
};

export default async function ManageAnnouncementsPage({ searchParams }: PageProps<"/admin/announcements">) {
  const viewer = await requireStaff();
  const { done } = await searchParams;
  const rows = await managedAnnouncements();
  const waiting = rows.filter((row) => row.status === "pending_approval");
  const sections = [
    { title: isAdmin(viewer.role) ? "Waiting for your approval" : "Waiting for approval", rows: waiting },
    { title: "Drafts", rows: rows.filter((row) => row.status !== "pending_approval" && row.status !== "published") },
    { title: "Published", rows: rows.filter((row) => row.status === "published") },
  ].filter((section) => section.rows.length);
  return (
    <div className="max-w-4xl">
      <PageHeader title="Manage announcements" description={isAdmin(viewer.role) ? "Write, review and publish announcements." : "Write announcements and submit them for approval."}>
        <Button asChild size="lg"><Link href="/admin/announcements/new">New announcement</Link></Button>
      </PageHeader>
      {typeof done === "string" && DONE[done] && <div className="mb-6"><FormMessage state={{ success: DONE[done] }} /></div>}
      {sections.length ? sections.map((section) => (
        <section key={section.title} className="mb-6 overflow-hidden rounded-lg border bg-card">
          <h2 className="border-b px-5 py-4 font-semibold">{section.title}</h2>
          <ul className="divide-y">
            {section.rows.map((row) => (
              <li key={row.id}>
                <Link href={`/admin/announcements/${row.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.title}</span>
                    <span className="text-muted-foreground">{ANNOUNCEMENT_LABELS[row.category]}, {row.audience === "all_homeowners" ? "everyone" : "selected people"}, {formatDate(row.published_at ?? row.updated_at)}</span>
                  </span>
                  <AnnouncementStatusBadge status={row.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )) : <p className="rounded-lg border bg-card px-5 py-12 text-sm text-muted-foreground">Nothing here yet. Write the first announcement.</p>}
    </div>
  );
}
