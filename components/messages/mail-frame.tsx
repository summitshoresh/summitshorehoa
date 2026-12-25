import { Archive, Flag, Inbox, type LucideIcon, PenLine, Search, Send, SquarePen, Trash2 } from "lucide-react";
import Link from "next/link";
import { Animated } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type Folder, FOLDER_LABELS, FOLDERS, mailHref, type MailView } from "@/lib/mail";
import { draftCount, listDrafts, listThreads, THREADS_PER_PAGE, unreadThreadCount } from "@/lib/queries/messages";
import { cn } from "@/lib/utils";
import { DraftList, GroupedThreads } from "./thread-list";

const ICONS: Record<Folder, LucideIcon> = { inbox: Inbox, flagged: Flag, sent: Send, drafts: PenLine, archive: Archive, trash: Trash2 };
const EMPTY: Record<Folder, string> = {
  inbox: "Nothing here. New messages will appear in your inbox.",
  flagged: "Flag a conversation to find it here later.",
  sent: "Messages you send will appear here.",
  drafts: "Unfinished messages are saved here automatically.",
  archive: "Archive conversations you are done with to keep your inbox clear.",
  trash: "Deleted conversations appear here. You can restore them.",
};

/**
 * Folders, list and reading pane. Small screens show one at a time: the list,
 * or the pane when it has content.
 */
export async function MailFrame({ view, selectedId, children }: { view: MailView; selectedId?: string; children?: React.ReactNode }) {
  const isDrafts = view.folder === "drafts";
  const [threads, drafts, unread, draftTotal] = await Promise.all([
    isDrafts ? { rows: [], total: 0 } : listThreads(view),
    isDrafts ? listDrafts() : [],
    unreadThreadCount(),
    draftCount(),
  ]);
  const badges: Partial<Record<Folder, number>> = { inbox: unread, drafts: draftTotal };
  const pages = Math.max(1, Math.ceil(threads.total / THREADS_PER_PAGE));
  const empty = view.q ? "No messages match your search." : view.unread ? "You have no unread messages here." : EMPTY[view.folder];

  return (
    <div data-wide className="lg:grid lg:h-[calc(100dvh-3.5rem-var(--bottom-nav))] lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[12rem_22rem_minmax(0,1fr)]">
      <div className={cn("flex min-h-0 flex-col bg-card lg:border-r xl:contents", children && "max-lg:hidden")}>
        <div className="flex flex-col gap-3 border-b p-3 xl:border-r xl:border-b-0 xl:bg-background">
          <Button asChild size="lg" className="w-full"><Link href="/messages/new"><SquarePen /> New message</Link></Button>
          <nav aria-label="Mail folders" className="grid grid-cols-3 gap-1 xl:grid-cols-1">
            {FOLDERS.map((folder) => {
              const Icon = ICONS[folder];
              const active = folder === view.folder;
              return (
                <Link key={folder} href={mailHref({ folder })} aria-current={active ? "page" : undefined}
                  className={cn("flex min-h-9 items-center gap-2 rounded-md px-2.5 text-sm transition-colors xl:gap-2.5 xl:px-3 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", active && "bg-accent font-semibold text-primary")}>
                  <Icon className="size-4" aria-hidden />
                  {FOLDER_LABELS[folder]}
                  {!!badges[folder] && <span className="ml-auto text-xs font-semibold text-primary tabular-nums">{badges[folder]}</span>}
                </Link>
              );
            })}
          </nav>
        </div>
        <section aria-label={FOLDER_LABELS[view.folder]} className="flex min-h-0 flex-1 flex-col bg-card xl:border-r">
          <div className="space-y-3 border-b p-3">
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-xl font-semibold">{FOLDER_LABELS[view.folder]}</h1>
              {!isDrafts && (
                <div className="flex rounded-md bg-muted p-0.5 text-sm">
                  {[false, true].map((unreadOnly) => (
                    <Link key={String(unreadOnly)} href={mailHref({ ...view, unread: unreadOnly, page: 1 })} aria-current={view.unread === unreadOnly ? "true" : undefined}
                      className={cn("rounded px-3 py-1 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring", view.unread === unreadOnly ? "bg-card font-medium shadow-xs" : "text-muted-foreground hover:text-foreground")}>
                      {unreadOnly ? "Unread" : "All"}
                    </Link>
                  ))}
                </div>
              )}
            </div>
            {!isDrafts && (
              <form action="/messages" className="relative">
                {view.folder !== "inbox" && <input type="hidden" name="folder" value={view.folder} />}
                <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" aria-hidden />
                <Input key={view.q} name="q" type="search" defaultValue={view.q} aria-label={`Search ${FOLDER_LABELS[view.folder]}`} placeholder={`Search ${FOLDER_LABELS[view.folder].toLowerCase()}`} className="pl-9" />
              </form>
            )}
          </div>
          <Animated name="mail-list" value={`${view.folder}|${view.unread}|${view.page}|${view.q}`} className="min-h-0 flex-1 overflow-y-auto">
            {isDrafts && drafts.length > 0 && <DraftList drafts={drafts} selectedId={selectedId} />}
            {threads.rows.length > 0 && <GroupedThreads threads={threads.rows} view={view} selectedId={selectedId} />}
            {!threads.rows.length && !drafts.length && <p className="px-6 py-12 text-center text-sm text-muted-foreground">{empty}</p>}
          </Animated>
          {(pages > 1 || view.page > 1) && (
            <nav aria-label="Pages" className="flex items-center justify-between border-t p-2 text-sm">
              {view.page > 1 ? <Button asChild variant="ghost" size="sm"><Link href={mailHref({ ...view, page: Math.min(view.page - 1, pages) })}>Newer</Link></Button> : <span />}
              <span className="text-muted-foreground">Page {view.page} of {pages}</span>
              {view.page < pages ? <Button asChild variant="ghost" size="sm"><Link href={mailHref({ ...view, page: view.page + 1 })}>Older</Link></Button> : <span />}
            </nav>
          )}
        </section>
      </div>
      <Animated name="mail-pane" value={selectedId ?? (children ? "new" : "empty")} className={cn("min-h-0 min-w-0 lg:overflow-y-auto", !children && "max-lg:hidden")}>
        {children ?? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
            <Inbox className="size-10 stroke-1" aria-hidden />
            <p>Choose a conversation to read it here.</p>
          </div>
        )}
      </Animated>
    </div>
  );
}
