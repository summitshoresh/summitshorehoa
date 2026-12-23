import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getViewer } from "@/lib/auth/session";
import { readPhoto } from "@/lib/images/photo-storage";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ id: z.uuid(), photo: z.uuid() });

/** Serves a member's current photo to signed-in, active members only. */
export async function GET(_request: NextRequest, { params }: RouteContext<"/members/[id]/photo/[photo]">) {
  const missing = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const input = paramsSchema.safeParse(await params);
  if (!input.success || !(await getViewer())) return missing();
  const { id, photo } = input.data;
  const db = await createClient();
  const { data: current, error } = await db.rpc("is_current_photo", { p_user_id: id, p_photo_id: photo });
  if (error) throw new Error(`Could not check photo: ${error.message}`);
  const file = current && (await readPhoto(id, photo));
  if (!file) return missing();
  return new NextResponse(file, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" } });
}
