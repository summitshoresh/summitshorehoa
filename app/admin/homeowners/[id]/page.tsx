import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ConversationPanel } from "@/components/dashboard/panels";
import { MemberForm, StatusForm } from "@/components/homeowners/member-forms";
import { PageHeader } from "@/components/layout/page-header";
import { Details, Section } from "@/components/section";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { getMember, listProperties } from "@/lib/queries/members";

export const metadata: Metadata = { title: "Member" };

export default async function MemberPage({ params }: PageProps<"/admin/homeowners/[id]">) {
  const viewer = await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [member, properties] = await Promise.all([getMember(id), listProperties()]);
  if (!member) notFound();
  return (
    <>
      <PageHeader title={member.full_name} description={member.status === "active" ? "Active account" : "Deactivated account"} />
      <Section title="Account">
        <Details items={[
          ["Email", member.email],
          ["Registered", formatDate(member.created_at)],
          ["Email ownership", member.email_verified_at ? "Verified" : "Not verified"],
          ["User agreement", member.terms_accepted_at ? `Accepted ${formatDate(member.terms_accepted_at)}` : "Not recorded"],
        ]} />
      </Section>
      <Section title="Details"><MemberForm member={member} properties={properties} /></Section>
      <Section title="Communication history" description={`${member.conversationCount} in total. The 20 most recent are shown.`}>
        <ConversationPanel title="Requests" empty="This member has not submitted any requests." items={member.conversations} />
      </Section>
      {member.id !== viewer.id && (
        <Section title="Access" description="Deactivated members cannot sign in or see any data.">
          <StatusForm id={member.id} name={member.full_name} status={member.status} />
        </Section>
      )}
    </>
  );
}
