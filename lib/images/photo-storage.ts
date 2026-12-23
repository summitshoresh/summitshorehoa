import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const bucket = () => createAdminClient().storage.from("profile-photos");
const path = (userId: string, photoId: string) => `${userId}/${photoId}`;

export async function storePhoto(userId: string, photoId: string, bytes: Uint8Array) {
  const { error } = await bucket().upload(path(userId, photoId), bytes, { contentType: "image/jpeg" });
  return error;
}
export async function readPhoto(userId: string, photoId: string) {
  const { data, error } = await bucket().download(path(userId, photoId));
  if (error) console.error("[read photo]", error);
  return data;
}
export async function erasePhoto(userId: string, photoId: string) {
  const { error } = await bucket().remove([path(userId, photoId)]);
  if (error) console.error("[erase photo]", error);
}
