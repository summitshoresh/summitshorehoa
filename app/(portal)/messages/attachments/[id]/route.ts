import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getViewer } from "@/lib/auth/session";
import { isImage } from "@/lib/attachments/rules";
import { downloadUrl } from "@/lib/attachments/storage";
import { createClient } from "@/lib/supabase/server";

/** Checks access on every request, then redirects to a link that lasts one minute. */
export async function GET(request: NextRequest, { params }: RouteContext<"/messages/attachments/[id]">) {
  const missing = () => new NextResponse("Not found", { status: 404 });
  const { id } = await params;
  if (!(await getViewer()) || !z.uuid().safeParse(id).success) return missing();
  const db = await createClient();
  const { data, error } = await db.from("message_attachments").select("storage_path, file_name, mime_type").eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load attachment: ${error.message}`);
  if (!data) return missing();
  const inline = request.nextUrl.searchParams.has("inline") && (isImage(data.mime_type) || data.mime_type === "application/pdf");
  const response = NextResponse.redirect(await downloadUrl(data.storage_path, inline ? false : data.file_name));
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
