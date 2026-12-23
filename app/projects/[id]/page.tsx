import Link from "next/link";
import { FileDown, Pencil, Printer, Sparkles } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ProjectHeader, ProjectTabs } from "@/components/project-tabs";
import { SubmitButton, ConfirmButton } from "@/components/confirm-button";
import { ExportClaudeButton } from "@/components/export-claude-button";
import { ChecklistPanel } from "@/components/checklist-panel";
import { DocumentUploader } from "@/components/document-uploader";
import { PhotoUploader } from "@/components/photo-uploader";
import { generateReportAction } from "@/app/projects/report-actions";
import { aiConfigured } from "@/lib/report/generate";
import type { ChecklistItem, ProjectDocument } from "@/lib/types";
import { updateProjectStatus, deleteProject } from "@/app/projects/actions";
import { loadProject } from "@/lib/projects";
import { PROJECT_STATUSES, statusLabel, statusPillClass } from "@/lib/status";

export const maxDuration = 180; // Generate laporan AI bisa makan 1 sampai 3 menit

const d = (v: string | null) => v ? new Date(v).toLocaleDateString("id-ID") : "—";

export default async function ProjectDetailPage({params, searchParams}:{params:Promise<{id:string}>; searchParams:Promise<{saved?:string}>}) {
  const {id}=await params;
  const {saved}=await searchParams;
  const { supabase, user, project: p } = await loadProject(id);
  const [{ count: photos }, { count: docs }, { data: report }, { data: docRows }, itemsRes] = await Promise.all([
    supabase.from("project_photos").select("*", { count: "exact", head: true }).eq("project_id", id),
    supabase.from("project_documents").select("*", { count: "exact", head: true }).eq("project_id", id),
    supabase.from("project_reports").select("status,updated_at").eq("project_id", id).maybeSingle(),
    supabase.from("project_documents").select("*").eq("project_id", id),
    supabase.from("project_checklist_items").select("*").eq("project_id", id).order("sort_order").order("created_at"),
  ]);
  const items = (itemsRes.error ? [] : itemsRes.data ?? []) as ChecklistItem[];
  const documents = (docRows ?? []) as ProjectDocument[];
  const ai = aiConfigured();
  const empty = !(photos ?? 0) && !(docs ?? 0);

  return <AppShell email={user.email||"Owner"} active="projects"><div className="content">
    <ProjectHeader id={p.id} name={p.name} eyebrow="PROJECT DETAIL" sub={`${p.customer_name||"Customer belum diisi"} · ${p.project_types?.name ?? ""}`}
      actions={<><span className={statusPillClass(p.status)}>{statusLabel(p.status)}</span><Link href={`/projects/${p.id}/edit`} className="btn secondary"><Pencil size={14}/> Edit Project</Link></>}/>
    <ProjectTabs id={p.id} active="overview" counts={{ photos: photos ?? 0, documents: docs ?? 0 }}/>
    {saved&&<div className="alert success">Perubahan project berhasil disimpan.</div>}
    <section className="step">
      <div className="step-head"><span className="step-no">1</span><div><h2>Kumpulkan dokumen dan foto</h2><p>Unggah saja, tidak ada yang perlu diisi. AI baru bekerja saat lu tekan Generate laporan.</p></div></div>
      {itemsRes.error
        ? <div className="alert info">Daftar dokumen belum aktif. Jalankan <code>supabase/schema-v5-checklist.sql</code> di Supabase SQL Editor.</div>
        : <ChecklistPanel projectId={p.id} template={p.report_template ?? null} items={items} docs={documents}/>}
      <div className="collect-grid">
        <DocumentUploader projectId={p.id} userId={user.id}/>
        <PhotoUploader projectId={p.id} userId={user.id}/>
      </div>
      <p className="subline" style={{margin:"4px 4px 0"}}>{docs ?? 0} dokumen · {photos ?? 0} foto terkumpul · <Link href={`/projects/${p.id}/documents`} className="text-link">Lihat dokumen</Link> · <Link href={`/projects/${p.id}/photos`} className="text-link">Lihat foto</Link></p>
    </section>

    <section className="step generate-step">
      <div className="step-head"><span className="step-no">2</span><div><h2>Generate laporan</h2><p>{report ? "Laporan sudah dibuat. Unduh, atau generate ulang kalau ada dokumen dan foto baru." : "Kalau semua sudah terkumpul, klik tombol ini. AI menyusun laporan lengkap dengan foto dan lampiran."}</p></div></div>
      {empty && <div className="alert info">Unggah minimal beberapa dokumen atau foto dulu supaya laporannya terisi.</div>}
      <div className="state-actions" style={{justifyContent:"flex-start"}}>
        {ai
          ? <form action={generateReportAction}><input type="hidden" name="project_id" value={p.id}/>
              {report
                ? <ConfirmButton message="Laporan yang ada akan ditimpa dengan hasil baru dari AI. Lanjutkan?" className="btn secondary"><Sparkles size={14}/> Generate ulang</ConfirmButton>
                : <SubmitButton pendingText="AI sedang menyusun laporan… (1 sampai 3 menit, jangan tutup halaman)"><Sparkles size={15}/> Generate laporan</SubmitButton>}
            </form>
          : <div className="alert info">AI belum aktif. Isi <code>ANTHROPIC_API_KEY</code> di pengaturan hosting.</div>}
        {report && <>
          <a href={`/api/projects/${p.id}/report/docx`} className="btn"><FileDown size={14}/> Download Word</a>
          <Link href={`/projects/${p.id}/report/print`} target="_blank" className="btn secondary"><Printer size={14}/> Cetak / PDF</Link>
          <Link href={`/projects/${p.id}/report`} className="btn secondary"><Pencil size={14}/> Periksa dan edit</Link>
        </>}
      </div>
    </section>

    <details className="panel more-panel"><summary>Info project dan opsi lainnya</summary>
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
    <section className="panel claude-export"><div className="panel-head"><div><div className="panel-title">Buat Laporan di Claude</div>
      <p className="muted claude-export-sub">Kumpulkan semua foto, dokumen, dan data project jadi satu ZIP. Upload ZIP itu ke chat Claude, lalu ketik <b>&quot;buatin project report&quot;</b>. Skill Kei Hai Project Report akan membuat Word + PDF format resmi.</p></div></div>
      <ExportClaudeButton projectId={p.id}/>
      <a className="btn full-btn" style={{marginTop:10,display:"block",textAlign:"center"}} href={`https://claude.ai/new?q=${encodeURIComponent(`Pakai skill keihai-project-report untuk membuat Project Completion Report project "${p.name}". Saya akan upload file ZIP project-nya di chat ini. Baca 00_BACA-DULU.txt di dalamnya.`)}`} target="_blank" rel="noopener noreferrer">2. Buka Claude (pesan sudah terisi)</a>
      <p className="muted" style={{fontSize:12,marginTop:6}}>Urutan: tekan tombol ZIP dulu, lalu tombol di atas, lalu lampirkan ZIP-nya di chat Claude dan kirim.</p>
    </section>
    </details>
  </div></AppShell>;
}
