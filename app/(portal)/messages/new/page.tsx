import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Composer } from "@/components/messages/composer";
import { MailFrame } from "@/components/messages/mail-frame";
import { requireUser } from "@/lib/auth/session";
import { mailHref } from "@/lib/mail";
import { composeStart, memberDirectory, parseMailView } from "@/lib/queries/messages";

export const metadata: Metadata = { title: "New message" };

export default async function NewMessagePage({ searchParams }: PageProps<"/messages/new">) {
  const viewer = await requireUser();
  const params = await searchParams;
  const view = parseMailView(params);
  const [recipients, start] = await Promise.all([memberDirectory(), composeStart({ draft: params.draft, forward: params.forward, viewer })]);
  return (
    <MailFrame view={view} selectedId={start.draftId}>
      <div className="flex min-h-full flex-col bg-card">
        <div className="flex items-center gap-3 border-b px-4 py-3 sm:px-6">
          <Link href={mailHref(view)} aria-label="Back to messages" className="-ml-1 rounded p-1 lg:hidden"><ArrowLeft className="size-5" /></Link>
          <h2 className="font-heading text-xl font-semibold">{start.forwarded.length || params.forward ? "Forward message" : start.draftId ? "Edit draft" : "New message"}</h2>
          <p className="ml-auto text-sm text-muted-foreground max-sm:hidden">Only you and the recipient can read it</p>
        </div>
        <div className="flex-1">
          {/* A new key opens a fresh window for each draft or forwarded message. */}
          <Composer key={`${params.draft ?? ""}:${params.forward ?? ""}`} recipients={recipients} start={start} />
        </div>
      </div>
    </MailFrame>
  );
}
