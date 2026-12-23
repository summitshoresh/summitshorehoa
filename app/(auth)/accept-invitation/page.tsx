import type { Metadata } from "next";
import { AcceptInvitationForm } from "@/components/auth/forms";
import { hashToken, isToken } from "@/lib/auth/tokens";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Create your password" };

async function findInvitation(token: unknown) {
  if (!isToken(token)) return null;
  const { data, error } = await createAdminClient()
    .from("user_invitations")
    .select("full_name, email")
    .eq("token_hash", hashToken(token))
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw new Error(`Could not load invitation: ${error.message}`);
  return data && { ...data, token };
}

export default async function AcceptInvitationPage({ searchParams }: PageProps<"/accept-invitation">) {
  const invitation = await findInvitation((await searchParams).token);
  if (!invitation) {
    return (
      <>
        <h1 className="text-3xl font-semibold tracking-tight">This invitation is not valid</h1>
        <p className="text-muted-foreground">It may have expired, been replaced or already been used. Ask the association for a new link.</p>
      </>
    );
  }
  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Welcome, {invitation.full_name}</h1>
        <p className="mt-1 text-muted-foreground">Create a password to open your account. You will be signed in right away.</p>
      </div>
      <AcceptInvitationForm token={invitation.token} email={invitation.email} />
    </>
  );
}
