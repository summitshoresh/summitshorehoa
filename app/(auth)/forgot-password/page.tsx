import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/forms";
import { AuthHeading } from "@/components/auth/heading";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Forgot your password?">Enter your email address and we will send you a link to reset it.</AuthHeading>
      <ForgotPasswordForm />
      <p className="text-center"><Link href="/login" className="rounded font-bold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">Back to log in</Link></p>
    </>
  );
}
