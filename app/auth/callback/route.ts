import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Tujuan link dari email Supabase (reset password). Menukar kode menjadi sesi login.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  // Satu-satunya email yang dikirim aplikasi adalah reset password, jadi default ke halaman ganti sandi.
  const nextParam = searchParams.get("next") ?? "/reset-password";
  // Hanya izinkan redirect ke path internal, bukan ke situs lain.
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";

  // Link dari template email (token_hash): bisa dibuka di browser/perangkat mana pun.
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(`${origin}${type === "recovery" ? "/reset-password" : next}`);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  const message = "Link tidak valid atau sudah kedaluwarsa. Minta link reset baru.";
  return NextResponse.redirect(`${origin}/forgot-password?error=${encodeURIComponent(message)}`);
}
