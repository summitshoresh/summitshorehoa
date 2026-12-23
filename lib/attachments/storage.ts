import "server-only";
import { randomUUID } from "node:crypto";
import { friendlyError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { contentMatches, mimeFor } from "./rules";

const BUCKET = "message-attachments";
const HEAD_BYTES = 512;
export type Upload = { id: string; url: string; contentType: string };

/**
 * Files go straight from the browser to private storage, because hosting limits
 * request sizes. Each upload uses a one-time link to one server-chosen path.
 */
export async function reserveUploads(userId: string, files: { name: string; size: number }[]): Promise<{ uploads: Upload[] } | { error: string }> {
  await removeAbandoned(userId);
  const db = await createClient();
  const storage = createAdminClient().storage.from(BUCKET);
  const uploads: Upload[] = [];
  for (const file of files) {
    const path = `${userId}/${randomUUID()}`;
    const contentType = mimeFor(file.name)!;
    const reserved = await db.rpc("reserve_attachment", { p_storage_path: path, p_file_name: file.name, p_mime_type: contentType, p_size_bytes: file.size });
    if (reserved.error) return { error: friendlyError(reserved.error, "reserve attachment") };
    const signed = await storage.createSignedUploadUrl(path);
    if (signed.error) {
      console.error("[signed upload]", signed.error);
      return { error: "The files could not be uploaded. Please try again." };
    }
    uploads.push({ id: reserved.data, url: signed.data.signedUrl, contentType });
  }
  return { uploads };
}

/** Inspects the stored bytes before a file may be attached. Returns an error message, or null. */
export async function verifyUploads(userId: string, ids: string[]): Promise<string | null> {
  if (!ids.length) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.from("message_attachments").select("id, storage_path, file_name, size_bytes")
    .in("id", ids).eq("uploaded_by", userId).is("message_id", null);
  if (error || data.length !== ids.length) return "One of the files is no longer available. Attach it again.";
  const problems = await Promise.all(data.map(async (file) => {
    const signed = await admin.storage.from(BUCKET).createSignedUrl(file.storage_path, 60);
    if (signed.error) return `${file.file_name} did not finish uploading. Attach it again.`;
    const response = await fetch(signed.data.signedUrl, { headers: { range: `bytes=0-${HEAD_BYTES - 1}` }, cache: "no-store" });
    if (!response.ok) return `${file.file_name} did not finish uploading. Attach it again.`;
    const head = new Uint8Array(await response.arrayBuffer());
    const total = Number(response.headers.get("content-range")?.split("/")[1] ?? head.length);
    if (total !== file.size_bytes || !contentMatches(file.file_name, head.subarray(0, HEAD_BYTES))) {
      return `${file.file_name} is not a valid file of that type.`;
    }
    const updated = await admin.from("message_attachments").update({ verified_at: new Date().toISOString() }).eq("id", file.id);
    return updated.error ? "The files could not be checked. Please try again." : null;
  }));
  return problems.find(Boolean) ?? null;
}

/** Copies files the member can already open, so a forwarded message owns its own files. */
export async function copyForwarded(userId: string, ids: string[]): Promise<{ ids: string[] } | { error: string }> {
  if (!ids.length) return { ids: [] };
  const db = await createClient();
  const { data, error } = await db.from("message_attachments").select("storage_path, file_name, mime_type, size_bytes").in("id", ids);
  if (error || data.length !== new Set(ids).size) return { error: "One of the forwarded files is no longer available." };
  const admin = createAdminClient();
  const copied: string[] = [];
  for (const file of data) {
    const path = `${userId}/${randomUUID()}`;
    const reserved = await db.rpc("reserve_attachment", { p_storage_path: path, p_file_name: file.file_name, p_mime_type: file.mime_type, p_size_bytes: file.size_bytes });
    if (reserved.error) return { error: friendlyError(reserved.error, "reserve forwarded file") };
    const copy = await admin.storage.from(BUCKET).copy(file.storage_path, path);
    // The original was already checked when it was first sent.
    const verified = copy.error ?? (await admin.from("message_attachments").update({ verified_at: new Date().toISOString() }).eq("id", reserved.data)).error;
    if (verified) {
      console.error("[forward file]", verified);
      return { error: "The forwarded files could not be copied. Please try again." };
    }
    copied.push(reserved.data);
  }
  return { ids: copied };
}

/** A one-minute link. The caller must first have read the row under the member's own RLS. */
export async function downloadUrl(path: string, downloadAs: string | false) {
  const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUrl(path, 60, { download: downloadAs });
  if (error) throw new Error(`Could not sign download: ${error.message}`);
  return data.signedUrl;
}

/** Files chosen but never sent are deleted the next time their owner uploads. */
async function removeAbandoned(userId: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("message_attachments").select("id, storage_path").eq("uploaded_by", userId).is("message_id", null)
    .lt("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()).limit(50);
  if (!data?.length) return;
  const removed = await admin.storage.from(BUCKET).remove(data.map((file) => file.storage_path));
  if (!removed.error) await admin.from("message_attachments").delete().in("id", data.map((file) => file.id)).is("message_id", null);
}
