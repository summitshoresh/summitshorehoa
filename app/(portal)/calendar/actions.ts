"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { friendlyError } from "@/lib/errors";
import { invalid, type FormState } from "@/lib/form-state";
import { localNow } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { eventSchema } from "@/lib/validations";

export async function saveEvent(form: FormData): Promise<FormState> {
  await requireAdmin();
  const input = eventSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { id, all_day, notify, start_date, start_time, end_date, end_time, ...text } = input.data;
  const starts = `${start_date}T${all_day ? "00:00" : start_time}`;
  const ends = `${end_date}T${all_day ? "23:59" : end_time}`;
  const db = await createClient();
  const { error } = await db.rpc("save_event", {
    p_id: id, p_title: text.title, p_description: text.description, p_location: text.location, p_category: text.category,
    p_starts_at: starts, p_ends_at: ends, p_all_day: all_day,
    // A new event always notifies, unless it is being recorded after it happened.
    p_notify: ends >= localNow() && (id === null || notify),
  });
  if (error) return { error: friendlyError(error, "save event") };
  revalidatePath("/", "layout");
  return { success: "saved" };
}

export async function cancelEvent(id: string): Promise<FormState> {
  await requireAdmin();
  if (!z.uuid().safeParse(id).success) return { error: "Unknown event." };
  const db = await createClient();
  const event = await db.from("events").select("ends_at").eq("id", id).maybeSingle();
  const { error } = await db.rpc("cancel_event", { p_id: id, p_notify: (event.data?.ends_at ?? "") >= localNow() });
  if (error) return { error: friendlyError(error, "cancel event") };
  revalidatePath("/", "layout");
  return { success: "cancelled" };
}
