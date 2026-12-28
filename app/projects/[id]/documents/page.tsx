import { Download, FileText, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ProjectHeader, ProjectTabs } from "@/components/project-tabs";
import { DocumentUploader } from "@/components/document-uploader";
import { ChecklistPanel } from "@/components/checklist-panel";
import { DocRow } from "@/components/doc-row";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteDocument } from "@/app/projects/file-actions";
import { loadProject } from "@/lib/projects";
import { STORAGE_BUCKET, documentTypeLabel, formatBytes } from "@/lib/labels";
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
  // Pratinjau saat kursor mendekat: link tanpa paksa-unduh, hanya untuk PDF dan gambar.
  const kindOf = (d: ProjectDocument): "pdf" | "image" | null =>
    d.mime_type === "application/pdf" || /\.pdf$/i.test(d.file_name) ? "pdf" : /^image\/(jpeg|png|webp|gif)$/.test(d.mime_type ?? "") ? "image" : null;
  const previews = await Promise.all(docs.map(d => kindOf(d)
    ? supabase.storage.from(STORAGE_BUCKET).createSignedUrl(d.storage_path, 3600).then(r => r.data?.signedUrl ?? null)
    : Promise.resolve(null)));

  return <AppShell email={user.email || "Owner"} active="projects"><div className="content">
    <ProjectHeader id={p.id} name={p.name} eyebrow="DOKUMEN PROJECT" sub="Unggah saja, tanpa perlu mengisi keterangan. AI baru membaca saat Generate laporan."/>
    <ProjectTabs id={p.id} active="documents" counts={{ documents: docs.length }}/>
    {itemError
      ? <div className="alert info">Fitur daftar dokumen belum aktif. Jalankan <code>supabase/schema-v5-checklist.sql</code> di Supabase SQL Editor.</div>
      : <ChecklistPanel projectId={p.id} template={p.report_template ?? null} items={items} docs={docs}/>}
    <DocumentUploader projectId={p.id} userId={user.id}/>
    {error && <div className="alert">{error.message}</div>}
    <section className="panel"><div className="panel-head"><div className="panel-title">Dokumen Terunggah <span className="pill">{docs.length}</span></div></div>
      {docs.length ? <div className="doc-list">
        {docs.map((d, i) => <DocRow key={d.id} previewUrl={previews[i]} kind={kindOf(d)} title={d.title}>
          <div className="doc-icon"><FileText size={18}/></div>
          <div className="doc-info"><div className="doc-title">{d.title}</div>
            <div className="subline">{d.file_name} · {formatBytes(d.size_bytes)}{d.reference_no ? ` · No. ${d.reference_no}` : ""}</div></div>
          <span className="pill blue">{documentTypeLabel(d.doc_type)}</span>
          <div className="doc-actions">
            {links[i] && <a className="btn secondary small" href={links[i]!} title="Unduh"><Download size={13}/></a>}
            <form action={deleteDocument}><input type="hidden" name="project_id" value={p.id}/><input type="hidden" name="document_id" value={d.id}/>
              <ConfirmButton message={`Hapus "${d.title}" secara permanen?`} className="btn danger small" title="Hapus dokumen"><Trash2 size={13}/></ConfirmButton>
            </form>
          </div>
        </DocRow>)}
      </div> : <div className="empty"><div className="empty-icon"><FileText size={22}/></div><strong>Belum ada dokumen</strong><p>Upload PO, quotation, drawing, MTC, atau sertifikat. AI membaca jenis dan isinya otomatis.</p></div>}
    </section>
  </div></AppShell>;
}
