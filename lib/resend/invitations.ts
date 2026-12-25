import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailEnabled, sendSystemEmail, type EmailResult } from "./send";
import { invitationEmail } from "./templates";

/**
 * Emails an invitation link. Takes an invitation, never an address: the
 * recipient is always read from the database. The caller must already have
 * authorised a super admin.
 */
export async function sendInvitationEmail(input: { invitationId: string; tokenHash: string; link: string; president?: boolean }): Promise<EmailResult> {
  if (!emailEnabled()) return "disabled";
  const { data, error } = await createAdminClient()
    .from("user_invitations")
    .select("email, full_name")
    .eq("id", input.invitationId)
    .eq("token_hash", input.tokenHash)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .maybeSingle();
  if (error || !data) {
    console.error("[invitation email] invitation unavailable", error);
    return "failed";
  }
  return sendSystemEmail({
    template: "invitation",
    to: data.email,
    invitationId: input.invitationId,
    dedupeKey: `invitation:${input.tokenHash}`,
    content: invitationEmail({ fullName: data.full_name, email: data.email, link: input.link, president: input.president }),
  });
}
