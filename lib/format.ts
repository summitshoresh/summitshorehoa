import "server-only";
import { env } from "@/lib/env";

export const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: env().HOA_TIME_ZONE }).format(new Date(value));
export const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: env().HOA_TIME_ZONE }).format(new Date(value));

const dayKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: env().HOA_TIME_ZONE }).format(date);
/** Whole calendar days ago, in the association's time zone. */
function daysAgo(value: string) {
  return Math.round((Date.parse(dayKey(new Date())) - Date.parse(dayKey(new Date(value)))) / 86_400_000);
}
export function dayGroup(value: string) {
  const days = daysAgo(value);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "Earlier this week" : "Older";
}
/** Time for today, weekday for the past week, otherwise the date. */
export function formatListDate(value: string) {
  const days = daysAgo(value);
  const options: Intl.DateTimeFormatOptions = days <= 0 ? { timeStyle: "short" } : days < 7 ? { weekday: "short" }
    : days < 300 ? { month: "short", day: "numeric" } : { dateStyle: "medium" };
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: env().HOA_TIME_ZONE }).format(new Date(value));
}

/** The current wall-clock time at Summit Shores, as "2027-01-05T18:30". */
export function localNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: env().HOA_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date()).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
