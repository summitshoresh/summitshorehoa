"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { PASSWORD_MIN } from "@/lib/validations";
import { changePassword, updateProfile } from "./actions";

export function ProfileForm({ fullName }: { fullName: string }) {
  const [state, action] = useActionState(updateProfile, {});
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <TextField state={state} name="full_name" label="Full name" defaultValue={fullName} autoComplete="name" required />
      <SubmitButton>Save name</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, {});
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <TextField state={state} name="current" label="Current password" type="password" autoComplete="current-password" required />
      <TextField state={state} name="password" label="New password" hint={`At least ${PASSWORD_MIN} characters.`} type="password" autoComplete="new-password" required />
      <TextField state={state} name="confirm" label="Repeat new password" type="password" autoComplete="new-password" required />
      <SubmitButton>Change password</SubmitButton>
    </form>
  );
}
