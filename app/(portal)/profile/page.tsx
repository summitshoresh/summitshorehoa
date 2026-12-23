import type { Metadata } from "next";
import Link from "next/link";
import { LandscapePanel } from "@/components/layout/landscape";
import { Avatar } from "@/components/messages/avatar";
import { PhotoEditor } from "@/components/profile/photo-editor";
import { Details } from "@/components/section";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { photoUrl } from "@/lib/images/photo-url";
import { ROLE_LABELS } from "@/lib/labels";
import { LEGAL_PATHS } from "@/lib/legal";
import { PasswordForm, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "My profile" };

function Card({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-6 sm:p-8">
      <h2 className="font-heading text-xl font-semibold">{title}</h2>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">{description}</p>
      {children}
    </section>
  );
}

export default async function ProfilePage() {
  const viewer = await requireUser();
  const unit = viewer.property?.unit_number;
  return (
    <div className="max-w-5xl space-y-6">
      <section className="overflow-hidden rounded-xl border bg-card">
        <LandscapePanel className="h-32 rounded-none sm:h-44">{null}</LandscapePanel>
        <div className="flex flex-col gap-5 px-6 pb-7 sm:flex-row sm:px-8">
          <Avatar name={viewer.full_name} photo={photoUrl(viewer.id, viewer.photo_id)} className="relative -mt-14 size-28 border-4 border-card text-3xl sm:-mt-16 sm:size-36 sm:text-4xl" />
          <div className="min-w-0 flex-1 sm:pt-4">
            <h1 className="text-3xl font-semibold tracking-tight break-words">{viewer.full_name}</h1>
            <p className="mt-1 text-muted-foreground">{ROLE_LABELS[viewer.role]}{unit && `, unit ${unit}`}</p>
          </div>
          <div className="sm:pt-5"><PhotoEditor hasPhoto={Boolean(viewer.photo_id)} /></div>
        </div>
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card title="Your name" description="Shown to other members with your messages."><ProfileForm fullName={viewer.full_name} /></Card>
          <Card title="Account details" description="Ask an administrator to change these.">
            <Details items={[["Email", viewer.email], ["Unit", unit ?? "Not assigned"], ["Role", ROLE_LABELS[viewer.role]], ["Member since", formatDate(viewer.created_at)]]} />
            <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2 border-t pt-5 text-sm font-medium text-primary">
              <Link href={LEGAL_PATHS.agreement} className="underline underline-offset-4">User agreement</Link>
              <Link href={LEGAL_PATHS.privacy} className="underline underline-offset-4">Privacy policy</Link>
            </p>
          </Card>
        </div>
        <Card title="Password" description="Changing it signs you out on your other devices."><PasswordForm /></Card>
      </div>
    </div>
  );
}
