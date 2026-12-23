"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin, requireStaff } from "@/lib/auth/session";
import { friendlyError } from "@/lib/errors";
import { invalid, textValues, type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { announcementSchema } from "@/lib/validations";

const refresh = () => revalidatePath("/", "layout");

/** Saves the form, then submits or publishes it when that button was pressed. */
export async function saveAnnouncement(_state: FormState, form: FormData): Promise<FormState> {
  const intent = z.enum(["save", "submit", "publish"]).catch("save").parse(form.get("intent"));
  await (intent === "publish" ? requireAdmin() : requireStaff());
  const values = textValues(form, ["title", "content", "category"]);
  const input = announcementSchema.safeParse({ ...Object.fromEntries(form), recipient_ids: form.getAll("recipient_ids") });
  if (!input.success) return invalid(input.error, values);

  const db = await createClient();
  const saved = await db.rpc("save_announcement", {
    p_id: input.data.id, p_title: input.data.title, p_content: input.data.content, p_category: input.data.category,
    p_audience: input.data.audience, p_recipient_ids: input.data.audience === "selected_homeowners" ? input.data.recipient_ids : [],
  });
  if (saved.error) return { error: friendlyError(saved.error, "save announcement"), values };
  if (intent !== "save") {
    const { error } = await db.rpc(intent === "publish" ? "publish_announcement" : "submit_announcement", { p_id: saved.data });
    if (error) {
      refresh();
      // The text itself was saved; continue from the saved copy so a retry cannot duplicate it.
      console.error(`[${intent} announcement]`, error);
      redirect(`/admin/announcements/${saved.data}?done=failed`);
    }
  }
  refresh();
  redirect(intent === "save" ? `/admin/announcements/${saved.data}?done=saved` : `/admin/announcements?done=${intent}`);
}

export async function reviewAnnouncement(_state: FormState, form: FormData): Promise<FormState> {
  const input = z.object({
    id: z.uuid(),
    action: z.enum(["reject", "withdraw", "delete"]),
    reason: z.string().trim().max(2000, "Use 2,000 characters or fewer.").default(""),
  }).safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);
  const { id, action, reason } = input.data;
  await (action === "delete" ? requireStaff() : requireAdmin());
  if (action === "reject" && !reason) return { error: "Check the highlighted fields.", fieldErrors: { reason: ["Say what needs to change."] } };

  const db = await createClient();
  const { error } = action === "reject" ? await db.rpc("reject_announcement", { p_id: id, p_reason: reason })
    : await db.rpc(action === "withdraw" ? "withdraw_announcement" : "delete_announcement", { p_id: id });
  if (error) return { error: friendlyError(error, `${action} announcement`) };
  refresh();
  redirect(action === "withdraw" ? `/admin/announcements/${id}?done=withdraw` : `/admin/announcements?done=${action}`);
}
