import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { canAccess, isProtectedPath, type Role } from "@/lib/auth/roles";

type CookieToSet = {
  name: string;
  value: string;
  options?: CookieOptions;
};

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list: CookieToSet[]) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const { pathname } = request.nextUrl;
  const needsProfile = isProtectedPath(pathname) || pathname === "/login";

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let role: Role | null = null;
  if (user && needsProfile) {
    const { data } = await supabase
      .from("profiles")
      .select("role,is_active")
      .eq("id", user.id)
      .maybeSingle();
    role = data?.is_active ? (data.role as Role) : null;
  }

  const redirectTo = (path: string, params: Record<string, string> = {}) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = new URLSearchParams(params).toString();
    const res = NextResponse.redirect(url);
    response.cookies.getAll().forEach(({ name, value }) => {
      res.cookies.set(name, value);
    });
    return res;
  };

  if (isProtectedPath(pathname)) {
    if (!user) return redirectTo("/login", { next: pathname });
    if (!role) return redirectTo("/login", { error: "nonaktif" });
    if (!canAccess(role, pathname)) return redirectTo("/dashboard", { denied: "1" });
  }
  if (pathname === "/login" && role) return redirectTo("/dashboard");

  return response;
}