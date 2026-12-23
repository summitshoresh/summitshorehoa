"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { friendlyError } from "@/lib/errors";
import type { FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";

export async function resolveReport(_state: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const input = z.object({ id: z.uuid(), decision: z.enum(["dismiss", "remove"]) }).safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Unknown report." };
  const db = await createClient();
  const { error } = await db.rpc("resolve_report", { p_id: input.data.id, p_remove: input.data.decision === "remove" });
  if (error) return { error: friendlyError(error, "resolve report") };
  revalidatePath("/", "layout");
  return {};
}
