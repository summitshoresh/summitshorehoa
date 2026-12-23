import type { Metadata } from "next";
import { MailFrame } from "@/components/messages/mail-frame";
import { requireUser } from "@/lib/auth/session";
import { parseMailView } from "@/lib/queries/messages";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage({ searchParams }: PageProps<"/messages">) {
  await requireUser();
  return <MailFrame view={parseMailView(await searchParams)} />;
}
