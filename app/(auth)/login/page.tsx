import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/forms";
import { AuthHeading } from "@/components/auth/heading";
import { FormMessage } from "@/components/form";
import { getViewer } from "@/lib/auth/session";
import { homePath } from "@/lib/permissions";

export const metadata: Metadata = { title: "Log in" };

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
      <AuthHeading title="Log in" />
      {message && <FormMessage state={{ success: message }} />}
      <LoginForm next={typeof next === "string" ? next : undefined} />
    </>
  );
}
