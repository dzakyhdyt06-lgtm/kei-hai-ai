import { Download, FileText, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ProjectHeader, ProjectTabs } from "@/components/project-tabs";
import { DocumentUploader } from "@/components/document-uploader";
import { ChecklistPanel } from "@/components/checklist-panel";
import { ConfirmButton, SubmitButton } from "@/components/confirm-button";
import { deleteDocument, updateDocument } from "@/app/projects/file-actions";
import { loadProject } from "@/lib/projects";
import { DOCUMENT_TYPES, STORAGE_BUCKET, documentTypeLabel, formatBytes } from "@/lib/labels";
import type { ChecklistItem, ProjectDocument } from "@/lib/types";

export const maxDuration = 60; // membaca dokumen lewat AI bisa lebih dari 10 detik

export default async function DocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, project: p } = await loadProject(id);
  const { data, error } = await supabase.from("project_documents").select("*").eq("project_id", id).order("doc_type").order("created_at");
  const docs = (data ?? []) as ProjectDocument[];
  // Tabel daftar dokumen baru ada setelah schema-v5-checklist.sql dijalankan; sebelum itu halaman tetap jalan tanpa daftar.
  const { data: itemData, error: itemError } = await supabase.from("project_checklist_items").select("*").eq("project_id", id).order("sort_order").order("created_at");
  const items = (itemError ? [] : itemData ?? []) as ChecklistItem[];
  // Link unduhan berlaku 1 jam dan langsung mengunduh dengan nama file asli.
  const links = await Promise.all(docs.map(d =>
    supabase.storage.from(STORAGE_BUCKET).createSignedUrl(d.storage_path, 3600, { download: d.file_name }).then(r => r.data?.signedUrl ?? null)
  ));

  return <AppShell email={user.email || "Owner"} active="projects"><div className="content">
    <ProjectHeader id={p.id} name={p.name} eyebrow="DOKUMEN PROJECT" sub="PO, quotation, drawing, sertifikat, dan laporan inspeksi. Dipakai AI untuk menyusun laporan."/>
    <ProjectTabs id={p.id} active="documents" counts={{ documents: docs.length }}/>
    {itemError
      ? <div className="alert info">Fitur daftar dokumen belum aktif. Jalankan <code>supabase/schema-v5-checklist.sql</code> di Supabase SQL Editor.</div>
      : <ChecklistPanel projectId={p.id} userId={user.id} template={p.report_template ?? null} items={items} docs={docs}/>}
    <DocumentUploader projectId={p.id} userId={user.id}/>
    {error && <div className="alert">{error.message}</div>}
    <section className="panel"><div className="panel-head"><div className="panel-title">Daftar Dokumen <span className="pill">{docs.length}</span></div></div>
      {docs.length ? <div className="doc-list">
        {docs.map((d, i) => <div key={d.id} className="doc-row">
          <div className="doc-icon"><FileText size={18}/></div>
          <form action={updateDocument} className="doc-form">
            <input type="hidden" name="project_id" value={p.id}/><input type="hidden" name="document_id" value={d.id}/>
            <div className="field"><label>JUDUL</label><input name="title" defaultValue={d.title} required maxLength={160}/></div>
            <div className="field"><label>JENIS</label><select name="doc_type" defaultValue={d.doc_type}>{DOCUMENT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
            <div className="field"><label>NO. REFERENSI</label><input name="reference_no" defaultValue={d.reference_no ?? ""} maxLength={120} placeholder="—"/></div>
            {items.length > 0 && <div className="field full"><label>UNTUK ITEM DAFTAR</label><select name="checklist_item_id" defaultValue={d.checklist_item_id ?? ""}><option value="">— Tidak dihubungkan —</option>{items.map(it => <option key={it.id} value={it.id}>{it.label}</option>)}</select></div>}
            <div className="field full"><label>CATATAN UNTUK AI (OPSIONAL)</label><input name="notes" defaultValue={d.notes ?? ""} maxLength={500} placeholder="Mis. isi penting, hasil inspeksi, revisi drawing yang berlaku"/></div>
            <div className="doc-foot"><span className="subline">{d.file_name} · {formatBytes(d.size_bytes)} · {documentTypeLabel(d.doc_type)}</span><SubmitButton className="btn secondary small" pendingText="…">Simpan</SubmitButton></div>
          </form>
          <div className="doc-actions">
            {links[i] && <a className="btn secondary small" href={links[i]!} title="Unduh"><Download size={13}/></a>}
            <form action={deleteDocument}><input type="hidden" name="project_id" value={p.id}/><input type="hidden" name="document_id" value={d.id}/>
              <ConfirmButton message={`Hapus "${d.title}" secara permanen?`} className="btn danger small" title="Hapus dokumen"><Trash2 size={13}/></ConfirmButton>
            </form>
          </div>
        </div>)}
      </div> : <div className="empty"><div className="empty-icon"><FileText size={22}/></div><strong>Belum ada dokumen</strong><p>Upload PO, quotation, drawing, MTC, atau sertifikat project ini.</p></div>}
    </section>
  </div></AppShell>;
}
