import type { Metadata } from "next";
import { PrivacyPolicy } from "@/components/legal/documents";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPolicyPage() {
  return (
    <>
      <h1 className="mb-4 text-4xl font-semibold tracking-tight">Privacy policy</h1>
      <PrivacyPolicy />
    </>
  );
}
