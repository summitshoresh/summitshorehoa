import "server-only";
import { hashToken } from "@/lib/auth/tokens";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailEnabled, sendSystemEmail, type EmailResult } from "./send";
import { passwordResetEmail } from "./templates";

/** Matches otp_expiry in supabase/config.jsonc. */
const LINK_LIFETIME_MS = 60 * 60 * 1000;
const dedupeKey = (token: string) => `password_reset:${hashToken(token)}`;

/** The address a reset link was sent to, or null if the link is unknown or has expired. Does not use the link up. */
export async function findPasswordResetEmail(token: string): Promise<string | null> {
  const { data, error } = await createAdminClient()
    .from("email_delivery_logs")
    .select("recipient_email")
    .eq("dedupe_key", dedupeKey(token))
    .gte("created_at", new Date(Date.now() - LINK_LIFETIME_MS).toISOString())
    .maybeSingle();
  if (error) throw new Error(`Could not load password reset: ${error.message}`);
  return data?.recipient_email ?? null;
}

/**
 * Sends a reset link if the address belongs to an active member. Returns
 * nothing, so callers cannot reveal whether an account exists.
 */
export async function sendPasswordReset(requestedEmail: string): Promise<void> {
  if ((await deliver("email", requestedEmail)) === "disabled") console.error("[password reset] email is not configured");
}

/** Sends a reset link to one active member, or returns null if there is none. The caller must already have authorised a super admin. */
export const sendMemberPasswordReset = (memberId: string) => deliver("id", memberId);

async function deliver(column: "email" | "id", value: string): Promise<EmailResult | null> {
  if (!emailEnabled()) return "disabled";
  const db = createAdminClient();
  const { data: member, error } = await db.from("profiles").select("id, email, full_name").eq(column, value).eq("status", "active").maybeSingle();
  if (error) {
    console.error("[password reset] lookup failed", error);
    return "failed";
  }
  if (!member) return null;
  const link = await db.auth.admin.generateLink({ type: "recovery", email: member.email });
  if (link.error) {
    console.error("[password reset] link failed", link.error.code);
    return "failed";
  }
  const token = link.data.properties.hashed_token;
  return sendSystemEmail({
    template: "password_reset",
    to: member.email,
    recipientId: member.id,
    dedupeKey: dedupeKey(token),
    content: passwordResetEmail({ fullName: member.full_name, email: member.email, link: `${env().SITE_URL}/reset-password?token_hash=${encodeURIComponent(token)}` }),
  });
}
