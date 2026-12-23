"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { listNotifications, type NotificationRow } from "@/lib/queries/community";
import { createClient } from "@/lib/supabase/server";

const BELL_SIZE = 10;

/** Loads the latest notifications and resets the bell's counter. */
export async function openBell(): Promise<NotificationRow[]> {
  await requireUser();
  const db = await createClient();
  // Reset first: anything arriving while the list loads still counts as new next time.
  const { error } = await db.rpc("mark_notifications_seen");
  if (error) throw new Error(`Could not reset the counter: ${error.message}`);
  const { rows } = await listNotifications(1, BELL_SIZE);
  revalidatePath("/", "layout");
  return rows;
}

export async function markNotificationsRead(id: string | null) {
  await requireUser();
  if (id !== null && !z.uuid().safeParse(id).success) return;
  const db = await createClient();
  const { error } = await db.rpc("mark_notifications_read", { p_id: id });
  if (error) console.error("[mark notifications read]", error);
  revalidatePath("/", "layout");
}
