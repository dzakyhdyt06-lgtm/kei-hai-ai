'use server';

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createClient as createPlainClient } from "@supabase/supabase-js";

const MIN_PASSWORD = 8;

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  // Baru login pakai password: sesi ini langsung terbuka, tidak perlu PIN.
  await supabase.rpc("unlock_fresh_session");
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// Alamat situs saat ini, dipakai untuk link di email reset password.
async function siteOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  if (!email) redirect(`/forgot-password?error=${encodeURIComponent("Email wajib diisi.")}`);
  // Alur implicit: link di email langsung membawa sesi (#access_token), jadi tidak
  // bergantung pada cookie di browser yang meminta reset (beda dengan PKCE).
  const supabase = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const redirectTo = `${await siteOrigin()}/auth/confirm`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  // Hanya error teknis (mis. terlalu sering) yang ditampilkan; email yang tidak terdaftar tidak dibocorkan.
  if (error && error.status === 429) {
    redirect(`/forgot-password?error=${encodeURIComponent("Terlalu banyak permintaan. Tunggu beberapa menit lalu coba lagi.")}`);
  }
  redirect("/forgot-password?sent=1");
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") || "");
  const confirm = String(formData.get("confirm_password") || "");
  if (password.length < MIN_PASSWORD) {
    redirect(`/reset-password?error=${encodeURIComponent(`Password minimal ${MIN_PASSWORD} karakter.`)}`);
  }
  if (password !== confirm) redirect(`/reset-password?error=${encodeURIComponent("Konfirmasi password tidak sama.")}`);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/forgot-password?error=${encodeURIComponent("Sesi reset sudah habis. Minta link baru.")}`);
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect(`/reset-password?error=${encodeURIComponent(error.message)}`);
  redirect("/reset-password?done=1");
}
