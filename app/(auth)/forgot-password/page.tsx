import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Reset your password</h1>
        <p className="mt-1 text-muted-foreground">We will send a link to the email address on your account.</p>
      </div>
      <ForgotPasswordForm />
      <Link href="/login" className="inline-block text-sm font-medium text-primary underline underline-offset-4">Back to sign in</Link>
    </>
  );
}
