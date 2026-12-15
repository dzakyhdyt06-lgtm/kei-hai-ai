'use client';

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DOCUMENT_TYPES, STORAGE_BUCKET } from "@/lib/labels";
import type { DocumentType } from "@/lib/types";
import { autoFillDocument } from "@/app/projects/autofill-actions";

const MAX_BYTES = 25 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.dwg,.dxf,.zip";

type Item = { name: string; state: "uploading" | "reading" | "done" | "error"; message?: string };

// Nama file aman untuk storage: huruf, angka, titik, strip, garis bawah.
function safeName(name: string) {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name).normalize("NFKD").replace(/[^\w.-]+/g, "_").slice(0, 80) || "file";
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) : "";
  return ext ? `${base}.${ext}` : base;
}

export function DocumentUploader({ projectId, userId }: { projectId: string; userId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<DocumentType | "auto">("auto");
  const [reference, setReference] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);

  async function upload(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setBusy(true);
    setItems(files.map(f => ({ name: f.name, state: "uploading" })));
    const supabase = createClient();
    let ok = 0;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const set = (patch: Partial<Item>) => setItems(prev => prev.map((it, idx) => idx === i ? { ...it, ...patch } : it));
      try {
        if (f.size > MAX_BYTES) throw new Error("Maksimal 25 MB per file");
        const path = `${userId}/${projectId}/documents/${crypto.randomUUID()}-${safeName(f.name)}`;
        const up = await supabase.storage.from(STORAGE_BUCKET).upload(path, f, { contentType: f.type || "application/octet-stream" });
        if (up.error) throw new Error(up.error.message);
        const title = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || f.name;
        const ins = await supabase.from("project_documents").insert({
          project_id: projectId, owner_id: userId, storage_path: path, doc_type: docType === "auto" ? "other" : docType,
          title, reference_no: reference.trim() || null, file_name: f.name, mime_type: f.type || null, size_bytes: f.size,
        }).select("id").single();
        if (ins.error) {
          await supabase.storage.from(STORAGE_BUCKET).remove([path]);
          throw new Error(ins.error.message);
        }
        ok++;
        // Baca isi dokumen dengan AI: jenis, judul, nomor referensi, dan catatan terisi sendiri.
        set({ state: "reading", message: "Membaca isi dokumen…" });
        const fill = await autoFillDocument(projectId, ins.data!.id as string, docType === "auto");
        set(fill.ok ? { state: "done", message: undefined } : { state: "done", message: fill.reason === "no_key" ? "Tersimpan. Pembacaan otomatis belum aktif (kunci Gemini belum dipasang)." : `Tersimpan. ${fill.message ?? "Belum terbaca otomatis, isi manual."}` });
      } catch (e) {
        set({ state: "error", message: e instanceof Error ? e.message : "Gagal upload" });
      }
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
    if (ok) { setReference(""); router.refresh(); }
  }

  return <section className="panel uploader">
    <div className="panel-head"><div><div className="panel-title">Upload Dokumen</div><div className="subline">PDF, gambar, Word, Excel, atau drawing. Maksimal 25 MB per file. File asli disimpan tanpa diubah.</div></div></div>
    <div className="uploader-row">
      <div className="field"><label htmlFor="doc-type">JENIS DOKUMEN</label>
        <select id="doc-type" value={docType} onChange={e => setDocType(e.target.value as DocumentType | "auto")} disabled={busy}>
          <option value="auto">Otomatis (dibaca AI)</option>
          {DOCUMENT_TYPES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
        </select>
      </div>
      <div className="field"><label htmlFor="doc-ref">NOMOR / REFERENSI (OPSIONAL)</label>
        <input id="doc-ref" value={reference} onChange={e => setReference(e.target.value)} placeholder="Mis. PO-2026-0145" disabled={busy}/>
      </div>
    </div>
    <div className="uploader-actions">
      <button type="button" className="btn" disabled={busy} onClick={() => inputRef.current?.click()}>{busy ? <Loader2 size={15} className="spin"/> : <Upload size={15}/>} Pilih File</button>
      <input ref={inputRef} type="file" accept={ACCEPT} multiple hidden onChange={e => upload(e.target.files)}/>
    </div>
    {items.length > 0 && <ul className="upload-list">
      {items.map((it, i) => <li key={i} className={it.state}>
        {it.state === "uploading" || it.state === "reading" ? <Loader2 size={14} className="spin"/> : it.state === "done" ? <CheckCircle2 size={14}/> : <XCircle size={14}/>}
        <span className="name">{it.name}</span>{it.message && <span className="msg">{it.message}</span>}
      </li>)}
    </ul>}
  </section>;
}
