import { createServerClient, type CookieOptions } from "@supabase/ssr";

type CookieToSet = { name: string; value: string; options: CookieOptions };
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // getClaims memverifikasi token secara lokal (kunci asimetris) dan me-refresh sesi bila perlu,
  // tanpa bolak-balik ke server Auth di setiap halaman.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null;
  const path = request.nextUrl.pathname;
  // Halaman yang boleh dibuka tanpa login. /auth/callback menerima link dari email Supabase.
  const isAuthRoute = path === "/login" || path === "/forgot-password";
  const isPublic = isAuthRoute || path === "/" || path.startsWith("/auth/callback") || path === "/auth/confirm";

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if (user && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Kunci PIN: sudah login tapi sesi ini belum dibuka dengan PIN -> ke /unlock.
  if (user && !isPublic) {
    const isUnlockPage = path === "/unlock";
    const { data, error } = await supabase.rpc("pin_status");
    const status = (error ? null : data) as { has_pin?: boolean; unlocked?: boolean } | null;
    const locked = Boolean(status?.has_pin && !status.unlocked);
    if (locked && !isUnlockPage) {
      if (path.startsWith("/api/")) return NextResponse.json({ error: "Aplikasi terkunci. Masukkan PIN dulu." }, { status: 401 });
      const url = request.nextUrl.clone();
      url.pathname = "/unlock";
      url.search = request.method === "GET" && path !== "/" ? `?next=${encodeURIComponent(path + request.nextUrl.search)}` : "";
      return NextResponse.redirect(url, 303);
    }
    if (!locked && isUnlockPage && status?.has_pin) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|.*\\.(?:png|svg|ico)$).*)"],
};
