'use client';

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { STORAGE_BUCKET } from "@/lib/labels";
import { safeName } from "@/lib/files";
import { autoFillDocument } from "@/app/projects/autofill-actions";

const MAX_BYTES = 25 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.dwg,.dxf,.zip";

// Unggah dokumen langsung untuk satu item daftar. Dokumen otomatis terhubung ke item itu.
export function ChecklistUpload({ projectId, userId, itemId, docType }: { projectId: string; userId: string; itemId: string; docType: string }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function upload(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setBusy(true); setMsg("");
    const supabase = createClient();
    const notes: string[] = [];
    for (const f of files) {
      try {
        if (f.size > MAX_BYTES) throw new Error(`${f.name}: maksimal 25 MB`);
        const path = `${userId}/${projectId}/documents/${crypto.randomUUID()}-${safeName(f.name)}`;
        const up = await supabase.storage.from(STORAGE_BUCKET).upload(path, f, { contentType: f.type || "application/octet-stream" });
        if (up.error) throw new Error(up.error.message);
        const title = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || f.name;
        const ins = await supabase.from("project_documents").insert({
          project_id: projectId, owner_id: userId, storage_path: path, doc_type: docType, title,
          file_name: f.name, mime_type: f.type || null, size_bytes: f.size, checklist_item_id: itemId,
        }).select("id").single();
        if (ins.error) { await supabase.storage.from(STORAGE_BUCKET).remove([path]); throw new Error(ins.error.message); }
        setMsg("Membaca isi dokumen…");
        const fill = await autoFillDocument(projectId, ins.data!.id as string, false);
        if (!fill.ok && fill.reason !== "no_key") notes.push(`${f.name}: tersimpan, ${fill.message ?? "belum terbaca otomatis"}`);
      } catch (e) { notes.push(e instanceof Error ? e.message : "Gagal upload"); }
    }
    setBusy(false); setMsg(notes.join(" · "));
    if (ref.current) ref.current.value = "";
    router.refresh();
  }

  return <>
    <button type="button" className="btn secondary small" disabled={busy} onClick={() => ref.current?.click()}>{busy ? <Loader2 size={13} className="spin"/> : <Upload size={13}/>} Unggah</button>
    <input ref={ref} type="file" accept={ACCEPT} multiple hidden onChange={e => upload(e.target.files)}/>
    {msg && <span className="subline" style={{ flexBasis: "100%" }}>{msg}</span>}
  </>;
}
