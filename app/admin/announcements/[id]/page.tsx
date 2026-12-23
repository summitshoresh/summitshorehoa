import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AnnouncementStatusBadge } from "@/components/announcements/badges";
import { AnnouncementForm, ReviewButton } from "@/components/announcements/forms";
import { FormMessage } from "@/components/form";
import { PageHeader } from "@/components/layout/page-header";
import { requireStaff } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { isAdmin } from "@/lib/permissions";
import { managedAnnouncement } from "@/lib/queries/community";
import { memberDirectory } from "@/lib/queries/messages";

export const metadata: Metadata = { title: "Edit announcement" };

const DONE: Record<string, { success?: string; error?: string }> = {
  saved: { success: "Draft saved." },
  withdraw: { success: "Withdrawn. Members can no longer see it." },
  failed: { error: "Your text was saved, but it could not be sent. Please try again." },
};

export default async function EditAnnouncementPage({ params, searchParams }: PageProps<"/admin/announcements/[id]">) {
  const viewer = await requireStaff();
  const { id } = await params;
  const { done } = await searchParams;
  const announcement = z.uuid().safeParse(id).success ? await managedAnnouncement(id) : null;
  if (!announcement) notFound();
  const admin = isAdmin(viewer.role);
  const { status } = announcement;
  const editable = status !== "published" && (admin || (announcement.created_by === viewer.id && status !== "pending_approval"));
  return (
    <div className="max-w-2xl">
      <Link href="/admin/announcements" className="mb-3 inline-block text-sm font-medium text-primary underline underline-offset-4">All announcements</Link>
      <PageHeader title={editable ? "Edit announcement" : announcement.title}>
        <div className="flex flex-wrap items-center gap-2">
          <AnnouncementStatusBadge status={status} />
          {admin && status === "pending_approval" && <ReviewButton id={id} action="reject" />}
          {admin && status === "published" && <ReviewButton id={id} action="withdraw" />}
          {editable && <ReviewButton id={id} action="delete" />}
        </div>
      </PageHeader>
      <div className="space-y-6">
        {typeof done === "string" && DONE[done] && <FormMessage state={DONE[done]} />}
        {status === "rejected" && announcement.rejection_reason && (
          <div className="rounded-lg border bg-card p-4 text-sm"><p className="font-semibold">Changes requested</p><p className="mt-1 break-words whitespace-pre-wrap">{announcement.rejection_reason}</p></div>
        )}
        {editable
          ? <AnnouncementForm key={status} announcement={announcement} people={await memberDirectory()} canPublish={admin} />
          : (
            <div className="rounded-lg border bg-card p-5">
              <p className="mb-4 text-sm text-muted-foreground">
                {status === "published" ? `Published ${formatDateTime(announcement.published_at!)}.${admin ? " Withdraw it to make changes." : ""}` : "This is being reviewed and cannot be changed right now."}
              </p>
              <p className="leading-relaxed break-words whitespace-pre-wrap">{announcement.content}</p>
            </div>
          )}
      </div>
    </div>
  );
}
