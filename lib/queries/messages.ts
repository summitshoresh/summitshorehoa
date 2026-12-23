import "server-only";
import { z } from "zod";
import { formatDateTime } from "@/lib/format";
import { photoUrl } from "@/lib/images/photo-url";
import { FOLDERS, forwardBody, forwardSubject, type MailView } from "@/lib/mail";
import { createClient } from "@/lib/supabase/server";
import { unwrap } from "./unwrap";

export const THREADS_PER_PAGE = 25;

const viewSchema = z.object({
  folder: z.enum(FOLDERS).catch("inbox"),
  q: z.string().trim().max(100).catch(""),
  unread: z.literal("1").transform(() => true).catch(false),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export const parseMailView = (params: Record<string, string | string[] | undefined>): MailView => viewSchema.parse(params);

export async function listThreads({ folder, q, unread, page }: MailView, limit = THREADS_PER_PAGE) {
  const db = await createClient();
  const rows = unwrap(await db.rpc("mailbox_threads", {
    p_folder: folder, p_query: q, p_unread_only: unread, p_limit: limit, p_offset: (page - 1) * limit,
  }));
  return { rows, total: rows[0]?.total_count ?? 0 };
}
export type ThreadRow = Awaited<ReturnType<typeof listThreads>>["rows"][number];

export async function unreadThreadCount() {
  const db = await createClient();
  const { data, error } = await db.rpc("unread_thread_count");
  if (error) throw new Error(`Could not count unread messages: ${error.message}`);
  return data;
}

export async function memberDirectory() {
  const db = await createClient();
  return unwrap(await db.rpc("member_directory"));
}

export async function listDrafts() {
  const db = await createClient();
  const drafts = unwrap(await db.from("message_drafts").select("id, recipient_id, subject, body, updated_at").order("updated_at", { ascending: false }));
  if (!drafts.length) return [];
  const people = new Map((await memberDirectory()).map((person) => [person.id, person]));
  return drafts.map((draft) => {
    const person = draft.recipient_id ? people.get(draft.recipient_id) : undefined;
    return { ...draft, recipient_name: person?.full_name, recipient_photo: person && photoUrl(person.id, person.photo_id) };
  });
}

export async function draftCount() {
  const db = await createClient();
  const { count, error } = await db.from("message_drafts").select("id", { count: "exact", head: true });
  if (error) throw new Error(`Could not count drafts: ${error.message}`);
  return count ?? 0;
}

export async function getThread(id: string, show: number) {
  const db = await createClient();
  const [thread, messages] = await Promise.all([
    db.rpc("get_thread", { p_thread_id: id }),
    db.from("direct_messages")
      .select("id, sender_id, body, removed_at, created_at, attachments:message_attachments(id, file_name, mime_type, size_bytes)", { count: "exact" })
      .eq("thread_id", id).order("created_at", { ascending: false }).limit(show),
  ]);
  const details = unwrap(thread)[0];
  if (!details) return null;
  return { ...details, messages: unwrap(messages).reverse(), total: messages.count ?? 0 };
}

export type ComposeStart = {
  draftId?: string;
  recipientId?: string;
  subject: string;
  body: string;
  forwarded: { id: string; file_name: string }[];
};

/** What the compose window opens with: a saved draft, a forwarded message or nothing. */
export async function composeStart({ draft, forward, viewer }: { draft: unknown; forward: unknown; viewer: { id: string; full_name: string } }): Promise<ComposeStart> {
  const empty: ComposeStart = { subject: "", body: "", forwarded: [] };
  const db = await createClient();
  const id = z.uuid();
  if (id.safeParse(draft).success) {
    const { data, error } = await db.from("message_drafts").select("id, recipient_id, subject, body").eq("id", draft as string).maybeSingle();
    if (error) throw new Error(`Could not load draft: ${error.message}`);
    return data ? { draftId: data.id, recipientId: data.recipient_id ?? undefined, subject: data.subject, body: data.body, forwarded: [] } : empty;
  }
  if (id.safeParse(forward).success) {
    const { data, error } = await db.from("direct_messages")
      .select("thread_id, sender_id, body, created_at, attachments:message_attachments(id, file_name)")
      .eq("id", forward as string).is("removed_at", null).maybeSingle();
    if (error) throw new Error(`Could not load message: ${error.message}`);
    const thread = data && unwrap(await db.rpc("get_thread", { p_thread_id: data.thread_id }))[0];
    if (!data || !thread) return empty;
    return {
      subject: forwardSubject(thread.subject),
      body: forwardBody({
        from: data.sender_id === viewer.id ? viewer.full_name : thread.other_name,
        date: formatDateTime(data.created_at), subject: thread.subject, body: data.body,
      }),
      forwarded: data.attachments,
    };
  }
  return empty;
}

export async function openReports() {
  const db = await createClient();
  const reports = unwrap(await db.rpc("open_reports"));
  if (!reports.length) return [];
  const files = unwrap(await db.from("message_attachments").select("id, message_id, file_name, mime_type, size_bytes").in("message_id", reports.map((r) => r.message_id)));
  return reports.map((report) => ({ ...report, attachments: files.filter((file) => file.message_id === report.message_id) }));
}
