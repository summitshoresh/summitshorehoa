import { Flag, Paperclip } from "lucide-react";
import Link from "next/link";
import { dayGroup, formatListDate } from "@/lib/format";
import { photoUrl } from "@/lib/images/photo-url";
import { mailHref, type MailView } from "@/lib/mail";
import type { ThreadRow } from "@/lib/queries/messages";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";

const rowClass = "flex gap-3 px-4 py-3 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

export function ThreadRowLink({ thread, view, selected }: { thread: ThreadRow; view: Partial<MailView>; selected?: boolean }) {
  return (
    <Link href={mailHref(view, thread.id)} aria-current={selected ? "true" : undefined} className={cn(rowClass, "relative", selected && "bg-accent hover:bg-accent")}>
      {thread.unread && <span className="absolute inset-y-0 left-0 w-1 bg-primary" aria-hidden />}
      <Avatar name={thread.other_name} photo={photoUrl(thread.other_id, thread.other_photo_id)} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn("truncate", thread.unread && "font-semibold")}>{view.folder === "sent" && "To: "}{thread.other_name}</span>
          <time dateTime={thread.last_message_at} className={cn("shrink-0 text-xs", thread.unread ? "font-semibold text-primary" : "text-muted-foreground")}>{formatListDate(thread.last_message_at)}</time>
        </span>
        <span className="flex items-center gap-2">
          <span className={cn("min-w-0 flex-1 truncate", thread.unread && "font-semibold")}>{thread.subject}</span>
          {thread.message_count > 1 && <span className="shrink-0 rounded bg-secondary px-1.5 text-xs text-muted-foreground tabular-nums">{thread.message_count}<span className="sr-only"> messages</span></span>}
          {thread.has_attachments && <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-label="Has attachments" />}
          {thread.flagged && <Flag className="size-3.5 shrink-0 fill-destructive text-destructive" aria-label="Flagged" />}
        </span>
        <span className="block truncate text-muted-foreground">{thread.last_from_me && "You: "}{thread.preview}</span>
        {thread.unread && <span className="sr-only">Unread</span>}
      </span>
    </Link>
  );
}

export function GroupedThreads({ threads, view, selectedId }: { threads: ThreadRow[]; view: MailView; selectedId?: string }) {
  const groups = Map.groupBy(threads, (thread) => dayGroup(thread.last_message_at));
  return [...groups].map(([label, rows]) => (
    <section key={label}>
      <h2 className="border-b bg-background px-4 py-1.5 text-xs font-semibold text-muted-foreground">{label}</h2>
      <ul className="divide-y border-b">
        {rows.map((thread) => <li key={thread.id}><ThreadRowLink thread={thread} view={view} selected={thread.id === selectedId} /></li>)}
      </ul>
    </section>
  ));
}

type Draft = { id: string; recipient_name?: string; recipient_photo?: string; subject: string; body: string; updated_at: string };

export function DraftList({ drafts, selectedId }: { drafts: Draft[]; selectedId?: string }) {
  return (
    <ul className="divide-y border-b">
      {drafts.map((draft) => (
        <li key={draft.id}>
          <Link href={`/messages/new?folder=drafts&draft=${draft.id}`} aria-current={draft.id === selectedId ? "true" : undefined} className={cn(rowClass, draft.id === selectedId && "bg-accent hover:bg-accent")}>
            <Avatar name={draft.recipient_name ?? "?"} photo={draft.recipient_photo} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate"><span className="text-destructive">Draft</span> {draft.recipient_name ?? "No recipient"}</span>
                <time dateTime={draft.updated_at} className="shrink-0 text-xs text-muted-foreground">{formatListDate(draft.updated_at)}</time>
              </span>
              <span className="block truncate">{draft.subject || "No subject"}</span>
              <span className="block truncate text-muted-foreground">{draft.body.trim() || "No text yet"}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
