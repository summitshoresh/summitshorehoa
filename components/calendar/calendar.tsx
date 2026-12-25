"use client";

import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Animated } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  addDays, type CalendarEvent, type CalendarView, dayOf, daysBetween, daysIn, format, formatTime, heading, layoutDay, occursOn, spansDays, step, timeOf, VIEWS,
} from "@/lib/calendar";
import { EVENT_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { EventCategory } from "@/types/database";
import { CATEGORY_CHIP, CATEGORY_DOT } from "./colors";
import { type DialogState, EventDialog } from "./event-dialog";

const VIEW_LABELS: Record<CalendarView, string> = { month: "Month", week: "Week", day: "Day", list: "List" };
const HOUR = 48;
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
const href = (view: CalendarView, day: string) => `/calendar?view=${view}&date=${day}`;

type Props = { events: CalendarEvent[]; view: CalendarView; day: string; now: string; canEdit: boolean; opened: CalendarEvent | null };
type Handlers = { open: (event: CalendarEvent) => void; create?: (day: string, time?: string) => void; move?: (event: CalendarEvent, day: string) => void };

export function Calendar({ events, view, day, now, canEdit, opened }: Props) {
  const router = useRouter();
  const today = dayOf(now);
  const [dialog, setDialog] = useState<DialogState | null>(opened && { mode: "view", event: opened });
  const [query, setQuery] = useState("");
  const [hidden, setHidden] = useState<EventCategory[]>([]);
  const text = query.trim().toLowerCase();
  const shown = events.filter((event) => !hidden.includes(event.category) && (!text || `${event.title} ${event.location} ${event.description}`.toLowerCase().includes(text)));

  const handlers: Handlers = {
    open: (event) => setDialog({ mode: "view", event }),
    ...(canEdit && {
      create: (target: string, time = "18:00") => setDialog({
        mode: "edit", event: { starts_at: `${target}T${time}`, ends_at: time === "23:00" ? `${target}T23:59` : `${target}T${String(Number(time.slice(0, 2)) + 1).padStart(2, "0")}:00` },
      }),
      // Dropping opens the form with the new date, so nobody is notified by a slip of the mouse.
      move: (event: CalendarEvent, target: string) => {
        const shift = daysBetween(event.starts_at, target);
        if (!shift) return;
        setDialog({ mode: "edit", event: { ...event, starts_at: `${target}T${timeOf(event.starts_at)}`, ends_at: `${addDays(dayOf(event.ends_at), shift)}T${timeOf(event.ends_at)}` } });
      },
    }),
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline"><Link href={href(view, today)}>Today</Link></Button>
          <Button asChild variant="ghost" size="icon"><Link href={href(view, step(view, day, -1))} aria-label="Previous"><ChevronLeft className="size-5" /></Link></Button>
          <Button asChild variant="ghost" size="icon"><Link href={href(view, step(view, day, 1))} aria-label="Next"><ChevronRight className="size-5" /></Link></Button>
        </div>
        <h2 aria-live="polite" className="font-heading text-xl font-semibold sm:text-2xl">{view === "list" ? `From ${heading(view, day)}` : heading(view, day)}</h2>
        <nav aria-label="Calendar view" className="ml-auto flex rounded-md bg-secondary p-0.5 text-sm">
          {VIEWS.map((option) => (
            <Link key={option} href={href(option, day)} aria-current={option === view ? "true" : undefined} className={cn("rounded px-3 py-1.5 transition-colors", focus, option === view ? "bg-card font-medium shadow-xs" : "text-muted-foreground hover:text-foreground")}>{VIEW_LABELS[option]}</Link>
          ))}
        </nav>
        {canEdit && <Button onClick={() => handlers.create?.(view === "day" || day.slice(0, 7) !== today.slice(0, 7) ? day : today)}><Plus /> Schedule event</Button>}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" aria-hidden />
          <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search events" placeholder="Search events" className="bg-card pl-9" />
        </div>
        {(Object.keys(EVENT_LABELS) as EventCategory[]).map((category) => {
          const on = !hidden.includes(category);
          return (
            <button key={category} type="button" aria-pressed={on} onClick={() => setHidden(on ? [...hidden, category] : hidden.filter((item) => item !== category))}
              className={cn("flex min-h-9 items-center gap-2 rounded-full border bg-card px-3 text-sm hover:border-ring", focus, !on && "border-dashed bg-transparent text-muted-foreground line-through")}>
              <span className={cn("size-2.5 rounded-full", CATEGORY_DOT[category], !on && "opacity-30")} aria-hidden />{EVENT_LABELS[category]}
            </button>
          );
        })}
      </div>

      <Animated name="calendar" value={`${view}|${day}`}>
        {view === "month" && <MonthView events={shown} day={day} today={today} handlers={handlers} />}
        {(view === "week" || view === "day") && <TimeGrid key={`${view}${day}`} events={shown} days={daysIn(view, day)} now={now} handlers={handlers} />}
        {view === "list" && <Agenda events={shown} today={today} handlers={handlers} filtered={Boolean(text) || hidden.length > 0} />}
        {view === "month" && (
          <div className="mt-6 sm:hidden"><Agenda events={shown.filter((event) => event.starts_at.slice(0, 7) <= day.slice(0, 7) && event.ends_at.slice(0, 7) >= day.slice(0, 7))} today={today} handlers={handlers} filtered={Boolean(text) || hidden.length > 0} /></div>
        )}
      </Animated>
      <EventDialog state={dialog} canEdit={canEdit} onChange={(next) => {
        setDialog(next);
        // Drops ?event= so closing a linked event does not reopen it on refresh.
        if (!next && opened) router.replace(href(view, day), { scroll: false });
      }} />
    </>
  );
}

/** Lets a day accept a dragged event. */
function dropTarget(day: string, events: CalendarEvent[], move: Handlers["move"]) {
  if (!move) return {};
  return {
    onDragOver: (event: React.DragEvent) => { if (event.dataTransfer.types.includes("text/x-event")) event.preventDefault(); },
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      const dragged = events.find((item) => item.id === event.dataTransfer.getData("text/x-event"));
      if (dragged) move(dragged, day);
    },
  };
}

