import "server-only";
import { addDays, addMonths, type CalendarEvent, type CalendarView, daysIn } from "@/lib/calendar";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { AnnouncementCategory } from "@/types/database";
import { countOf, unwrap } from "./unwrap";

export const PER_PAGE = 15;
const range = (page: number) => [(page - 1) * PER_PAGE, page * PER_PAGE - 1] as const;

// ---------------------------------------------------------------- announcements

export async function publishedAnnouncements(category: AnnouncementCategory | undefined, page: number) {
  const db = await createClient();
  let query = db.from("announcements").select("id, title, content, category, published_at", { count: "exact" }).eq("status", "published");
  if (category) query = query.eq("category", category);
  const result = await query.order("published_at", { ascending: false }).range(...range(page));
  // Past the last page is an empty page, not a failure.
  if (result.error?.code === "PGRST103") return { rows: [], total: 0 };
  return { rows: unwrap(result), total: countOf(result) };
}

export async function publishedAnnouncement(id: string) {
  const db = await createClient();
  const { data, error } = await db.from("announcements").select("id, title, content, category, published_at").eq("id", id).eq("status", "published").maybeSingle();
  if (error) throw new Error(`Could not load announcement: ${error.message}`);
  return data;
}

export async function managedAnnouncements() {
  const db = await createClient();
  return unwrap(await db.from("announcements").select("id, title, category, audience, status, published_at, updated_at").order("updated_at", { ascending: false }).limit(200));
}

export async function managedAnnouncement(id: string) {
  const db = await createClient();
  const [announcement, recipients] = await Promise.all([
    db.from("announcements").select("id, title, content, category, audience, status, created_by, published_at, rejection_reason").eq("id", id).maybeSingle(),
    db.rpc("announcement_recipient_ids", { p_id: id }),
  ]);
  if (announcement.error) throw new Error(`Could not load announcement: ${announcement.error.message}`);
  return announcement.data && { ...announcement.data, recipientIds: unwrap(recipients) };
}
export type ManagedAnnouncement = NonNullable<Awaited<ReturnType<typeof managedAnnouncement>>>;

// ---------------------------------------------------------------- events

const EVENT = "id, title, description, location, category, starts_at, ends_at, all_day";
const LIMIT = 500;
const trim = (event: CalendarEvent): CalendarEvent => ({ ...event, starts_at: event.starts_at.slice(0, 16), ends_at: event.ends_at.slice(0, 16) });

/** The list shows the coming year; other views show exactly their own days. */
export async function eventsFor(view: CalendarView, day: string) {
  const days = daysIn(view, day);
  const [from, to] = view === "list" ? [`${day.slice(0, 7)}-01`, addMonths(day, 12)] : [days[0], addDays(days[days.length - 1], 1)];
  const db = await createClient();
  return unwrap(await db.from("events").select(EVENT).is("cancelled_at", null).lt("starts_at", to).gte("ends_at", from).order("starts_at").limit(LIMIT)).map(trim);
}

export async function upcomingEvents(now: string, limit: number) {
  const db = await createClient();
  return unwrap(await db.from("events").select(EVENT).is("cancelled_at", null).gte("ends_at", now).order("starts_at").limit(limit)).map(trim);
}

export async function findEvent(id: string) {
  const db = await createClient();
  const { data, error } = await db.from("events").select(EVENT).eq("id", id).is("cancelled_at", null).maybeSingle();
  if (error) throw new Error(`Could not load event: ${error.message}`);
  return data && trim(data);
}

// ---------------------------------------------------------------- notifications

export async function newNotificationCount() {
  const db = await createClient();
  const { data, error } = await db.rpc("new_notification_count");
  if (error) throw new Error(`Could not count notifications: ${error.message}`);
  return data;
}

export async function listNotifications(page: number, size = PER_PAGE) {
  const db = await createClient();
  const result = await db.from("notifications").select("id, type, title, body, link_path, read_at, created_at", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * size, page * size - 1);
  if (result.error?.code === "PGRST103") return { rows: [], total: 0 };
  return { rows: unwrap(result).map((row) => ({ ...row, when: formatDateTime(row.created_at) })), total: countOf(result) };
}
export type NotificationRow = Awaited<ReturnType<typeof listNotifications>>["rows"][number];
