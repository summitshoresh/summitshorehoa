import type { Metadata } from "next";
import { z } from "zod";
import { Calendar } from "@/components/calendar/calendar";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/auth/session";
import { dayOf, isDay, VIEWS } from "@/lib/calendar";
import { localNow } from "@/lib/format";
import { isAdmin } from "@/lib/permissions";
import { eventsFor, findEvent } from "@/lib/queries/community";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const viewer = await requireUser();
  const params = await searchParams;
  const now = localNow();
  const opened = z.uuid().safeParse(params.event).success ? await findEvent(params.event as string) : null;
  const view = z.enum(VIEWS).catch("month").parse(params.view);
  const day = isDay(params.date) ? params.date : dayOf(opened?.starts_at ?? now);
  const canEdit = isAdmin(viewer.role);
  return (
    <>
      <PageHeader title="Community calendar" description={canEdit ? "Click a day to schedule an event, or drag an event to move it." : "Meetings, maintenance and community events."} />
      {/* The key opens the right event when a notification is clicked while already here. */}
      <Calendar key={opened?.id ?? "calendar"} events={await eventsFor(view, day)} view={view} day={day} now={now} canEdit={canEdit} opened={opened} />
    </>
  );
}
