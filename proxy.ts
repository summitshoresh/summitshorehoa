import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { LEGAL_PATHS } from "@/lib/legal";
import { sessionCookieOptions } from "@/lib/supabase/cookies";

const PUBLIC_PATHS = ["/login", "/forgot-password", "/reset-password", "/accept-invitation", "/api/keep-alive", ...Object.values(LEGAL_PATHS)];

/**
 * Refreshes the session and sends signed-out visitors to the login page.
 * This is a convenience: every page and action authorises itself, and RLS
 * protects the data.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(env().SUPABASE_URL, env().SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: sessionCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (items, headers) => {
        for (const { name, value } of items) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of items) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const { pathname, search } = request.nextUrl;

  if (!data && !PUBLIC_PATHS.includes(pathname)) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    const redirect = NextResponse.redirect(url);
    // Keep any cookie changes, such as clearing an expired session.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|icon.svg|apple-icon|icons/|manifest.webmanifest|sw.js|offline.html).*)"] };
