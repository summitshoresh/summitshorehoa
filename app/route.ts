import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { homePath } from "@/lib/permissions";

/**
 * Sends each person to their own dashboard. A route rather than a page: React's
 * development timings crash on a page that redirects before it renders.
 */
export async function GET() {
  redirect(homePath((await requireUser()).role));
}