function Chip({ event, day, handlers }: { event: CalendarEvent; day: string; handlers: Handlers }) {
  const timed = !event.all_day && dayOf(event.starts_at) === day;
  return (
    <button type="button" title={event.title} draggable={Boolean(handlers.move)} onDragStart={(drag) => drag.dataTransfer.setData("text/x-event", event.id)}
      onClick={(click) => { click.stopPropagation(); handlers.open(event); }}
      className={cn("block w-full truncate rounded border-l-3 px-1.5 py-0.5 text-left text-xs hover:brightness-95", focus, CATEGORY_CHIP[event.category])}>
      {timed && <span className="tabular-nums">{formatTime(event.starts_at)} </span>}<span className="font-medium">{event.title}</span>
    </button>
  );
}

const MAX_CHIPS = 3;

function MonthView({ events, day, today, handlers }: { events: CalendarEvent[]; day: string; today: string; handlers: Handlers }) {
  const days = daysIn("month", day);
  return (
    <div className="overflow-hidden rounded-lg border bg-border">
      <div className="grid grid-cols-7 border-b bg-card text-center text-xs font-semibold text-muted-foreground" aria-hidden>
        {days.slice(0, 7).map((date) => <span key={date} className="py-2">{format(date, { weekday: "short" })}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-px">
        {days.map((date) => {
          const items = events.filter((event) => occursOn(event, date)).sort((a, b) => Number(spansDays(b)) - Number(spansDays(a)) || a.starts_at.localeCompare(b.starts_at));
          const visible = items.length > MAX_CHIPS ? items.slice(0, MAX_CHIPS - 1) : items;
          const label = `${format(date, { weekday: "long", month: "long", day: "numeric" })}, ${items.length} ${items.length === 1 ? "event" : "events"}`;
          const number = cn("flex size-7 items-center justify-center rounded-full text-sm tabular-nums", focus, date === today ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-accent");
          return (
            <div key={date} {...dropTarget(date, events, handlers.move)} onClick={() => handlers.create?.(date)}
              className={cn("min-h-16 min-w-0 bg-card p-1 sm:min-h-28 sm:p-1.5", date.slice(0, 7) !== day.slice(0, 7) && "bg-background text-muted-foreground", handlers.create && "cursor-pointer hover:bg-accent/50")}>
              {handlers.create
                ? <button type="button" aria-label={`Schedule an event on ${label}`} className={number} onClick={(click) => { click.stopPropagation(); handlers.create?.(date); }}>{Number(date.slice(8))}</button>
                : <Link href={href("day", date)} aria-label={label} className={number}>{Number(date.slice(8))}</Link>}
              <div className="mt-1 hidden space-y-1 sm:block">
                {visible.map((event) => <Chip key={event.id} event={event} day={date} handlers={handlers} />)}
                {items.length > visible.length && <Link href={href("day", date)} onClick={(click) => click.stopPropagation()} className={cn("block rounded px-1.5 text-xs font-medium text-muted-foreground hover:text-foreground", focus)}>{items.length - visible.length} more</Link>}
              </div>
              <div className="mt-1 flex flex-wrap justify-center gap-1 sm:hidden" aria-hidden>
                {items.slice(0, 4).map((event) => <span key={event.id} className={cn("size-1.5 rounded-full", CATEGORY_DOT[event.category])} />)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TimeGrid({ events, days, now, handlers }: { events: CalendarEvent[]; days: string[]; now: string; handlers: Handlers }) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo({ top: 6.75 * HOUR }); }, []);
  const today = dayOf(now);
  const columns = { gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(${days.length > 1 ? "6.5rem" : "0"}, 1fr))` };
  return (
    <div ref={scroller} className="relative max-h-[70dvh] overflow-auto rounded-lg border bg-card">
      <div className="sticky top-0 z-20 grid min-w-fit border-b bg-card" style={columns}>
        <span />
        {days.map((date) => (
          <div key={date} {...dropTarget(date, events, handlers.move)} className="min-w-0 space-y-1 border-l p-1.5">
            {days.length > 1 && <Link href={href("day", date)} className={cn("mx-auto block w-fit rounded px-2 text-center text-xs", focus, date === today ? "font-bold text-primary" : "text-muted-foreground")}>{format(date, { weekday: "short" })} {Number(date.slice(8))}</Link>}
            {events.filter((event) => spansDays(event) && occursOn(event, date)).map((event) => <Chip key={event.id} event={event} day={date} handlers={handlers} />)}
          </div>
        ))}
      </div>
      <div className="grid min-w-fit" style={columns}>
        <div aria-hidden>{Array.from({ length: 24 }, (_, hour) => <div key={hour} style={{ height: HOUR }} className="relative"><span className="absolute -top-2 right-2 text-xs text-muted-foreground">{hour > 0 && format(`${days[0]}T${String(hour).padStart(2, "0")}:00`, { hour: "numeric" })}</span></div>)}</div>
        {days.map((date) => (
          <div key={date} {...dropTarget(date, events, handlers.move)} className="relative border-l" style={{ height: 24 * HOUR, backgroundImage: `linear-gradient(to bottom, var(--border) 1px, transparent 1px)`, backgroundSize: `100% ${HOUR}px` }}
            onClick={(click) => handlers.create?.(date, `${String(Math.min(23, Math.floor((click.clientY - click.currentTarget.getBoundingClientRect().top) / HOUR))).padStart(2, "0")}:00`)}>
            {date === today && <div aria-hidden className="absolute inset-x-0 z-10 border-t-2 border-destructive" style={{ top: (Number(now.slice(11, 13)) + Number(now.slice(14, 16)) / 60) * HOUR }} />}
            {layoutDay(events.filter((event) => !spansDays(event) && occursOn(event, date))).map(({ event, start, end, lane, lanes }) => (
              <button key={event.id} type="button" draggable={Boolean(handlers.move)} onDragStart={(drag) => drag.dataTransfer.setData("text/x-event", event.id)}
                onClick={(click) => { click.stopPropagation(); handlers.open(event); }}
                style={{ top: (start / 60) * HOUR + 1, height: ((end - start) / 60) * HOUR - 2, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
                className={cn("absolute flex flex-col items-start overflow-hidden rounded border-l-3 px-1.5 py-0.5 text-left text-xs hover:brightness-95", focus, CATEGORY_CHIP[event.category])}>
                <span className="w-full truncate font-semibold">{event.title}</span><span className="w-full truncate">{formatTime(event.starts_at)}{event.location && `, ${event.location}`}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Agenda({ events, today, handlers, filtered }: { events: CalendarEvent[]; today: string; handlers: Handlers; filtered: boolean }) {
  if (!events.length) return <p className="rounded-lg border bg-card px-5 py-12 text-sm text-muted-foreground">{filtered ? "No events match your search or categories." : "No events are scheduled for this period."}</p>;
  return (
    <ul className="divide-y overflow-hidden rounded-lg border bg-card">
      {events.map((event) => (
        <li key={event.id}>
          <button type="button" onClick={() => handlers.open(event)} className={cn("flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-muted focus-visible:ring-inset", focus, dayOf(event.ends_at) < today && "opacity-60")}>
            <span className="w-12 shrink-0 text-center"><span className="block text-xs font-semibold text-muted-foreground">{format(event.starts_at, { month: "short" })}</span><span className="block font-heading text-2xl leading-tight font-semibold text-primary">{Number(event.starts_at.slice(8, 10))}</span></span>
            <span className={cn("w-1 self-stretch rounded-full", CATEGORY_DOT[event.category])} aria-hidden />
            <span className="min-w-0 text-sm">
              <span className="block font-semibold break-words">{event.title}</span>
              <span className="block break-words text-muted-foreground">{format(event.starts_at, { weekday: "long" })}, {event.all_day ? "all day" : formatTime(event.starts_at)}{event.location && `, ${event.location}`}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
