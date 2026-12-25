"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { safePath } from "@/lib/auth/safe-path";
import { requireUser } from "@/lib/auth/session";
import { hashToken, isToken } from "@/lib/auth/tokens";
import { invalid, textValues, type FormState } from "@/lib/form-state";
import { TERMS_VERSION } from "@/lib/legal";
import { homePath } from "@/lib/permissions";
import { sendPasswordReset } from "@/lib/resend/password-reset";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, createEphemeralClient } from "@/lib/supabase/server";
import { acceptInvitationSchema, emailSchema, loginSchema, newPasswordSchema } from "@/lib/validations";

export async function login(_state: FormState, form: FormData): Promise<FormState> {
  const values = textValues(form, ["email"]);
  const input = loginSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error) {
    if (error.status === 429) return { error: "Too many attempts. Wait a few minutes and try again.", values };
    if (!error.status || error.status >= 500) return { error: "Sign-in is temporarily unavailable. Please try again.", values };
    // One message for every other case, so it does not reveal who has an account.
    return { error: "The email address or password is incorrect.", values };
  }
  const next = safePath(form.get("next"));
  // "/" is a route, which a form cannot redirect to; name the dashboard itself.
  redirect(next && next !== "/" ? next : homePath((await requireUser()).role));
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function requestPasswordReset(_state: FormState, form: FormData): Promise<FormState> {
  const values = textValues(form, ["email"]);
  const input = emailSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, values);

  // Runs after the reply, so neither its text nor its timing reveals who has an account.
  after(() => sendPasswordReset(input.data.email));
  return { success: "If an account exists for that address, a reset link is on its way. It can take a few minutes." };
}

export async function resetPassword(_state: FormState, form: FormData): Promise<FormState> {
  const input = newPasswordSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const token = form.get("token_hash");
  const expired = { error: "This reset link is invalid or has expired. Request a new one." };
  if (typeof token !== "string" || !token) return expired;

  // The recovery session never reaches the browser: it exists only for this request.
  const supabase = createEphemeralClient();
  const verified = await supabase.auth.verifyOtp({ type: "recovery", token_hash: token });
  if (verified.error) return expired;
  const updated = await supabase.auth.updateUser({ password: input.data.password });
  await supabase.auth.signOut({ scope: "global" });
  if (updated.error) {
    return {
      error: updated.error.code === "same_password"
        ? "That is already your password. Sign in with it, or request a new link to choose another."
        : "The password could not be changed. Request a new link and try again.",
    };
  }
  redirect("/login?reason=password-changed");
}

export async function acceptInvitation(_state: FormState, form: FormData): Promise<FormState> {
  const input = acceptInvitationSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, textValues(form, ["agree"]));
  const token = form.get("token");
  const unavailable = { error: "This invitation is no longer valid. Ask the association for a new link." };
  if (!isToken(token)) return unavailable;

  // The secret key is needed because the visitor has no account yet. The token
  // is their only authority, and email and role come from the invitation.
  const admin = createAdminClient();
  const claimed = await admin.rpc("claim_invitation", { p_token_hash: hashToken(token) });
  if (claimed.error) {
    console.error("[claim invitation]", claimed.error);
    return { error: "Something went wrong. Please try again." };
  }
  const invitation = claimed.data[0];
  if (!invitation) return unavailable;

  const { password } = input.data;
  const created = await admin.auth.admin.createUser({ email: invitation.email, password, email_confirm: true });
  if (created.error) {
    console.error("[create invited user]", created.error.code);
    await admin.rpc("release_invitation", { p_id: invitation.id });
    return created.error.code === "weak_password"
      ? { error: "Choose a stronger password.", fieldErrors: { password: [created.error.message] } }
      : { error: "Your account could not be created. Please contact the association." };
  }
  const completed = await admin.rpc("complete_invitation", { p_id: invitation.id, p_user_id: created.data.user.id, p_terms_version: TERMS_VERSION });
  if (completed.error) {
    console.error("[complete invitation]", completed.error);
    await admin.auth.admin.deleteUser(created.data.user.id);
    await admin.rpc("release_invitation", { p_id: invitation.id });
    return { error: "Your account could not be created. Please try again." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: invitation.email, password });
  redirect(error ? "/login?reason=account-created" : homePath((await requireUser()).role));
}
