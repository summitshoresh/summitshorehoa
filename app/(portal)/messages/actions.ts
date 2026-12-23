"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { fileProblem, MAX_FILES } from "@/lib/attachments/rules";
import { copyForwarded, reserveUploads, verifyUploads, type Upload } from "@/lib/attachments/storage";
import { friendlyError } from "@/lib/errors";
import { safePath } from "@/lib/auth/safe-path";
import { invalid, type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";

const filesSchema = z.array(z.object({ name: z.string().min(1), size: z.number().int().nonnegative() })).min(1).max(MAX_FILES);
const body = z.string().trim().max(10_000, "Use 10,000 characters or fewer.");
const attachmentIds = z.array(z.uuid()).max(MAX_FILES);
const common = { body, attachmentIds, forwardedIds: attachmentIds, draftId: z.uuid().optional() };
const newThreadSchema = z.object({
  recipient_id: z.uuid("Choose who to write to."),
  subject: z.string().trim().min(1, "Enter a subject.").max(200, "Use 200 characters or fewer."),
  ...common,
});
const replySchema = z.object({ thread_id: z.uuid(), ...common });
const refresh = () => revalidatePath("/", "layout");

export async function prepareUploads(files: { name: string; size: number }[]): Promise<{ uploads: Upload[] } | { error: string }> {
  const viewer = await requireUser();
  const input = filesSchema.safeParse(files);
  if (!input.success) return { error: `You can attach up to ${MAX_FILES} files.` };
  const problem = input.data.map(fileProblem).find(Boolean);
  return problem ? { error: problem } : reserveUploads(viewer.id, input.data);
}

type Outgoing = {
  thread_id?: string; recipient_id?: string; subject?: string; body: string;
  attachmentIds: string[]; forwardedIds: string[]; draftId?: string;
};

/** Starts a thread, or replies when given a thread_id. */
export async function sendMessage(message: Outgoing): Promise<FormState & { threadId?: string }> {
  const viewer = await requireUser();
  const input = z.union([replySchema, newThreadSchema]).safeParse(message);
  if (!input.success) return invalid((message.thread_id ? replySchema : newThreadSchema).safeParse(message).error!);
  const { body: text, attachmentIds: ids, forwardedIds, draftId } = input.data;
  if (!text && !ids.length && !forwardedIds.length) return { error: "Write a message or attach a file." };
  if (ids.length + forwardedIds.length > MAX_FILES) return { error: `You can attach up to ${MAX_FILES} files.` };

  const problem = await verifyUploads(viewer.id, ids);
  if (problem) return { error: problem };
  const copied = await copyForwarded(viewer.id, forwardedIds);
  if ("error" in copied) return copied;

  const db = await createClient();
  const content = { p_body: text, p_attachment_ids: [...ids, ...copied.ids] };
  const { data, error } = "thread_id" in input.data
    ? await db.rpc("reply_to_thread", { p_thread_id: input.data.thread_id, ...content })
    : await db.rpc("start_thread", { p_recipient_id: input.data.recipient_id, p_subject: input.data.subject, ...content });
  if (error) return { error: friendlyError(error, "send message") };
  if (draftId) {
    const removed = await db.rpc("delete_draft", { p_id: draftId });
    if (removed.error) console.error("[delete sent draft]", removed.error);
  }
  refresh();
  return { threadId: "thread_id" in input.data ? input.data.thread_id : data };
}

const draftSchema = z.object({
  recipient_id: z.union([z.literal("").transform(() => null), z.uuid()]),
  subject: z.string().max(200),
  body: z.string().max(10_000),
});

/** Called while typing, so it does not refresh the page. */
export async function saveDraft(id: string | null, content: { recipient_id: string; subject: string; body: string }): Promise<{ id?: string; error?: string }> {
  await requireUser();
  const input = draftSchema.safeParse(content);
  if (!input.success || (id !== null && !z.uuid().safeParse(id).success)) return { error: "Draft not saved" };
  const db = await createClient();
  const { data, error } = await db.rpc("save_draft", { p_id: id, p_recipient_id: input.data.recipient_id, p_subject: input.data.subject, p_body: input.data.body });
  return error ? { error: friendlyError(error, "save draft") } : { id: data };
}

export async function deleteDraft(id: string) {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return;
  const db = await createClient();
  const { error } = await db.rpc("delete_draft", { p_id: id });
  if (error) throw new Error(`Could not delete draft: ${error.message}`);
  refresh();
}

/** Flag, archive, delete, restore or mark unread. Affects only the viewer's own copy. */
export async function changeThread(form: FormData) {
  await requireUser();
  const input = z.object({ thread_id: z.uuid(), change: z.enum(["flag", "unflag", "archive", "trash", "restore", "unread"]) }).parse(Object.fromEntries(form));
  const db = await createClient();
  const { error } = await db.rpc("change_thread", { p_thread_id: input.thread_id, p_change: input.change });
  if (error) throw new Error(`Could not update conversation: ${error.message}`);
  refresh();
  if (input.change === "flag" || input.change === "unflag") return;
  redirect(safePath(form.get("back")) ?? "/messages");
}

export async function markRead(threadId: string) {
  await requireUser();
  if (!z.uuid().safeParse(threadId).success) return;
  const db = await createClient();
  const { error } = await db.rpc("mark_thread_read", { p_thread_id: threadId });
  if (error) console.error("[mark read]", error);
  refresh();
}

export async function setBlock(_state: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  const input = z.object({ user_id: z.uuid(), blocked: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Unknown member." };
  const db = await createClient();
  const { error } = await db.rpc("set_member_block", { p_user_id: input.data.user_id, p_blocked: input.data.blocked === "true" });
  if (error) return { error: friendlyError(error, "set block") };
  refresh();
  return {};
}

export async function reportMessage(_state: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  const input = z.object({ message_id: z.uuid(), reason: z.string().trim().min(1, "Say what is wrong.").max(1000, "Use 1,000 characters or fewer.") })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const db = await createClient();
  const { error } = await db.rpc("report_message", { p_message_id: input.data.message_id, p_reason: input.data.reason });
  return error ? { error: friendlyError(error, "report message") } : { success: "Reported. An administrator will review this message." };
}
