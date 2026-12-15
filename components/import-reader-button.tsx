"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { applyImport, type ImportResult } from "@/app/projects/import-actions";

export function ImportReaderButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ImportResult | null>(null);

  async function check(t: string, verified: boolean) {
    setBusy(true);
    try { setPreview(await applyImport(projectId, t, verified, true)); }
    catch (e) { setPreview({ ok: false, error: e instanceof Error ? e.message : "Gagal membaca file.", docs: 0, photos: 0, skippedUnverified: 0, unmatchedDocs: [], unmatchedPhotos: [] }); }
    finally { setBusy(false); }
  }

  async function onPick(f: File | undefined) {
    setDone(null); setPreview(null);
    if (!f) return;
    const t = await f.text();
    setText(t); setFileName(f.name);
    await check(t, onlyVerified);
  }

  async function apply() {
    setBusy(true);
    try {
      const r = await applyImport(projectId, text, onlyVerified, false);
      setDone(r); setPreview(null);
      if (r.ok) router.refresh();
    } catch (e) {
      setDone({ ok: false, error: e instanceof Error ? e.message : "Gagal menerapkan.", docs: 0, photos: 0, skippedUnverified: 0, unmatchedDocs: [], unmatchedPhotos: [] });
    } finally { setBusy(false); }
  }

  const shown = done ?? preview;
  const nothing = !!preview && preview.ok && preview.docs + preview.photos === 0;
  return <div>
    <input ref={inputRef} type="file" accept=".json,application/json" hidden onChange={e => { onPick(e.target.files?.[0]); e.target.value = ""; }}/>
    <button type="button" className="btn full-btn" onClick={() => inputRef.current?.click()} disabled={busy}>
      {busy ? <Loader2 size={16} className="spin"/> : <FileUp size={16}/>} Pilih file hasil Pembaca Dokumen (.json)
    </button>
    {fileName && !done && <p className="muted" style={{fontSize:12,marginTop:6}}>{fileName}</p>}
    {text && !done && <label style={{display:"flex",gap:8,alignItems:"center",fontSize:13,marginTop:8}}>
      <input type="checkbox" checked={onlyVerified} onChange={e => { setOnlyVerified(e.target.checked); check(text, e.target.checked); }}/>
      Hanya yang sudah saya centang &quot;Sudah diperiksa&quot;
    </label>}
    {shown && <div style={{marginTop:10,fontSize:13}}>
      {shown.error ? <p style={{color:"#b3261e",margin:0}}>{shown.error}</p> : <>
        <p style={{margin:0}}><b>{done ? "Selesai diisi:" : "Akan diisi:"}</b> {shown.docs} dokumen, {shown.photos} foto{shown.skippedUnverified ? ` · ${shown.skippedUnverified} dilewati (belum diperiksa)` : ""}</p>
        {shown.unmatchedDocs.length > 0 && <p className="muted" style={{margin:"6px 0 0"}}>Dokumen tidak ketemu di project ini: {shown.unmatchedDocs.slice(0, 6).join(", ")}{shown.unmatchedDocs.length > 6 ? ` +${shown.unmatchedDocs.length - 6} lagi` : ""}. Nama file harus sama dengan yang diunggah.</p>}
        {shown.unmatchedPhotos.length > 0 && <p className="muted" style={{margin:"6px 0 0"}}>{shown.unmatchedPhotos.length} foto tidak cocok. Foto yang diunggah sebelum fitur ini belum punya nama file asli, jadi hanya foto baru yang bisa terisi otomatis.</p>}
      </>}
    </div>}
    {preview && preview.ok && !nothing && <button type="button" className="btn primary full-btn" style={{marginTop:10}} onClick={apply} disabled={busy}>Terapkan ke project ini</button>}
  </div>;
}
