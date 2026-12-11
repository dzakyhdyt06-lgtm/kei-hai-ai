'use server';

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const safeNext = (v: unknown) => {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/unlock") ? s : "/dashboard";
};

export type UnlockResult = { ok: true; next: string } | { ok: false; message: string; locked?: boolean };

export async function verifyPinAction(pin: string, next: string): Promise<UnlockResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("verify_pin", { p_pin: String(pin ?? "").slice(0, 6) });
  if (error) return { ok: false, message: "Gagal memeriksa PIN. Coba lagi." };
  const result = String(data);
  if (result === "ok" || result === "nopin") return { ok: true, next: safeNext(next) };
  if (result === "locked") {
    await supabase.auth.signOut();
    return { ok: false, locked: true, message: "PIN salah 5 kali. Masuk lagi pakai email dan password." };
  }
  const left = Number(result.split(":")[1] ?? 0);
  return { ok: false, message: `PIN salah. Sisa ${left} percobaan.` };
}

export async function forgotPinAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/login?error=${encodeURIComponent("Masuk pakai password, lalu buat PIN baru di Settings.")}`);
}

// ---------- Settings ----------
const back = (msg: string, ok = false) =>
  redirect(`/settings?${ok ? "pin_saved" : "pin_error"}=${encodeURIComponent(msg)}#pin`);

export async function savePinAction(formData: FormData) {
  const supabase = await createClient();
  const name = String(formData.get("display_name") ?? "").trim().slice(0, 40);
  const pin = String(formData.get("pin") ?? "");
  const confirm = String(formData.get("pin_confirm") ?? "");
  if (pin || confirm) {
    if (!/^[0-9]{4,6}$/.test(pin)) back("PIN harus 4 sampai 6 angka.");
    if (pin !== confirm) back("Ulangi PIN tidak sama.");
    const { error } = await supabase.rpc("set_pin", { p_pin: pin, p_name: name || null });
    if (error) back(error.message);
  } else {
    const { error } = await supabase.rpc("set_display_name", { p_name: name });
    if (error) back(error.message);
  }
  revalidatePath("/settings");
  back(pin ? "PIN tersimpan. Mulai sekarang cukup masukkan PIN saat membuka aplikasi." : "Nama sapaan tersimpan.", true);
}

export async function removePinAction() {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_pin");
  if (error) back(error.message);
  revalidatePath("/settings");
  back("PIN dihapus.", true);
}

export async function lockNowAction() {
  const supabase = await createClient();
  await supabase.rpc("lock_session");
  redirect("/unlock");
}
