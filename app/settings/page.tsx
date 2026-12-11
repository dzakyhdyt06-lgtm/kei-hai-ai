import Link from "next/link";
import { redirect } from "next/navigation";
import { KeyRound, BrainCircuit, HardDrive, Smartphone } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_GEMINI_MODEL, DEFAULT_MODEL, availableProviders } from "@/lib/report/generate";
import { formatBytes } from "@/lib/labels";

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ count: photos }, { data: docs }] = await Promise.all([
    supabase.from("project_photos").select("*", { count: "exact", head: true }),
    supabase.from("project_documents").select("size_bytes"),
  ]);
  const docBytes = (docs ?? []).reduce((n, d) => n + (d.size_bytes ?? 0), 0);
  const providers = availableProviders();
  const ai = providers.length > 0;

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
      <section className="panel"><div className="panel-title"><BrainCircuit size={15}/> Laporan AI</div>
        <div className="detail-list one">
          <div className="detail-item"><small>Status</small><strong className={ai ? "ok" : "warn"}>{ai ? "Aktif" : "Belum aktif"}</strong></div>
          <div className="detail-item"><small>Claude</small><strong className={providers.includes("claude") ? "ok" : ""}>{providers.includes("claude") ? process.env.ANTHROPIC_MODEL || DEFAULT_MODEL : "Belum diisi"}</strong></div>
          <div className="detail-item"><small>Gemini (gratis)</small><strong className={providers.includes("gemini") ? "ok" : ""}>{providers.includes("gemini") ? process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL : "Belum diisi"}</strong></div>
        </div>
        {!ai && <p className="subline" style={{marginTop:12}}>Isi <code>GEMINI_API_KEY</code> (gratis dari Google AI Studio) atau <code>ANTHROPIC_API_KEY</code> di Environment Variables hosting, lalu deploy ulang.</p>}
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
