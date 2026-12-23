"use client";

import { MailX, X } from "lucide-react";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { photoUrl } from "@/lib/images/photo-url";
import { ROLE_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/database";
import { Avatar } from "./avatar";

export type Recipient = { id: string; full_name: string; role: UserRole; photo_id: string | null };
const MAX_SHOWN = 8;

/** Finds a member as you type. Only people in the directory can be chosen: there is no address field. */
export function RecipientPicker({ people, value, onChange, error }: { people: Recipient[]; value: string; onChange: (id: string) => void; error?: string }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const chosen = people.find((person) => person.id === value);
  const matches = people.filter((person) => person.full_name.toLowerCase().includes(query.trim().toLowerCase()));
  // Someone is trying to write to an email address, which this portal never does.
  const outside = !chosen && query.includes("@");
  const shown = matches.slice(0, MAX_SHOWN);

  function choose(person: Recipient | undefined) {
    if (!person) return;
    onChange(person.id);
    setQuery("");
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (shown.length) setActive((active + (event.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (open) choose(shown[active]);
    } else if (event.key === "Escape") setOpen(false);
  }

  return (
    <div className="grid grid-cols-[4.5rem_1fr] items-start border-b px-4 py-2 sm:px-6">
      <Label htmlFor={id} className="flex h-9 items-center text-muted-foreground">To</Label>
      <div className="relative min-w-0">
        <input type="hidden" name="recipient_id" value={value} />
        {chosen ? (
          <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-secondary py-1 pr-1 pl-1 text-sm">
            <Avatar name={chosen.full_name} photo={photoUrl(chosen.id, chosen.photo_id)} className="size-7 text-[0.65rem]" />
            <span className="truncate">{chosen.full_name}{chosen.role !== "homeowner" && `, ${ROLE_LABELS[chosen.role]}`}</span>
            <button type="button" aria-label={`Remove ${chosen.full_name}`} onClick={() => onChange("")} className="rounded-full p-1.5 outline-none hover:bg-card focus-visible:ring-2 focus-visible:ring-ring"><X className="size-3.5" /></button>
          </span>
        ) : (
          <Input id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" autoComplete="off"
            aria-activedescendant={open && shown[active] ? `${id}-${active}` : undefined} aria-invalid={error ? true : undefined} aria-describedby={cn(error && `${id}-error`, outside && `${id}-outside`) || undefined}
            placeholder="Type a member's name" value={query} className="border-0 px-1 shadow-none focus-visible:ring-0"
            onChange={(event) => { setQuery(event.target.value); setActive(0); setOpen(true); }}
            onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKeyDown} />
        )}
        <div role="status">
          {outside && (
            <div id={`${id}-outside`} className="my-1 flex gap-3 rounded-lg bg-secondary p-4 text-sm">
              <MailX className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-semibold">This portal cannot send messages to email addresses</p>
                <p className="mt-1 text-muted-foreground">Messages here stay private between Summit Shores portal members. To write to a neighbor or the board, type their name instead.</p>
              </div>
            </div>
          )}
        </div>
        {error && !chosen && !outside && <p id={`${id}-error`} className="px-1 text-sm text-destructive">{error}</p>}
        {open && !chosen && !outside && (
          <div className="absolute top-full left-0 z-20 mt-1 w-full max-w-sm rounded-md border bg-popover p-1 shadow-md">
            <ul id={`${id}-list`} role="listbox" aria-label="Members">
              {shown.map((person, index) => (
                // Pressing the mouse must not blur the field before the click lands.
                <li key={person.id} id={`${id}-${index}`} role="option" aria-selected={index === active} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(person)} onMouseEnter={() => setActive(index)}
                  className={cn("flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 text-sm", index === active && "bg-accent")}>
                  <Avatar name={person.full_name} photo={photoUrl(person.id, person.photo_id)} className="size-8" />
                  <span className="min-w-0"><span className="block truncate font-medium">{person.full_name}</span><span className="block text-xs text-muted-foreground">{ROLE_LABELS[person.role]}</span></span>
                </li>
              ))}
            </ul>
            {!shown.length && <p className="px-2 py-3 text-sm text-muted-foreground">No member has that name.</p>}
            {matches.length > MAX_SHOWN && <p className="px-2 py-1.5 text-xs text-muted-foreground">Keep typing to narrow down {matches.length} members.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
