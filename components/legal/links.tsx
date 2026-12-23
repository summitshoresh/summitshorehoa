"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { PrivacyPolicy, UserAgreement } from "./documents";

const DOCUMENTS = { agreement: { title: "User agreement", Body: UserAgreement }, privacy: { title: "Privacy policy", Body: PrivacyPolicy } };

/** Opens the text over the form, so nothing typed there is lost. */
export function LegalDialog({ document }: { document: keyof typeof DOCUMENTS }) {
  const [open, setOpen] = useState(false);
  const { title, Body } = DOCUMENTS[document];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger type="button" className="rounded font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">{title}</DialogTrigger>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 bg-card p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-6 py-5">
          <DialogTitle className="text-left font-heading text-2xl">{title}</DialogTitle>
          <DialogDescription className="sr-only">Summit Shores HOA portal</DialogDescription>
        </DialogHeader>
        {/* Focusable, so the text can be scrolled with the keyboard. */}
        <div tabIndex={0} role="region" aria-label={title} className="overflow-y-auto px-6 py-5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"><Body /></div>
      </DialogContent>
    </Dialog>
  );
}
