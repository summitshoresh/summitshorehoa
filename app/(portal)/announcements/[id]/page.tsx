import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CategoryTag } from "@/components/announcements/badges";
import { ComingUp } from "@/components/announcements/coming-up";
import { LandscapePanel } from "@/components/layout/landscape";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { isAdmin } from "@/lib/permissions";
import { publishedAnnouncement } from "@/lib/queries/community";

export const metadata: Metadata = { title: "Announcement" };
const link = "inline-flex items-center gap-2 rounded text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

export default async function AnnouncementPage({ params }: PageProps<"/announcements/[id]">) {
  const viewer = await requireUser();
  const { id } = await params;
  const announcement = z.uuid().safeParse(id).success ? await publishedAnnouncement(id) : null;
  if (!announcement) notFound();
  return (
    <>
      <div className="mb-5 flex justify-between gap-4">
        <Link href="/announcements" className={link}><ArrowLeft className="size-4" aria-hidden /> All announcements</Link>
        {isAdmin(viewer.role) && <Link href={`/admin/announcements/${id}`} className={link}>Manage</Link>}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <article className="min-w-0 overflow-hidden rounded-xl border bg-card">
          <LandscapePanel urgent={announcement.category === "emergency"} className="flex min-h-56 flex-col justify-end rounded-none p-6 sm:p-9">
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/80"><CategoryTag category={announcement.category} onDark /><time dateTime={announcement.published_at!}>{formatDateTime(announcement.published_at!)}</time></p>
            <h1 className="mt-3 max-w-[26ch] text-3xl leading-tight font-semibold break-words sm:text-4xl">{announcement.title}</h1>
          </LandscapePanel>
          <p className="max-w-[72ch] p-6 text-lg leading-relaxed break-words whitespace-pre-wrap sm:p-9">{announcement.content}</p>
        </article>
        <ComingUp />
      </div>
    </>
  );
}
