import type { Metadata } from "next";
import { AnnouncementForm } from "@/components/announcements/forms";
import { PageHeader } from "@/components/layout/page-header";
import { requireStaff } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";
import { memberDirectory } from "@/lib/queries/messages";

export const metadata: Metadata = { title: "New announcement" };

export default async function NewAnnouncementPage() {
  const viewer = await requireStaff();
  const canPublish = isAdmin(viewer.role);
  return (
    <div className="max-w-2xl">
      <PageHeader title="New announcement" description={canPublish ? "Members see it on their bell and the announcements page." : "An administrator reviews it before members see it."} />
      <AnnouncementForm people={await memberDirectory()} canPublish={canPublish} />
    </div>
  );
}
