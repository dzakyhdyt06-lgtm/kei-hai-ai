import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Tujuan link dari email Supabase (reset password). Menukar kode menjadi sesi login.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "/dashboard";
  // Hanya izinkan redirect ke path internal, bukan ke situs lain.
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  const message = "Link tidak valid atau sudah kedaluwarsa. Minta link reset baru.";
  return NextResponse.redirect(`${origin}/forgot-password?error=${encodeURIComponent(message)}`);
}
