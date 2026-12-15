import Link from "next/link";
import { Camera, FileText, BrainCircuit, Pencil, MapPin } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ProjectHeader, ProjectTabs } from "@/components/project-tabs";
import { SubmitButton, ConfirmButton } from "@/components/confirm-button";
import { ExportClaudeButton } from "@/components/export-claude-button";
import { ImportReaderButton } from "@/components/import-reader-button";
import { updateProjectStatus, deleteProject } from "@/app/projects/actions";
import { loadProject } from "@/lib/projects";
import { PROJECT_STATUSES, statusLabel, statusPillClass } from "@/lib/status";

const d = (v: string | null) => v ? new Date(v).toLocaleDateString("id-ID") : "—";

export default async function ProjectDetailPage({params, searchParams}:{params:Promise<{id:string}>; searchParams:Promise<{saved?:string}>}) {
  const {id}=await params;
  const {saved}=await searchParams;
  const { supabase, user, project: p } = await loadProject(id);
  const [{ count: photos }, { count: gps }, { count: docs }, { data: report }] = await Promise.all([
    supabase.from("project_photos").select("*", { count: "exact", head: true }).eq("project_id", id),
    supabase.from("project_photos").select("*", { count: "exact", head: true }).eq("project_id", id).not("latitude", "is", null),
    supabase.from("project_documents").select("*", { count: "exact", head: true }).eq("project_id", id),
    supabase.from("project_reports").select("status,updated_at").eq("project_id", id).maybeSingle(),
  ]);

  return <AppShell email={user.email||"Owner"} active="projects"><div className="content">
    <ProjectHeader id={p.id} name={p.name} eyebrow="PROJECT DETAIL" sub={`${p.customer_name||"Customer belum diisi"} · ${p.project_types?.name ?? ""}`}
      actions={<><span className={statusPillClass(p.status)}>{statusLabel(p.status)}</span><Link href={`/projects/${p.id}/edit`} className="btn secondary"><Pencil size={14}/> Edit Project</Link></>}/>
    <ProjectTabs id={p.id} active="overview" counts={{ photos: photos ?? 0, documents: docs ?? 0 }}/>
    {saved&&<div className="alert success">Perubahan project berhasil disimpan.</div>}
    <div className="detail-grid">
      <section className="panel"><div className="panel-head"><div className="panel-title">Informasi Project</div><span className="pill">ID: {p.id.slice(0,8).toUpperCase()}</span></div><div className="detail-list">
        <div className="detail-item"><small>Customer</small><strong>{p.customer_name||"Belum diisi"}</strong></div>
        <div className="detail-item"><small>Jenis Project</small><strong>{p.project_types?.name}</strong></div>
        <div className="detail-item"><small>Lokasi / Plant</small><strong>{p.site_name||"Belum diisi"}</strong></div>
        <div className="detail-item"><small>Alamat</small><strong>{p.site_address||"Belum diisi"}</strong></div>
        <div className="detail-item"><small>PO Number</small><strong>{p.purchase_order_no||"—"}</strong></div>
        <div className="detail-item"><small>Quotation</small><strong>{p.quotation_no||"—"}</strong></div>
        <div className="detail-item"><small>Tanggal Mulai</small><strong>{d(p.start_date)}</strong></div>
        <div className="detail-item"><small>Target Selesai</small><strong>{d(p.target_end_date)}</strong></div>
        <div className="detail-item"><small>Selesai Aktual</small><strong>{d(p.actual_end_date)}</strong></div>
        <div className="detail-item"><small>Terakhir Diperbarui</small><strong>{new Date(p.updated_at).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"})}</strong></div>
      </div><div style={{marginTop:22}}><div className="detail-item"><small>Deskripsi</small><strong>{p.description||"Belum ada deskripsi."}</strong></div></div></section>
      <section className="panel"><div className="panel-title" style={{marginBottom:16}}>Status Project</div><form action={updateProjectStatus}><input type="hidden" name="project_id" value={p.id}/><div className="field"><label htmlFor="status">UBAH STATUS</label><select id="status" name="status" defaultValue={p.status}>{PROJECT_STATUSES.map(s=><option key={s} value={s}>{statusLabel(s)}</option>)}</select></div><div style={{marginTop:12}}><SubmitButton className="btn full-btn">Simpan Status</SubmitButton></div></form></section>
      <section className="panel"><div className="panel-title" style={{marginBottom:8}}>Hapus Project</div><p style={{margin:"0 0 12px",fontSize:13,opacity:.75}}>Menghapus project ini beserta semua foto, dokumen, dan laporannya secara permanen. Tidak bisa dibatalkan.</p><form action={deleteProject}><input type="hidden" name="project_id" value={p.id}/><ConfirmButton message={`Hapus project "${p.name ?? "ini"}" beserta SEMUA foto, dokumen, dan laporannya secara permanen?`} className="btn danger full-btn">Hapus Project</ConfirmButton></form></section>
    </div>
    <div style={{height:18}}/>
    <section className="panel"><div className="panel-head"><div className="panel-title">Modul Project</div></div><div className="module-grid">
      <Link href={`/projects/${p.id}/photos`} className="stat module"><Camera size={18}/><div className="module-title">Dokumentasi Foto</div><div className="stat-value small">{photos ?? 0}</div><div className="stat-note"><MapPin size={10}/> {gps ?? 0} dengan GPS · ambil dari kamera HP</div></Link>
      <Link href={`/projects/${p.id}/documents`} className="stat module"><FileText size={18}/><div className="module-title">Dokumen</div><div className="stat-value small">{docs ?? 0}</div><div className="stat-note">PO, drawing, MTC, sertifikat</div></Link>
      <Link href={`/projects/${p.id}/report`} className="stat module"><BrainCircuit size={18}/><div className="module-title">Laporan AI</div><div className="stat-value small">{report ? (report.status === "final" ? "Final" : "Draft") : "—"}</div><div className="stat-note">{report ? "Edit, download Word, atau cetak PDF" : "Belum dibuat · generate dengan AI"}</div></Link>
    </div></section>
    <div style={{height:18}}/>
    <section className="panel"><div className="panel-title" style={{marginBottom:8}}>Isi Otomatis dari Pembaca Dokumen</div>
      <p className="muted" style={{margin:"0 0 10px",fontSize:13}}>Unggah dokumen dan foto ke project ini dulu. Lalu buka <a href="https://claude.ai/artifact/6r33WUqyAZ4Vm34k8RoSyZ" target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline"}}>Pembaca Dokumen</a> di Claude, baca berkas yang sama, unduh JSON-nya, dan pilih file itu di sini. Nomor, jenis, judul, dan caption terisi sendiri.</p>
      <ImportReaderButton projectId={p.id}/>
    </section>
    <div style={{height:18}}/>
    <section className="panel claude-export"><div className="panel-head"><div><div className="panel-title">Buat Laporan di Claude</div>
      <p className="muted claude-export-sub">Kumpulkan semua foto, dokumen, dan data project jadi satu ZIP. Upload ZIP itu ke chat Claude, lalu ketik <b>&quot;buatin project report&quot;</b>. Skill Kei Hai Project Report akan membuat Word + PDF format resmi.</p></div></div>
      <ExportClaudeButton projectId={p.id}/>
      <a className="btn full-btn" style={{marginTop:10,display:"block",textAlign:"center"}} href={`https://claude.ai/new?q=${encodeURIComponent(`Pakai skill keihai-project-report untuk membuat Project Completion Report project "${p.name}". Saya akan upload file ZIP project-nya di chat ini. Baca 00_BACA-DULU.txt di dalamnya.`)}`} target="_blank" rel="noopener noreferrer">2. Buka Claude (pesan sudah terisi)</a>
      <p className="muted" style={{fontSize:12,marginTop:6}}>Urutan: tekan tombol ZIP dulu, lalu tombol di atas, lalu lampirkan ZIP-nya di chat Claude dan kirim.</p>
    </section>
  </div></AppShell>;
}
