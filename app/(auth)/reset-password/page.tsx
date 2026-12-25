import type { Metadata } from "next";
import Link from "next/link";
import { NewPasswordForm } from "@/components/auth/forms";
import { AuthHeading } from "@/components/auth/heading";
import { findPasswordResetEmail } from "@/lib/resend/password-reset";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token_hash: token } = await searchParams;
  // The link is only used up when the form is submitted, so email scanners that
  // open it in advance do not break it.
  const email = typeof token === "string" && token ? await findPasswordResetEmail(token) : null;
  return (
    <>
      {typeof token === "string" && email ? (
        <>
          <AuthHeading title="Reset your password">Choose a new password for your account.</AuthHeading>
          <NewPasswordForm token={token} email={email} />
        </>
      ) : (
        <AuthHeading title="This link is not valid">It may be incomplete or have expired. Reset links work for one hour.</AuthHeading>
      )}
      <p className="text-center"><Link href="/forgot-password" className="rounded font-bold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">Request a new link</Link></p>
    </>
  );
}
