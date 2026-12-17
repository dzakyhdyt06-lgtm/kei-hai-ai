import Link from "next/link";
import { redirect } from "next/navigation";
import { KeyRound, BrainCircuit, HardDrive, Smartphone, LockKeyhole } from "lucide-react";
import { lockNowAction, removePinAction, savePinAction } from "@/app/unlock/actions";
import { ConfirmButton, SubmitButton } from "@/components/confirm-button";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { aiConfigured } from "@/lib/report/generate";
import { claudeFastModel, claudeModel } from "@/lib/ai/claudeClient";
import { formatBytes } from "@/lib/labels";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ pin_saved?: string; pin_error?: string }> }) {
  const q = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ count: photos }, { data: docs }] = await Promise.all([
    supabase.from("project_photos").select("*", { count: "exact", head: true }),
    supabase.from("project_documents").select("size_bytes"),
  ]);
  const docBytes = (docs ?? []).reduce((n, d) => n + (d.size_bytes ?? 0), 0);
  const ai = aiConfigured();
  const { data: pinData } = await supabase.rpc("pin_status");
  const pin = (pinData ?? {}) as { has_pin?: boolean; display_name?: string | null };

  return <AppShell email={user.email || "Owner"} active="settings"><div className="content">
    <div className="page-head"><div><div className="eyebrow">SYSTEM</div><h1 className="page-title">Settings</h1><p className="page-desc">Akun, keamanan, dan status layanan aplikasi.</p></div></div>
    <div className="settings-grid">
      <section className="panel"><div className="panel-title"><KeyRound size={15}/> Akun & Keamanan</div>
        <div className="detail-list one">
          <div className="detail-item"><small>Email</small><strong>{user.email}</strong></div>
          <div className="detail-item"><small>Login terakhir</small><strong>{user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }) : "—"}</strong></div>
        </div>
        <Link href="/reset-password" className="btn secondary" style={{marginTop:16}}>Ganti password</Link>
      </section>
      <section className="panel" id="pin"><div className="panel-title"><LockKeyhole size={15}/> PIN & Sapaan</div>
        <p className="subline" style={{margin:"6px 0 14px"}}>{pin.has_pin
          ? "PIN aktif. Saat aplikasi dibuka (atau setelah 30 menit tidak dipakai) cukup masukkan PIN, tanpa email dan password."
          : "Buat PIN 4–6 angka supaya saat membuka aplikasi cukup masukkan PIN, tanpa email dan password."}</p>
        {q.pin_saved && <div className="alert success">{q.pin_saved}</div>}
        {q.pin_error && <div className="alert">{q.pin_error}</div>}
        <form action={savePinAction} className="pin-form">
          <div className="field full"><label htmlFor="display_name">NAMA SAPAAN</label><input id="display_name" name="display_name" maxLength={40} defaultValue={pin.display_name ?? ""} placeholder="Contoh: Jack"/></div>
          <div className="field"><label htmlFor="pin">{pin.has_pin ? "PIN BARU (OPSIONAL)" : "PIN"}</label><input id="pin" name="pin" type="password" inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} autoComplete="new-password" required={!pin.has_pin} placeholder="4–6 angka"/></div>
          <div className="field"><label htmlFor="pin_confirm">ULANGI PIN</label><input id="pin_confirm" name="pin_confirm" type="password" inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} autoComplete="new-password" required={!pin.has_pin} placeholder="Ketik ulang"/></div>
          <div className="field full"><SubmitButton>{pin.has_pin ? "Simpan" : "Buat PIN"}</SubmitButton></div>
        </form>
        {pin.has_pin && <div className="pin-actions">
          <form action={lockNowAction}><SubmitButton className="btn secondary">Kunci sekarang</SubmitButton></form>
          <form action={removePinAction}><ConfirmButton message="Hapus PIN? Setelah ini aplikasi tidak dikunci PIN lagi." className="btn danger">Hapus PIN</ConfirmButton></form>
        </div>}
      </section>
      <section className="panel"><div className="panel-title"><BrainCircuit size={15}/> Laporan AI</div>
        <div className="detail-list one">
          <div className="detail-item"><small>Status</small><strong className={ai ? "ok" : "warn"}>{ai ? "Aktif" : "Belum aktif"}</strong></div>
          <div className="detail-item"><small>Model</small><strong>{claudeModel()}</strong></div>
          <div className="detail-item"><small>Model hemat (caption foto)</small><strong>{claudeFastModel()}</strong></div>
        </div>
        {!ai && <p className="subline" style={{marginTop:12}}>Isi <code>ANTHROPIC_API_KEY</code> di <code>.env.local</code> (lokal) atau Environment Variables di hosting, lalu jalankan ulang aplikasi.</p>}
      </section>
      <section className="panel"><div className="panel-title"><HardDrive size={15}/> Penyimpanan</div>
        <div className="detail-list one">
          <div className="detail-item"><small>Foto tersimpan</small><strong>{photos ?? 0} foto</strong></div>
          <div className="detail-item"><small>Total dokumen</small><strong>{docs?.length ?? 0} file · {formatBytes(docBytes)}</strong></div>
        </div>
        <p className="subline" style={{marginTop:12}}>File disimpan privat di Supabase Storage (bucket <code>project-files</code>). Paket gratis Supabase memberi 1 GB.</p>
      </section>
      <section className="panel"><div className="panel-title"><Smartphone size={15}/> Pasang di HP</div>
        <p className="subline">Android (Chrome): menu ⋮ → <strong>Install app</strong>. iPhone (Safari): Share → <strong>Add to Home Screen</strong>. Butuh alamat HTTPS (setelah deploy).</p>
      </section>
    </div>
  </div></AppShell>;
}
