import type { EventCategory } from "@/types/database";

/**
 * Event times are local to Summit Shores and carry no time zone, so they are
 * handled as plain text ("2027-01-05", "2027-01-05T18:30") and calculated in UTC.
 */
export type CalendarEvent = {
  id: string; title: string; description: string; location: string; category: EventCategory;
  starts_at: string; ends_at: string; all_day: boolean;
};
export const VIEWS = ["month", "week", "day", "list"] as const;
export type CalendarView = (typeof VIEWS)[number];

const DAY_MS = 86_400_000;
const parse = (value: string) => new Date(value.length === 10 ? `${value}T00:00:00Z` : `${value}:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);
export const isDay = (value: unknown): value is string =>
  typeof value === "string" && /^(19|20|21)\d\d-\d\d-\d\d$/.test(value) && !Number.isNaN(parse(value).getTime()) && toDay(parse(value)) === value;

export const dayOf = (value: string) => value.slice(0, 10);
export const timeOf = (value: string) => value.slice(11, 16);
export const addDays = (day: string, count: number) => toDay(new Date(parse(day).getTime() + count * DAY_MS));
export const daysBetween = (from: string, to: string) => Math.round((parse(dayOf(to)).getTime() - parse(dayOf(from)).getTime()) / DAY_MS);
export function addMonths(day: string, count: number) {
  const [year, month, date] = day.split("-").map(Number);
  const last = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
  return toDay(new Date(Date.UTC(year, month - 1 + count, Math.min(date, last))));
}
const startOfWeek = (day: string) => addDays(day, -parse(day).getUTCDay());

/** The days a view shows: whole weeks, from Sunday. */
export function daysIn(view: CalendarView, day: string): string[] {
  if (view === "day") return [day];
  if (view === "week") return Array.from({ length: 7 }, (_, index) => addDays(startOfWeek(day), index));
  const first = startOfWeek(`${day.slice(0, 7)}-01`);
  const lastOfMonth = addDays(addMonths(`${day.slice(0, 7)}-01`, 1), -1);
  const weeks = Math.ceil((daysBetween(first, lastOfMonth) + 1) / 7);
  return Array.from({ length: weeks * 7 }, (_, index) => addDays(first, index));
}

export function step(view: CalendarView, day: string, direction: 1 | -1) {
  return view === "day" ? addDays(day, direction) : view === "week" ? addDays(day, 7 * direction) : addMonths(day, direction);
}

/** An event that ends exactly at midnight does not spill into the next day. */
export function occursOn(event: CalendarEvent, day: string) {
  const start = dayOf(event.starts_at);
  const end = timeOf(event.ends_at) === "00:00" && dayOf(event.ends_at) > start ? addDays(dayOf(event.ends_at), -1) : dayOf(event.ends_at);
  return start <= day && day <= end;
}
export const spansDays = (event: CalendarEvent) => event.all_day || !occursOn(event, dayOf(event.starts_at)) || occursOn(event, addDays(dayOf(event.starts_at), 1));

export const format = (value: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(parse(value));
export const formatTime = (value: string) => format(value, { hour: "numeric", minute: "2-digit" });
export function formatWhen(event: Pick<CalendarEvent, "starts_at" | "ends_at" | "all_day">) {
  const long = { weekday: "long", month: "long", day: "numeric", year: "numeric" } as const;
  const sameDay = dayOf(event.starts_at) === dayOf(event.ends_at);
  const start = format(event.starts_at, long);
  if (event.all_day) return sameDay ? `${start}, all day` : `${start} to ${format(event.ends_at, long)}`;
  if (event.starts_at === event.ends_at) return `${start}, ${formatTime(event.starts_at)}`;
  return `${start}, ${formatTime(event.starts_at)} to ${sameDay ? "" : `${format(event.ends_at, long)}, `}${formatTime(event.ends_at)}`;
}
export function heading(view: CalendarView, day: string) {
  if (view === "day") return format(day, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  if (view !== "week") return format(day, { month: "long", year: "numeric" });
  const week = daysIn("week", day);
  return `${format(week[0], { month: "short", day: "numeric" })} to ${format(week[6], { month: "short", day: "numeric", year: "numeric" })}`;
}

const minutes = (value: string) => Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16));

/** Places a day's timed events side by side where they overlap. */
export function layoutDay(events: CalendarEvent[]) {
  const items = events
    .map((event) => ({ event, start: minutes(event.starts_at), end: Math.max(minutes(event.starts_at) + 30, dayOf(event.ends_at) > dayOf(event.starts_at) ? 1440 : minutes(event.ends_at)) }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const placed: ((typeof items)[number] & { lane: number; lanes: number })[] = [];
  let group: typeof placed = [];
  let laneEnds: number[] = [];
  const close = () => { for (const item of group) item.lanes = laneEnds.length; };
  for (const item of items) {
    if (laneEnds.every((end) => end <= item.start)) { close(); group = []; laneEnds = []; }
    const free = laneEnds.findIndex((end) => end <= item.start);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = item.end;
    const entry = { ...item, lane, lanes: 1 };
    group.push(entry);
    placed.push(entry);
  }
  close();
  return placed;
}
