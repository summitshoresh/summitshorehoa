"use client";

import { Check, Copy } from "lucide-react";
import { useActionState, useState } from "react";
import { inviteMember, regenerateInvitation, revokeInvitation, setMemberStatus, updateMember } from "@/app/admin/homeowners/actions";
import { FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/form-state";
import { ROLE_LABELS } from "@/lib/labels";
import type { AccountStatus, UserRole } from "@/types/database";

type Property = { id: string; unit_number: string };

function InvitationLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false); // The field stays selectable for copying by hand.
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input readOnly value={link} aria-label="Invitation link" onFocus={(event) => event.target.select()} className="h-10 bg-card" />
        <Button type="button" size="lg" onClick={copy}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
      </div>
      <p className="text-sm text-muted-foreground">
        This link is shown only once. If you pass it on yourself, send it privately. It works once and expires in 7 days.
      </p>
    </div>
  );
}

function PropertyFields({ state, properties, defaultValue }: { state: FormState; properties: Property[]; defaultValue?: string }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <SelectField state={state} name="property_id" label="Unit" defaultValue={defaultValue ?? ""}
        options={[{ value: "", label: "Not assigned" }, ...properties.map((p) => ({ value: p.id, label: p.unit_number }))]} />
      <TextField state={state} name="new_unit" label="Or add a new unit" hint="Used instead of the list when filled in." />
    </div>
  );
}

export function InviteDialog({ properties, variant }: { properties: Property[]; variant?: "outline" }) {
  const [round, setRound] = useState(0);
  return (
    <Dialog>
      <DialogTrigger asChild><Button size="lg" variant={variant}>Invite a member</Button></DialogTrigger>
      {/* A stray click outside must not discard the form or the link, which is shown only once. */}
      <DialogContent onInteractOutside={(event) => event.preventDefault()} className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-xl">
        <InviteForm key={round} properties={properties} onAnother={() => setRound(round + 1)} />
      </DialogContent>
    </Dialog>
  );
}

function InviteForm({ properties, onAnother }: { properties: Property[]; onAnother: () => void }) {
  const [state, action] = useActionState(inviteMember, {});
  if (state.link) {
    return (
      <>
        <DialogHeader>
          <DialogTitle className="text-left font-heading text-2xl">Invitation created</DialogTitle>
          <DialogDescription className="text-left">{state.success}</DialogDescription>
        </DialogHeader>
        <InvitationLink link={state.link} />
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <DialogClose asChild><Button size="lg">Done</Button></DialogClose>
          <Button size="lg" variant="outline" onClick={onAnother}>Invite another</Button>
        </div>
      </>
    );
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-left font-heading text-2xl">Invite a member</DialogTitle>
        <DialogDescription className="text-left">They receive an email with a private link to create their password.</DialogDescription>
      </DialogHeader>
      <form action={action} noValidate className="space-y-5">
        <FormMessage state={state} />
        <TextField state={state} name="full_name" label="Full name" autoComplete="off" required />
        <TextField state={state} name="email" label="Email" hint="They will sign in with this address." type="email" autoComplete="off" required />
        <SelectField state={state} name="role" label="Role" defaultValue="homeowner"
          options={[{ value: "homeowner", label: ROLE_LABELS.homeowner }, { value: "board_member", label: ROLE_LABELS.board_member }]} />
        <PropertyFields state={state} properties={properties} />
        <SubmitButton>Send invitation</SubmitButton>
      </form>
    </>
  );
}

export function MemberForm({ member, properties }: {
  member: { id: string; full_name: string; role: UserRole; property_id: string | null };
  properties: Property[];
}) {
  const [state, action] = useActionState(updateMember, {});
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={member.id} />
      <TextField state={state} name="full_name" label="Full name" defaultValue={member.full_name} autoComplete="off" required />
      <SelectField state={state} name="role" label="Role" defaultValue={member.role} hint="An admin has full access to every record and setting."
        options={Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))} />
      <PropertyFields state={state} properties={properties} defaultValue={member.property_id ?? ""} />
      <SubmitButton>Save changes</SubmitButton>
    </form>
  );
}

export function StatusForm({ id, name, status }: { id: string; name: string; status: AccountStatus }) {
  const [state, action] = useActionState(setMemberStatus, {});
  const active = status === "active";
  const form = (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={active ? "deactivated" : "active"} />
      <SubmitButton variant={active ? "destructive" : "default"}>{active ? "Deactivate account" : "Reactivate account"}</SubmitButton>
    </form>
  );
  return (
    <div className="space-y-4">
      <FormMessage state={state} />
      {active ? (
        <Dialog>
          <DialogTrigger asChild><Button variant="outline" size="lg">Deactivate account</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Deactivate {name}?</DialogTitle>
              <DialogDescription>They lose access immediately. Their records are kept, open requests assigned to them become unassigned, and you can reactivate them later.</DialogDescription>
            </DialogHeader>
            {form}
          </DialogContent>
        </Dialog>
      ) : form}
    </div>
  );
}

export function InvitationActions({ id }: { id: string }) {
  const [renewed, renew] = useActionState(regenerateInvitation, {});
  const [revoked, revoke] = useActionState(revokeInvitation, {});
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <form action={renew}><input type="hidden" name="id" value={id} /><SubmitButton variant="outline" size="sm">Create new link</SubmitButton></form>
        <form action={revoke}><input type="hidden" name="id" value={id} /><SubmitButton variant="ghost" size="sm">Revoke</SubmitButton></form>
      </div>
      <FormMessage state={revoked.error ? revoked : renewed} />
      {renewed.link && <InvitationLink key={renewed.link} link={renewed.link} />}
    </div>
  );
}
