"use client";

import { useActionState, useState } from "react";
import { reviewAnnouncement, saveAnnouncement } from "@/app/admin/announcements/actions";
import { FormMessage, selectClass, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ANNOUNCEMENT_LABELS, ROLE_LABELS } from "@/lib/labels";
import type { ManagedAnnouncement } from "@/lib/queries/community";
import type { UserRole } from "@/types/database";

type Person = { id: string; full_name: string; role: UserRole };

export function AnnouncementForm({ announcement, people, canPublish }: { announcement?: ManagedAnnouncement; people: Person[]; canPublish: boolean }) {
  const [state, action] = useActionState(saveAnnouncement, {});
  const [audience, setAudience] = useState(announcement?.audience ?? "all_homeowners");
  const [chosen, setChosen] = useState(announcement?.recipientIds ?? []);
  const [filter, setFilter] = useState("");
  const selected = audience === "selected_homeowners";
  const recipientError = state.fieldErrors?.recipient_ids?.[0];
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={announcement?.id ?? ""} />
      <TextField state={state} name="title" label="Title" defaultValue={announcement?.title} maxLength={200} autoComplete="off" required />
      <SelectField state={state} name="category" label="Category" defaultValue={announcement?.category ?? "general"} options={Object.entries(ANNOUNCEMENT_LABELS).map(([value, label]) => ({ value, label }))} />
      <TextAreaField state={state} name="content" label="Message" defaultValue={announcement?.content} rows={12} required />
      <div className="space-y-2">
        <Label htmlFor="audience">Send to</Label>
        <input type="hidden" name="audience" value={audience} />
        <select id="audience" value={audience} onChange={(event) => setAudience(event.target.value as typeof audience)} className={selectClass}>
          <option value="all_homeowners">Everyone in the portal</option>
          <option value="selected_homeowners">Only people I choose</option>
        </select>
      </div>
      {selected && (
        <fieldset className="rounded-lg border bg-card">
          <legend className="sr-only">Recipients</legend>
          {chosen.map((id) => <input key={id} type="hidden" name="recipient_ids" value={id} />)}
          <div className="flex items-center gap-3 border-b p-3">
            <Input value={filter} onChange={(event) => setFilter(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} type="search" aria-label="Find people" placeholder="Find people" />
            <span className="shrink-0 text-sm text-muted-foreground">{chosen.length} chosen</span>
          </div>
          <ul className="max-h-60 overflow-y-auto p-2">
            {people.filter((person) => person.full_name.toLowerCase().includes(filter.trim().toLowerCase())).map((person) => (
              <li key={person.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded px-2 py-2 text-sm hover:bg-muted">
                  <input type="checkbox" checked={chosen.includes(person.id)} className="size-4 accent-primary"
                    onChange={(event) => setChosen(event.target.checked ? [...chosen, person.id] : chosen.filter((id) => id !== person.id))} />
                  <span className="min-w-0 truncate">{person.full_name}</span>
                  <span className="ml-auto shrink-0 text-muted-foreground">{ROLE_LABELS[person.role]}</span>
                </label>
              </li>
            ))}
          </ul>
          {recipientError && <p className="border-t px-3 py-2 text-sm text-destructive">{recipientError}</p>}
        </fieldset>
      )}
      {/* Saving comes first, so pressing Enter in a field can never publish. */}
      <div className="flex flex-wrap gap-3 border-t pt-5">
        <SubmitButton name="intent" value="save" variant="outline">Save draft</SubmitButton>
        {canPublish
          ? <SubmitButton name="intent" value="publish">{selected ? `Publish and notify ${chosen.length} ${chosen.length === 1 ? "person" : "people"}` : "Publish and notify everyone"}</SubmitButton>
          : <SubmitButton name="intent" value="submit">Submit for approval</SubmitButton>}
      </div>
    </form>
  );
}

const COPY = {
  reject: { open: "Ask for changes", title: "Ask for changes", description: "The author is notified and can edit and submit it again.", confirm: "Send back" },
  withdraw: { open: "Withdraw", title: "Withdraw this announcement?", description: "Members can no longer see it, and its notifications are removed. It becomes a draft again.", confirm: "Withdraw" },
  delete: { open: "Delete", title: "Delete this announcement?", description: "The draft is erased permanently.", confirm: "Delete" },
} as const;

export function ReviewButton({ id, action: kind }: { id: string; action: keyof typeof COPY }) {
  const [state, action] = useActionState(reviewAnnouncement, {});
  const copy = COPY[kind];
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline">{copy.open}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{copy.title}</DialogTitle><DialogDescription>{copy.description}</DialogDescription></DialogHeader>
        <form action={action} noValidate className="space-y-5">
          <FormMessage state={state} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="action" value={kind} />
          {kind === "reject" && <TextAreaField state={state} name="reason" label="What needs to change?" rows={4} />}
          <SubmitButton variant={kind === "reject" ? "default" : "destructive"}>{copy.confirm}</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
