import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ADMIN_ROLES, homePath, STAFF_ROLES } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";

/** The verified, active user, or null. The role is read from the database on every request. */
export const getViewer = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, photo_id, created_at, property:properties(unit_number)")
    .eq("id", data.claims.sub)
    .maybeSingle();
  // An expired or revoked session is "signed out"; anything else is a real failure.
  if (error && error.code?.startsWith("PGRST3")) return null;
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  return profile;
});

export type Viewer = NonNullable<Awaited<ReturnType<typeof getViewer>>>;

export async function requireUser(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?reason=signed-out");
  return viewer;
}

export async function requireRole(roles: readonly UserRole[]): Promise<Viewer> {
  const viewer = await requireUser();
  if (!roles.includes(viewer.role)) redirect(homePath(viewer.role));
  return viewer;
}

export const requireStaff = () => requireRole(STAFF_ROLES);
export const requireAdmin = () => requireRole(ADMIN_ROLES);
