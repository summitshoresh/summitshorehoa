/**
 * The browser never needs the session, so scripts cannot read it.
 * All Supabase access happens on the server.
 */
export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;
