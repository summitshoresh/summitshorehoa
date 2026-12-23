import { Archive, ArchiveRestore, ArrowLeft, ChevronDown, Flag, Forward, type LucideIcon, MailOpen, Paperclip, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Attachments } from "@/components/messages/attachments";
import { Avatar } from "@/components/messages/avatar";
import { Composer } from "@/components/messages/composer";
import { MailFrame } from "@/components/messages/mail-frame";
import { BlockButton, MarkRead, ReplyButton, ReportButton } from "@/components/messages/thread-tools";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { photoUrl } from "@/lib/images/photo-url";
import { ROLE_LABELS } from "@/lib/labels";
import { mailHref } from "@/lib/mail";
import { getThread, parseMailView } from "@/lib/queries/messages";
import { cn } from "@/lib/utils";
import { changeThread } from "../actions";

export const metadata: Metadata = { title: "Message" };

const STEP = 50;
const iconLink = "rounded-md p-2 text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

function Change({ id, change, label, icon: Icon, back, active }: { id: string; change: string; label: string; icon: LucideIcon; back: string; active?: boolean }) {
  return (
    <form action={changeThread}>
      <input type="hidden" name="thread_id" value={id} />
      <input type="hidden" name="change" value={change} />
      <input type="hidden" name="back" value={back} />
      <Button type="submit" variant="ghost" size="icon" aria-label={label} title={label}><Icon className={cn(active && "fill-destructive text-destructive")} /></Button>
    </form>
  );
}

export default async function ThreadPage({ params, searchParams }: PageProps<"/messages/[id]">) {
  const viewer = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const query = await searchParams;
  const view = parseMailView(query);
  const show = z.coerce.number().int().min(STEP).max(1000).catch(STEP).parse(query.show);
  const thread = await getThread(id, show);
  if (!thread) notFound();

  const back = mailHref(view);
  const latest = thread.messages.at(-1);
  const latestReadable = thread.messages.findLast((message) => !message.removed_at);
  const here = mailHref(view, id);
  return (
    <MailFrame view={view} selectedId={id}>
      {thread.unread && latest && <MarkRead threadId={id} latest={latest.id} />}
      <div className="sticky top-14 z-10 flex flex-wrap items-center gap-1 border-b bg-card px-3 py-2 lg:top-0 sm:px-5">
        <Link href={back} aria-label="Back to messages" className={cn(iconLink, "lg:hidden")}><ArrowLeft className="size-5" /></Link>
        {thread.can_reply && <ReplyButton />}
        {latestReadable && <Button asChild variant="outline"><Link href={`/messages/new?forward=${latestReadable.id}`}><Forward /> Forward</Link></Button>}
        <span className="ml-auto flex">
          <Change id={id} back={back} change={thread.flagged ? "unflag" : "flag"} label={thread.flagged ? "Remove flag" : "Flag"} icon={Flag} active={thread.flagged} />
          <Change id={id} back={back} change="unread" label="Mark as unread" icon={MailOpen} />
          {thread.archived || thread.trashed
            ? <Change id={id} back={back} change="restore" label="Move to inbox" icon={ArchiveRestore} />
            : <Change id={id} back={back} change="archive" label="Archive" icon={Archive} />}
          {!thread.trashed && <Change id={id} back={back} change="trash" label="Delete" icon={Trash2} />}
          {thread.can_block && !thread.blocked_by_me && <BlockButton userId={thread.other_id} name={thread.other_name} blocked={false} />}
        </span>
      </div>

      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <h2 className="font-heading text-2xl font-semibold text-balance break-words">{thread.subject}</h2>
        <p className="mt-1 mb-5 text-sm text-muted-foreground">
          Conversation with {thread.other_name}{thread.other_role !== "homeowner" && `, ${ROLE_LABELS[thread.other_role]}`}
        </p>
        {thread.total > thread.messages.length && show < 1000 && (
          <Link href={`${here}${here.includes("?") ? "&" : "?"}show=${show + STEP}`} className="mb-4 inline-block text-sm font-medium text-primary underline underline-offset-4">Show earlier messages</Link>
        )}
        <ol className="space-y-3">
          {thread.messages.map((message, index) => {
            const mine = message.sender_id === viewer.id;
            const sender = mine ? viewer.full_name : thread.other_name;
            const text = message.removed_at ? "This message was removed by an administrator." : message.body;
            return (
              <li key={message.id}>
                {/* Like most mail programs: the latest two are open, earlier ones fold to one line. */}
                <details open={index >= thread.messages.length - 2} className="group rounded-lg border bg-card">
                  <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <Avatar name={sender} photo={mine ? photoUrl(viewer.id, viewer.photo_id) : photoUrl(thread.other_id, thread.other_photo_id)} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-semibold">{sender}</span>
                        <time dateTime={message.created_at} className="text-xs text-muted-foreground">{formatDateTime(message.created_at)}</time>
                      </span>
                      <span className="hidden text-muted-foreground group-open:block">To: {mine ? thread.other_name : "you"}</span>
                      <span className="flex items-center gap-2 text-muted-foreground group-open:hidden">
                        <span className="truncate">{text || "Attachment"}</span>
                        {message.attachments.length > 0 && <Paperclip className="size-3.5 shrink-0" aria-label="Has attachments" />}
                      </span>
                    </span>
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="px-4 pb-4 sm:pl-16">
                    <p className={cn("leading-relaxed break-words whitespace-pre-wrap", message.removed_at && "text-muted-foreground italic")}>{text}</p>
                    {!message.removed_at && (
                      <>
                        <Attachments files={message.attachments} />
                        <div className="mt-3 -ml-2 flex items-center">
                          <Link href={`/messages/new?forward=${message.id}`} aria-label="Forward this message" title="Forward this message" className={iconLink}><Forward className="size-4" /></Link>
                          {!mine && <ReportButton messageId={message.id} />}
                        </div>
                      </>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
        <div className="mt-5">
          {thread.can_reply ? <Composer key={id} threadId={id} to={thread.other_name} /> : thread.blocked_by_me ? (
            <div className="space-y-3 rounded-lg border bg-card p-4">
              <p className="text-sm">You blocked {thread.other_name}. Unblock them to reply.</p>
              <BlockButton userId={thread.other_id} name={thread.other_name} blocked />
            </div>
          ) : <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">You cannot reply to this conversation at the moment.</p>}
        </div>
      </div>
    </MailFrame>
  );
}
