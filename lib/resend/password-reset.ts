import "server-only";
import { hashToken } from "@/lib/auth/tokens";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailEnabled, sendSystemEmail } from "./send";
import { passwordResetEmail } from "./templates";

/**
 * Sends a reset link if the address belongs to an active member. Returns
 * nothing, so callers cannot reveal whether an account exists.
 */
export async function sendPasswordReset(requestedEmail: string): Promise<void> {
  if (!emailEnabled()) return console.error("[password reset] email is not configured");
  const db = createAdminClient();
  const { data: member, error } = await db.from("profiles").select("id, email, full_name").eq("email", requestedEmail).eq("status", "active").maybeSingle();
  if (error) return console.error("[password reset] lookup failed", error);
  if (!member) return;
  const link = await db.auth.admin.generateLink({ type: "recovery", email: member.email });
  if (link.error) return console.error("[password reset] link failed", link.error.code);
  const token = link.data.properties.hashed_token;
  await sendSystemEmail({
    template: "password_reset",
    to: member.email,
    recipientId: member.id,
    dedupeKey: `password_reset:${hashToken(token)}`,
    content: passwordResetEmail({ fullName: member.full_name, link: `${env().SITE_URL}/reset-password?token_hash=${encodeURIComponent(token)}` }),
  });
}
