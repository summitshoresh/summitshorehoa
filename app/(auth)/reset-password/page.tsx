import type { Metadata } from "next";
import Link from "next/link";
import { NewPasswordForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token_hash: token } = await searchParams;
  // The link is only used up when the form is submitted, so email scanners that
  // open it in advance do not break it.
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Choose a new password</h1>
      {typeof token === "string" && token ? (
        <NewPasswordForm token={token} />
      ) : (
        <p className="text-muted-foreground">This reset link is incomplete.</p>
      )}
      <Link href="/forgot-password" className="inline-block text-sm font-medium text-primary underline underline-offset-4">Request a new link</Link>
    </>
  );
}
