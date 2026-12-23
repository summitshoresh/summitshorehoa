import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/forms";
import { FormMessage } from "@/components/form";
import { getViewer } from "@/lib/auth/session";
import { homePath } from "@/lib/permissions";

export const metadata: Metadata = { title: "Sign in" };

const REASONS: Record<string, string> = {
  "signed-out": "Please sign in to continue. If you just signed in, your account is not active; contact the association.",
  "password-changed": "Your password was changed. Sign in with the new one.",
  "account-created": "Your account is ready. Sign in to continue.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const viewer = await getViewer();
  if (viewer) redirect(homePath(viewer.role));
  const { next, reason } = await searchParams;
  const message = typeof reason === "string" ? REASONS[reason] : undefined;
  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-1 text-muted-foreground">Use the email address your invitation was issued to.</p>
      </div>
      {message && <FormMessage state={{ success: message }} />}
      <LoginForm next={typeof next === "string" ? next : undefined} />
      <Link href="/forgot-password" className="inline-block text-sm font-medium text-primary underline underline-offset-4">Forgot your password?</Link>
    </>
  );
}
