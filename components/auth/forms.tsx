"use client";

import { Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { acceptInvitation, login, requestPasswordReset, resetPassword } from "@/app/(auth)/actions";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { LegalDialog } from "@/components/legal/links";
import { PASSWORD_MIN } from "@/lib/validations";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(login, {});
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <TextField state={state} name="email" label="Email" icon={Mail} type="email" placeholder="you@email.com" autoComplete="username" required />
      <TextField state={state} name="password" label="Password" icon={Lock} type="password" placeholder="Enter your password" autoComplete="current-password" required />
      <p className="text-right"><Link href="/forgot-password" className="rounded font-bold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">Forgot password?</Link></p>
      <SubmitButton className="w-full">Login</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, {});
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <TextField state={state} name="email" label="Email" icon={Mail} type="email" placeholder="you@email.com" autoComplete="username" required />
      <SubmitButton className="w-full">Send reset link</SubmitButton>
    </form>
  );
}

export function NewPasswordForm({ token, email }: { token: string; email: string }) {
  const [state, action] = useActionState(resetPassword, {});
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="token_hash" value={token} />
      {/* Shown for reference and for password managers. The server uses the account the link was made for. */}
      <TextField state={state} name="email" label="Email" icon={Mail} type="email" value={email} readOnly autoComplete="username" className="bg-muted" />
      <TextField state={state} name="password" label="New password" icon={Lock} hint={`At least ${PASSWORD_MIN} characters.`} type="password" autoComplete="new-password" required />
      <TextField state={state} name="confirm" label="Repeat new password" icon={Lock} type="password" autoComplete="new-password" required />
      <SubmitButton className="w-full">Change password</SubmitButton>
    </form>
  );
}

export function AcceptInvitationForm({ token, email }: { token: string; email: string }) {
  const [state, action] = useActionState(acceptInvitation, {});
  const error = state.fieldErrors?.agree?.[0];
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      {/* Shown for reference and for password managers. The server uses the invitation's own address. */}
      <TextField state={state} name="email" label="Email" icon={Mail} type="email" value={email} readOnly autoComplete="username" className="bg-muted" />
      <TextField state={state} name="password" label="Create a password" icon={Lock} hint={`At least ${PASSWORD_MIN} characters.`} type="password" autoComplete="new-password" required />
      <TextField state={state} name="confirm" label="Repeat your password" icon={Lock} type="password" autoComplete="new-password" required />
      <div>
        <div className="flex gap-3 text-sm leading-relaxed">
          <input id="agree" name="agree" type="checkbox" defaultChecked={state.values?.agree === "on"} required aria-labelledby="agree-text" aria-invalid={error ? true : undefined} aria-describedby={error ? "agree-error" : undefined} className="mt-1 size-4 shrink-0 accent-primary" />
          <p id="agree-text"><label htmlFor="agree">I have read and agree to the</label> <LegalDialog document="agreement" /> and <LegalDialog document="privacy" />.</p>
        </div>
        {error && <p id="agree-error" className="mt-2 text-sm text-destructive">{error}</p>}
      </div>
      <SubmitButton className="w-full">Create password and sign in</SubmitButton>
    </form>
  );
}
