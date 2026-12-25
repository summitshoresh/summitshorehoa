"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { createToken, hashToken } from "@/lib/auth/tokens";
import { env } from "@/lib/env";
import { friendlyError } from "@/lib/errors";
import { invalid, textValues, type FormState } from "@/lib/form-state";
import { erasePhoto } from "@/lib/images/photo-storage";
import { sendInvitationEmail } from "@/lib/resend/invitations";
import { sendMemberPasswordReset } from "@/lib/resend/password-reset";
import type { EmailResult } from "@/lib/resend/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { idSchema, invitationSchema, memberSchema, memberStatusSchema } from "@/lib/validations";

// Changes run with the administrator's own session. The database functions check
// the role again and write the audit entry.

const invitationLink = (token: string) => `${env().SITE_URL}/accept-invitation?token=${token}`;

const EMAIL_MESSAGES: Record<EmailResult, string> = {
  sent: "It was emailed to them.",
  failed: "The email could not be sent, so pass on the link yourself.",
  disabled: "Email is not set up, so pass on the link yourself.",
  limited: "This address has reached today's email limit, so pass on the link yourself.",
};

async function deliver(invitationId: string, token: string) {
  const link = invitationLink(token);
  const result = await sendInvitationEmail({ invitationId, tokenHash: hashToken(token), link });
  const local = result === "sent" && new URL(link).hostname === "localhost";
  return { link, note: EMAIL_MESSAGES[result] + (local ? " This link opens only on this computer. To invite someone else, use the public site." : "") };
}

const refresh = () => revalidatePath("/admin", "layout");

async function resolveProperty(db: Awaited<ReturnType<typeof createClient>>, input: { property_id: string | null; new_unit: string }) {
  if (!input.new_unit) return { id: input.property_id };
  const { data, error } = await db.rpc("create_property", { p_unit_number: input.new_unit });
  return error ? { error: friendlyError(error, "create property") } : { id: data };
}

export async function inviteMember(_state: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const values = textValues(form, ["full_name", "email", "role", "property_id", "new_unit"]);
  const input = invitationSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, values);

  const db = await createClient();
  const property = await resolveProperty(db, input.data);
  if (property.error !== undefined) return { error: property.error, fieldErrors: { new_unit: [property.error] }, values };

  const token = createToken();
  const { data: invitationId, error } = await db.rpc("create_invitation", {
    p_email: input.data.email,
    p_full_name: input.data.full_name,
    p_role: input.data.role,
    p_property_id: property.id,
    p_token_hash: hashToken(token),
  });
  refresh();
  if (error) {
    // A unit created above now exists, so select it rather than creating it again.
    return { error: friendlyError(error, "create invitation"), values: { ...values, property_id: property.id ?? "", new_unit: "" } };
  }
  const { link, note } = await deliver(invitationId, token);
  return { success: `Invitation created for ${input.data.full_name}. ${note}`, link };
}

export async function regenerateInvitation(_state: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const input = idSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Unknown invitation." };
  const token = createToken();
  const db = await createClient();
  const { error } = await db.rpc("regenerate_invitation", { p_id: input.data.id, p_token_hash: hashToken(token) });
  refresh();
  if (error) return { error: friendlyError(error, "regenerate invitation") };
  const { link, note } = await deliver(input.data.id, token);
  return { success: `New link created. The previous link no longer works. ${note}`, link };
}

export async function revokeInvitation(_state: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const input = idSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Unknown invitation." };
  const db = await createClient();
  const { error } = await db.rpc("revoke_invitation", { p_id: input.data.id });
  refresh();
  return error ? { error: friendlyError(error, "revoke invitation") } : { success: "Invitation revoked." };
}

export async function updateMember(_state: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const values = textValues(form, ["full_name", "role", "property_id", "new_unit"]);
  const input = memberSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, values);

  const db = await createClient();
  const property = await resolveProperty(db, input.data);
  if (property.error !== undefined) return { error: property.error, fieldErrors: { new_unit: [property.error] }, values };
  const { error } = await db.rpc("update_member", {
    p_id: input.data.id,
    p_full_name: input.data.full_name,
    p_role: input.data.role,
    p_property_id: property.id,
  });
  refresh();
  const saved = { ...values, property_id: property.id ?? "", new_unit: "" };
  return error ? { error: friendlyError(error, "update member"), values: saved } : { success: "Changes saved.", values: saved };
}

const RESET_ERRORS: Record<Exclude<EmailResult, "sent">, string> = {
  failed: "The email could not be sent. Please try again.",
  disabled: "Email is not set up, so the link could not be sent.",
  limited: "This address has reached today's limit of reset emails. Try again tomorrow.",
};

export async function sendMemberResetLink(_state: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const input = idSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Unknown account." };
  const result = await sendMemberPasswordReset(input.data.id);
  if (!result) return { error: "This account is not active or no longer exists." };
  return result === "sent" ? { success: "The reset link was emailed to them." } : { error: RESET_ERRORS[result] };
}

export async function deleteMember(_state: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const input = idSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Unknown account." };
  const db = await createClient();
  const { data: photoId, error } = await db.rpc("delete_member", { p_id: input.data.id });
  if (error) return { error: friendlyError(error, "delete member") };
  if (photoId) await erasePhoto(input.data.id, photoId);
  refresh();
  return { success: "Account deleted." };
}

export async function setMemberStatus(_state: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const input = memberStatusSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Unknown account." };
  const { id, status } = input.data;

  const db = await createClient();
  const { error } = await db.rpc("set_member_status", { p_id: id, p_status: status });
  if (error) return { error: friendlyError(error, "set member status") };
  refresh();

  // RLS already enforces the new status. The ban also stops new sign-ins.
  const ban = await createAdminClient().auth.admin.updateUserById(id, { ban_duration: status === "deactivated" ? "876000h" : "none" });
  if (ban.error) {
    console.error("[set member ban]", ban.error);
    return {
      error: status === "deactivated"
        ? "The account is deactivated and can no longer see any data, but blocking its sign-in failed."
        : "The account is active, but sign-in could not be re-enabled. Deactivate and reactivate it to try again.",
    };
  }
  return { success: status === "deactivated" ? "Account deactivated." : "Account reactivated." };
}
