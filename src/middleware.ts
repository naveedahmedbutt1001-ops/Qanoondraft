import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/dashboard", "/my-documents", "/create", "/notifications", "/drafts", "/subscription", "/payments", "/profile", "/help", "/admin"];

/**
 * Refreshes the Supabase session cookie on every request and bounces
 * signed-out users away from the portal. Authorisation (admin role, active
 * subscription) is enforced again server-side in each page/route; middleware
 * is a convenience, not the security boundary.
 */
export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    },
  );
  const { data: { user } } = await supabase.auth.getUser();

  const path = req.nextUrl.pathname;
  if (!user && PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = {
  // Skip static assets and the payment webhook (raw body must be untouched).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|fonts/|api/webhooks/).*)"],
};
