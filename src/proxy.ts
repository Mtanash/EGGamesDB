import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { createServerClient } from "@supabase/ssr";
import { buildCsp, createNonce } from "./lib/security/csp";

const intlMiddleware = createMiddleware(routing);

const PROTECTED_PATHS = ["/submit", "/profile", "/dashboard", "/claim"];
const ADMIN_PATHS = ["/admin"];

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const configured = SUPABASE_URL.startsWith("https://") && SUPABASE_ANON_KEY.length > 20;

function withCsp(response: NextResponse, csp: string) {
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export async function proxy(incoming: NextRequest) {
  // A fresh nonce for every page. Next.js reads it from the request's CSP
  // header and puts it on its own scripts (see src/lib/security/csp.ts).
  const nonce = createNonce();
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(incoming.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const request = new NextRequest(incoming, { headers: requestHeaders });

  const pathname = request.nextUrl.pathname;
  const withoutLocale = pathname.replace(/^\/(en|ar)/, "") || "/";
  const isProtected = PROTECTED_PATHS.some((p) => withoutLocale.startsWith(p));
  const isAdmin = ADMIN_PATHS.some((p) => withoutLocale.startsWith(p));

  if ((isProtected || isAdmin) && configured) {
    let response = NextResponse.next({ request: { headers: requestHeaders } });

    const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          requestHeaders.set("cookie", request.cookies.toString());
          response = NextResponse.next({ request: { headers: requestHeaders } });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    });

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      const locale = pathname.split("/")[1] || "en";
      // Come back to this page after signing in (the login page validates it).
      const loginUrl = new URL(`/${locale}/login`, request.url);
      loginUrl.searchParams.set("next", `${withoutLocale}${request.nextUrl.search}`);
      return withCsp(NextResponse.redirect(loginUrl), csp);
    }

    if (isAdmin) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (!profile || !["admin", "super_admin"].includes(profile.role)) {
        const locale = pathname.split("/")[1] || "en";
        return withCsp(NextResponse.redirect(new URL(`/${locale}`, request.url)), csp);
      }
    }

    return withCsp(response, csp);
  }

  // next-intl copies the request headers (with the CSP and nonce) through.
  return withCsp(intlMiddleware(request), csp);
}

export const config = {
  matcher: ["/((?!_next|api|favicon|icon|apple-icon|public|.*\\..*).*)" ],
};

// Also export as default for compatibility
export default proxy;
