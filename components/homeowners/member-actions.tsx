"use client";

import { KeyRound, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { deleteMember, sendMemberResetLink } from "@/app/admin/homeowners/actions";
import { FormMessage, SubmitButton } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type Member = { id: string; full_name: string; email: string };

/** Icon buttons for one row of the member list. Each asks before it acts. */
export function MemberActions({ member, active, self }: { member: Member; active: boolean; self: boolean }) {
  const resetLabel = active ? "Send reset link" : "Reactivate this account to send a reset link";
  const deleteLabel = self ? "You cannot delete your own account" : "Delete account";
  return (
    <div className="flex justify-end gap-1">
      <Dialog>
        {/* The title sits on a wrapper because disabled buttons do not show one. */}
        <span title={resetLabel}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" disabled={!active} aria-label={`${resetLabel}: ${member.full_name}`}><KeyRound aria-hidden /></Button>
          </DialogTrigger>
        </span>
        <DialogContent className="bg-card"><ResetLinkForm member={member} /></DialogContent>
      </Dialog>
      <Dialog>
        <span title={deleteLabel}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" disabled={self} aria-label={`${deleteLabel}: ${member.full_name}`} className="text-destructive hover:bg-destructive/10 hover:text-destructive"><Trash2 aria-hidden /></Button>
          </DialogTrigger>
        </span>
        <DialogContent className="bg-card"><DeleteForm member={member} active={active} /></DialogContent>
      </Dialog>
    </div>
  );
}

function ResetLinkForm({ member }: { member: Member }) {
  const [state, action] = useActionState(sendMemberResetLink, {});
  return (
    <>
      <DialogHeader>
        <DialogTitle>Send a reset link to {member.full_name}?</DialogTitle>
        <DialogDescription className="break-words">We will email {member.email} a link to choose a new password. It works for one hour. Their current password keeps working until they change it.</DialogDescription>
      </DialogHeader>
      <FormMessage state={state} />
      <DialogFooter>
        <DialogClose asChild><Button variant="outline" size="lg">{state.success ? "Done" : "Cancel"}</Button></DialogClose>
        {!state.success && <form action={action}><input type="hidden" name="id" value={member.id} /><SubmitButton className="w-full">Send reset link</SubmitButton></form>}
      </DialogFooter>
    </>
  );
}

function DeleteForm({ member, active }: { member: Member; active: boolean }) {
  // On success the row leaves the list, and this dialog with it.
  const [state, action] = useActionState(deleteMember, {});
  return (
    <>
      <DialogHeader>
        <DialogTitle>Delete {member.full_name}?</DialogTitle>
        <DialogDescription className="break-words">This permanently deletes the account of {member.email} and cannot be undone. Accounts with messages, requests or other records cannot be deleted{active ? ", only deactivated" : ""}.</DialogDescription>
      </DialogHeader>
      <FormMessage state={state} />
      <DialogFooter>
        <DialogClose asChild><Button variant="outline" size="lg">Cancel</Button></DialogClose>
        {state.error && active && <Button asChild variant="outline" size="lg"><Link href={`/admin/homeowners/${member.id}`}>Open account</Link></Button>}
        <form action={action}><input type="hidden" name="id" value={member.id} /><SubmitButton variant="destructive" className="w-full">Delete account</SubmitButton></form>
      </DialogFooter>
    </>
  );
}
