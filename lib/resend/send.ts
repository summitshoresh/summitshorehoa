import "server-only";
import { Resend } from "resend";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_PER_ADDRESS_PER_DAY = 5;

export type EmailResult = "sent" | "failed" | "disabled" | "limited";
type Email = {
  template: "invitation" | "password_reset";
  /** Must come from a stored record, never from a request. */
  to: string;
  recipientId?: string;
  invitationId?: string;
  /** Unique per email, so a repeated send is impossible. */
  dedupeKey: string;
  content: { subject: string; text: string; html: string; attachments?: { filename: string; content: string; contentType: string; contentId: string }[] };
};

export const emailEnabled = () => Boolean(env().RESEND_API_KEY && env().EMAIL_FROM);

/** Internal. Call it through a function that looks the recipient up in the database. */
export async function sendSystemEmail({ template, to, recipientId, invitationId, dedupeKey, content }: Email): Promise<EmailResult> {
  const { RESEND_API_KEY, EMAIL_FROM } = env();
  if (!RESEND_API_KEY || !EMAIL_FROM) return "disabled";
  const db = createAdminClient();

  const recent = await db
    .from("email_delivery_logs")
    .select("id", { count: "exact", head: true })
    .eq("recipient_email", to)
    .eq("template", template)
    .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  if (recent.error) {
    console.error("[email] log unavailable", recent.error);
    return "failed";
  }
  if ((recent.count ?? 0) >= MAX_PER_ADDRESS_PER_DAY) return "limited";

  const log = await db
    .from("email_delivery_logs")
    .insert({ recipient_id: recipientId, invitation_id: invitationId, recipient_email: to, template, dedupe_key: dedupeKey })
    .select("id")
    .single();
  if (log.error) {
    console.error("[email] not logged, so not sent", log.error);
    return "failed";
  }

  let providerId: string | null = null;
  let failure: string | null = null;
  try {
    const { data, error } = await new Resend(RESEND_API_KEY).emails.send({ from: EMAIL_FROM, to, ...content }, { idempotencyKey: dedupeKey });
    providerId = data?.id ?? null;
    failure = error ? `${error.name}: ${error.message}` : null;
  } catch (error) {
    failure = error instanceof Error ? error.message : "Unknown error";
  }
  if (failure) console.error("[email] send failed", failure);
  const updated = await db
    .from("email_delivery_logs")
    .update({ status: failure ? "failed" : "sent", provider_message_id: providerId, error: failure?.slice(0, 500) ?? null })
    .eq("id", log.data.id);
  if (updated.error) console.error("[email] result not logged", updated.error);
  return failure ? "failed" : "sent";
}
