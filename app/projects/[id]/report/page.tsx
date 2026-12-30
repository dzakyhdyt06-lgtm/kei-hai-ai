import Link from "next/link";
import { BrainCircuit, Download, FileDown, Printer, TriangleAlert } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ProjectHeader, ProjectTabs } from "@/components/project-tabs";
import { SubmitButton } from "@/components/confirm-button";
import { createBlankReport, saveReport } from "@/app/projects/report-actions";
import { loadProject } from "@/lib/projects";
import { REPORT_SECTIONS, SECTION_PHOTOS, normalizeSections } from "@/lib/report/sections";
import type { ProjectReport } from "@/lib/types";

// Generate AI bisa makan waktu 30–90 detik (membaca foto dan PDF).
export const maxDuration = 180;

export default async function ReportPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string; generated?: string }>;
}) {
  const { id } = await params;
  const q = await searchParams;
  const { supabase, user, project: p } = await loadProject(id);
  const [{ data }, { count: photoCount }, { count: docCount }] = await Promise.all([
    supabase.from("project_reports").select("*").eq("project_id", id).maybeSingle(),
    supabase.from("project_photos").select("*", { count: "exact", head: true }).eq("project_id", id),
    supabase.from("project_documents").select("*", { count: "exact", head: true }).eq("project_id", id),
  ]);
  const report = data as ProjectReport | null;
  const hidden = <input type="hidden" name="project_id" value={p.id}/>;

  return <AppShell email={user.email || "Owner"} active="projects"><div className="content">
    <ProjectHeader id={p.id} name={p.name} eyebrow="PROJECT COMPLETION REPORT" sub="Laporan resmi format Keihai: 10 bagian, bahasa Inggris teknis, bisa diedit lalu diunduh."
      actions={report && <>
        <a href={`/api/projects/${p.id}/report/docx`} className="btn"><FileDown size={14}/> Download Word</a>
        <Link href={`/projects/${p.id}/report/print`} target="_blank" className="btn secondary"><Printer size={14}/> Cetak / PDF</Link>
      </>}/>
    <ProjectTabs id={p.id} active="report" counts={{ photos: photoCount ?? 0, documents: docCount ?? 0 }}/>
    {q.error && <div className="alert">{q.error}</div>}
    {q.saved && <div className="alert success">Laporan tersimpan.</div>}
    {q.generated && <div className="alert success">Laporan selesai dibuat AI. Periksa setiap bagian, terutama isian dalam [kurung siku], sebelum dikirim ke customer.</div>}

    {!report ? <section className="panel generate-card">
      <div className="empty-icon"><BrainCircuit size={22}/></div>
      <h2>Laporan dibuat lewat Claude</h2>
      <p>Unduh ZIP project ({photoCount ?? 0} foto, {docCount ?? 0} dokumen) dari halaman project, lalu kirim ke Claude. Di sini kamu juga bisa mulai dari template kosong dan mengisinya sendiri.</p>
      {!photoCount && !docCount && <div className="alert info">Tips: upload foto dan dokumen dulu supaya laporannya lengkap.</div>}
      <div className="state-actions">
        <form action={createBlankReport}>{hidden}<SubmitButton className="btn secondary" pendingText="Membuat…">Mulai dari template kosong</SubmitButton></form>
      </div>
    </section> : <>
      {(report.placeholders?.length > 0 || report.ai_notes?.length > 0) && <section className="panel review-card">
        <div className="panel-title"><TriangleAlert size={15}/> Perlu dicek sebelum dikirim</div>
        {report.placeholders?.length > 0 && <p className="subline">Isian yang masih kosong: {report.placeholders.map(x => <code key={x} className="ph">{x}</code>)}</p>}
        {report.ai_notes?.length > 0 && <ul className="notes">{report.ai_notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      </section>}

      <form action={saveReport} className="report-form">
        {hidden}
        <section className="panel">
          <div className="panel-head"><div className="panel-title">Informasi Laporan</div>
            <span className="subline">{report.generated_by ? `Dibuat AI (${report.generated_by}) · ` : ""}Terakhir disimpan {new Date(report.updated_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })}</span></div>
          <div className="form-grid four">
            <div className="field"><label htmlFor="doc_no">DOCUMENT NO.</label><input id="doc_no" name="doc_no" defaultValue={report.doc_no ?? ""} placeholder="KHLE/PCR/2026/011"/></div>
            <div className="field"><label htmlFor="revision">REVISI</label><input id="revision" name="revision" defaultValue={report.revision}/></div>
            <div className="field"><label htmlFor="report_date">TANGGAL LAPORAN</label><input id="report_date" name="report_date" type="date" defaultValue={report.report_date ?? ""}/></div>
            <div className="field"><label htmlFor="status">STATUS</label><select id="status" name="status" defaultValue={report.status}><option value="draft">Draft</option><option value="final">Final</option></select></div>
            <div className="field full"><label htmlFor="reporting_period">PERIODE PEKERJAAN</label><input id="reporting_period" name="reporting_period" defaultValue={report.reporting_period ?? ""} placeholder="October – November 2026"/></div>
          </div>
        </section>

        <div className="format-help">Format: baris kosong = paragraf baru · <code>## Subjudul</code> · <code>- butir</code> · <code>| Kolom | Kolom |</code> untuk tabel · <code>&gt; catatan</code>. Foto otomatis ditambahkan dari tab Foto.</div>

        {normalizeSections(report.sections).map(s => {
          const meta = REPORT_SECTIONS.find(x => x.id === s.id)!;
          const photos = SECTION_PHOTOS[meta.id];
          return <section key={s.id} className="panel section-edit">
            <div className="panel-head"><div><div className="eyebrow">{meta.no}</div><div className="panel-title">{meta.title}</div><div className="subline">{meta.guide}{photos ? " Foto kategori terkait ditambahkan otomatis." : ""}</div></div></div>
            <textarea name={`section_${s.id}`} defaultValue={s.body} rows={Math.min(24, Math.max(6, s.body.split("\n").length + 2))} aria-label={meta.title}/>
          </section>;
        })}

        <div className="sticky-save"><SubmitButton><Download size={14}/> Simpan Laporan</SubmitButton></div>
      </form>

    </>}
  </div></AppShell>;
}
