"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { contentMatches } from "@/lib/attachments/rules";
import { requireUser } from "@/lib/auth/session";
import { friendlyError } from "@/lib/errors";
import { invalid, textValues, type FormState } from "@/lib/form-state";
import { erasePhoto, storePhoto } from "@/lib/images/photo-storage";
import { createClient, createEphemeralClient } from "@/lib/supabase/server";
import { changePasswordSchema, profileSchema } from "@/lib/validations";

export async function updateProfile(_state: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireUser();
  const values = textValues(form, ["full_name"]);
  const input = profileSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error, values);
  const db = await createClient();
  const { error } = await db.from("profiles").update({ full_name: input.data.full_name }).eq("id", viewer.id);
  if (error) return { error: friendlyError(error, "update profile"), values };
  revalidatePath("/", "layout");
  return { success: "Your name was updated.", values: input.data };
}

const MAX_PHOTO_BYTES = 512 * 1024;

/** Receives the square the browser already cropped and shrank. */
export async function savePhoto(form: FormData): Promise<FormState> {
  const viewer = await requireUser();
  const file = form.get("photo");
  const invalidPhoto = { error: "This photo could not be used. Please choose another one." };
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_PHOTO_BYTES) return invalidPhoto;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!contentMatches("photo.jpg", bytes)) return invalidPhoto;

  const photoId = randomUUID();
  const failed = await storePhoto(viewer.id, photoId, bytes);
  if (failed) {
    console.error("[store photo]", failed);
    return { error: "Your photo could not be saved. Please try again." };
  }
  const db = await createClient();
  const { data: previous, error } = await db.rpc("set_profile_photo", { p_photo_id: photoId });
  if (error) {
    await erasePhoto(viewer.id, photoId);
    return { error: friendlyError(error, "save photo") };
  }
  if (previous) await erasePhoto(viewer.id, previous);
  revalidatePath("/", "layout");
  return { success: "Your photo was updated." };
}

export async function deletePhoto(): Promise<FormState> {
  const viewer = await requireUser();
  const db = await createClient();
  const { data: previous, error } = await db.rpc("set_profile_photo", { p_photo_id: null });
  if (error) return { error: friendlyError(error, "delete photo") };
  if (previous) await erasePhoto(viewer.id, previous);
  revalidatePath("/", "layout");
  return { success: "Your photo was deleted." };
}

export async function changePassword(_state: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireUser();
  const input = changePasswordSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid(input.error);

  // Someone at an unattended screen must not be able to take over the account.
  const check = createEphemeralClient();
  const verified = await check.auth.signInWithPassword({ email: viewer.email, password: input.data.current });
  if (verified.error) {
    return verified.error.code === "invalid_credentials"
      ? { error: "Check the highlighted fields.", fieldErrors: { current: ["Your current password is incorrect."] } }
      : { error: "Your password could not be checked. Wait a few minutes and try again." };
  }
  await check.auth.signOut({ scope: "local" });

  const db = await createClient();
  const { error } = await db.auth.updateUser({ password: input.data.password });
  if (error) return { error: error.code === "same_password" ? "Choose a password you are not already using." : "Your password could not be changed. Please try again." };
  await db.auth.signOut({ scope: "others" });
  return { success: "Your password was changed. Other devices have been signed out." };
}
