"use client";

import { CalendarDays, MapPin } from "lucide-react";
import { useState, useTransition } from "react";
import { cancelEvent, saveEvent } from "@/app/(portal)/calendar/actions";
import { FormMessage, SelectField, TextAreaField, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { type CalendarEvent, dayOf, formatWhen, timeOf } from "@/lib/calendar";
import type { FormState } from "@/lib/form-state";
import { EVENT_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { CATEGORY_DOT } from "./colors";

export type EventDraft = Partial<CalendarEvent> & Pick<CalendarEvent, "starts_at" | "ends_at">;
export type DialogState = { mode: "view"; event: CalendarEvent } | { mode: "edit"; event: EventDraft };

export function EventDialog({ state, canEdit, onChange }: { state: DialogState | null; canEdit: boolean; onChange: (state: DialogState | null) => void }) {
  return (
    <Dialog open={state !== null} onOpenChange={(open) => { if (!open) onChange(null); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-xl">
        {state?.mode === "view" && <EventDetails event={state.event} canEdit={canEdit} onEdit={() => onChange({ mode: "edit", event: state.event })} onClose={() => onChange(null)} />}
        {state?.mode === "edit" && <EventForm key={state.event.id ?? "new"} event={state.event} onClose={() => onChange(null)} />}
      </DialogContent>
    </Dialog>
  );
}

function EventDetails({ event, canEdit, onEdit, onClose }: { event: CalendarEvent; canEdit: boolean; onEdit: () => void; onClose: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const cancel = () => startTransition(async () => {
    const result = await cancelEvent(event.id).catch(() => ({ error: "The event could not be cancelled. Please try again." }));
    if (result.error) setError(result.error); else onClose();
  });
  return (
    <>
      <DialogHeader>
        <DialogDescription className="flex items-center gap-2"><span className={cn("size-2.5 rounded-full", CATEGORY_DOT[event.category])} aria-hidden />{EVENT_LABELS[event.category]}</DialogDescription>
        <DialogTitle className="text-left font-heading text-2xl break-words">{event.title}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3 text-sm">
        <p className="flex gap-3"><CalendarDays className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />{formatWhen(event)}</p>
        {event.location && <p className="flex gap-3 break-words"><MapPin className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />{event.location}</p>}
        {event.description && <p className="border-t pt-4 text-base leading-relaxed break-words whitespace-pre-wrap">{event.description}</p>}
      </div>
      {error && <FormMessage state={{ error }} />}
      {canEdit && (confirming ? (
        <div className="space-y-3 rounded-lg bg-muted p-4 text-sm">
          <p>Cancel this event? It is removed from the calendar, and members are notified if it has not happened yet.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" disabled={pending} onClick={cancel}>{pending ? "Please wait…" : "Yes, cancel it"}</Button>
            <Button variant="outline" disabled={pending} onClick={() => setConfirming(false)}>Keep it</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 border-t pt-4"><Button onClick={onEdit}>Edit event</Button><Button variant="outline" onClick={() => setConfirming(true)}>Cancel event</Button></div>
      ))}
    </>
  );
}

function EventForm({ event, onClose }: { event: EventDraft; onClose: () => void }) {
  const [state, setState] = useState<FormState>({});
  const [allDay, setAllDay] = useState(event.all_day ?? false);
  const [start, setStart] = useState(dayOf(event.starts_at));
  const [end, setEnd] = useState(dayOf(event.ends_at));
  const [pending, startTransition] = useTransition();
  const editing = Boolean(event.id);
  // An all-day event has no useful times to start from.
  const time = (value: string, fallback: string) => (event.all_day ? fallback : timeOf(value));

  function submit(submitted: React.FormEvent<HTMLFormElement>) {
    submitted.preventDefault();
    const form = new FormData(submitted.currentTarget);
    startTransition(async () => {
      const result = await saveEvent(form).catch(() => ({ error: "The event could not be saved. Please try again." }));
      if (result.error) setState(result); else onClose();
    });
  }
  const check = "flex cursor-pointer items-center gap-2.5 text-sm";
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-left font-heading text-2xl">{editing ? "Edit event" : "Schedule an event"}</DialogTitle>
        <DialogDescription className="text-left">{editing ? "Changes appear on every member's calendar." : "Members are notified when you add it, unless it is already over."}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormMessage state={state} />
        <input type="hidden" name="id" value={event.id ?? ""} />
        <TextField state={state} name="title" label="Title" defaultValue={event.title} maxLength={200} autoComplete="off" autoFocus />
        <label className={check}><input type="checkbox" name="all_day" checked={allDay} onChange={(change) => setAllDay(change.target.checked)} className="size-4 accent-primary" /> All day</label>
        <div className="grid grid-cols-2 gap-3">
          <TextField state={state} name="start_date" label="Starts" type="date" value={start} onChange={(change) => { setStart(change.target.value); if (end < change.target.value) setEnd(change.target.value); }} />
          {!allDay && <TextField state={state} name="start_time" label="Start time" type="time" defaultValue={time(event.starts_at, "18:00")} />}
          <TextField state={state} name="end_date" label="Ends" type="date" min={start} value={end} onChange={(change) => setEnd(change.target.value)} />
          {!allDay && <TextField state={state} name="end_time" label="End time" type="time" defaultValue={time(event.ends_at, "19:00")} />}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField state={state} name="category" label="Category" defaultValue={event.category ?? "meeting"} options={Object.entries(EVENT_LABELS).map(([value, label]) => ({ value, label }))} />
          <TextField state={state} name="location" label="Location" defaultValue={event.location} maxLength={200} autoComplete="off" />
        </div>
        <TextAreaField state={state} name="description" label="Details" defaultValue={event.description} rows={4} />
        {editing && <label className={check}><input type="checkbox" name="notify" defaultChecked className="size-4 accent-primary" /> Notify members about this change</label>}
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <Button type="submit" size="lg" disabled={pending}>{pending ? "Please wait…" : editing ? "Save changes" : "Schedule event"}</Button>
          <Button type="button" variant="ghost" size="lg" disabled={pending} onClick={onClose}>Close</Button>
        </div>
      </form>
    </>
  );
}
