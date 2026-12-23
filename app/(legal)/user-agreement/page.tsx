import type { Metadata } from "next";
import { UserAgreement } from "@/components/legal/documents";

export const metadata: Metadata = { title: "User agreement" };

export default function UserAgreementPage() {
  return (
    <>
      <h1 className="mb-4 text-4xl font-semibold tracking-tight">User agreement</h1>
      <UserAgreement />
    </>
  );
}
