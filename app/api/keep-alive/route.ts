import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Called by the schedule in vercel.json. Supabase pauses free projects that get
 * too few database requests in a week, so this makes a few small ones.
 * It is public, so it changes nothing and returns no data.
 */
export async function GET() {
  const db = createAdminClient();
  for (const table of ["properties", "profiles", "announcements"] as const) {
    const { error } = await db.from(table).select("id").limit(1);
    if (error) {
      console.error("[keep alive]", error);
      return Response.json({ ok: false }, { status: 503 });
    }
  }
  return Response.json({ ok: true });
}
