import { CheckCircle2, Circle, ClipboardList, MinusCircle, Trash2, Plus, Sparkles } from "lucide-react";
import { ConfirmButton, SubmitButton } from "@/components/confirm-button";
import { ChecklistUpload } from "@/components/checklist-upload";
import { addChecklistItem, applyTemplate, matchChecklist, removeChecklistItem, toggleNotApplicable } from "@/app/projects/checklist-actions";
import { REPORT_TEMPLATES, templateByKey } from "@/lib/checklist-templates";
import type { ChecklistItem, ProjectDocument } from "@/lib/types";

export function ChecklistPanel({ projectId, userId, template, items, docs }: {
  projectId: string; userId: string; template: string | null; items: ChecklistItem[]; docs: ProjectDocument[];
}) {
  const tpl = templateByKey(template);
  const docsOf = (id: string) => docs.filter(d => d.checklist_item_id === id);
  const required = items.filter(i => i.required);
  const doneCount = required.filter(i => i.status === "na" || docsOf(i.id).length > 0).length;
  const unlinked = docs.filter(d => !d.checklist_item_id).length;
  const hidden = <input type="hidden" name="project_id" value={projectId}/>;

  const picker = <form action={applyTemplate} className="checklist-pick">
    {hidden}
    <div className="field"><label htmlFor="tpl">JENIS LAPORAN</label>
      <select id="tpl" name="template" defaultValue={tpl?.key ?? ""} required>
        <option value="" disabled>Pilih jenis laporan…</option>
        {REPORT_TEMPLATES.map(t => <option key={t.key} value={t.key}>{t.name}</option>)}
      </select>
    </div>
    <SubmitButton className="btn small" pendingText="…">{items.length ? "Tambahkan template" : "Pakai template"}</SubmitButton>
  </form>;

  return <section className="panel checklist">
    <div className="panel-head">
      <div>
        <div className="panel-title"><ClipboardList size={15}/> Daftar Dokumen yang Harus Disiapkan {items.length > 0 && <span className={`pill ${doneCount === required.length ? "green" : "amber"}`}>Wajib {doneCount}/{required.length} lengkap</span>}</div>
        <div className="subline">{tpl ? `${tpl.name}. Upload dokumen di bagian bawah, AI akan mencentang daftar ini otomatis. Kalau salah centang, ubah di kolom "Untuk item daftar" pada dokumennya.` : "Pilih jenis laporan, daftar dokumen yang harus lu siapkan langsung terisi. Upload dokumen di bagian bawah, AI membaca jenisnya dan mencentang daftar ini otomatis."}</div>
      </div>
    </div>
    {!items.length ? picker : <>
      <div className="checklist-list">
        {items.map(i => {
          const linked = docsOf(i.id);
          const state = i.status === "na" ? "na" : linked.length ? "ok" : "missing";
          return <div key={i.id} className={`checklist-row ${state}`}>
            <span className="checklist-icon">{state === "ok" ? <CheckCircle2 size={18}/> : state === "na" ? <MinusCircle size={18}/> : <Circle size={18}/>}</span>
            <div className="checklist-main">
              <div className="checklist-title">{i.label} <span className={`pill ${i.required ? "blue" : ""}`}>{i.required ? "Wajib" : "Kalau ada"}</span>{i.status === "na" && <span className="pill">Tidak berlaku</span>}</div>
              {i.hint && <div className="subline">{i.hint}</div>}
              {linked.length > 0 && <div className="subline checklist-files">{linked.map(d => d.file_name).join(" · ")}</div>}
            </div>
            <div className="checklist-actions">
              <ChecklistUpload projectId={projectId} userId={userId} itemId={i.id} docType={i.doc_type}/>
              <form action={toggleNotApplicable}>{hidden}<input type="hidden" name="item_id" value={i.id}/>
                <SubmitButton className="btn secondary small" pendingText="…">{i.status === "na" ? "Berlaku lagi" : "Tidak berlaku"}</SubmitButton></form>
              <form action={removeChecklistItem}>{hidden}<input type="hidden" name="item_id" value={i.id}/>
                <ConfirmButton message={`Hapus "${i.label}" dari daftar? Dokumen yang sudah diunggah tidak ikut terhapus.`} className="btn danger small" title="Hapus dari daftar"><Trash2 size={13}/></ConfirmButton></form>
            </div>
          </div>;
        })}
      </div>
      {unlinked > 0 && <form action={matchChecklist} className="checklist-add" style={{ marginTop: 12 }}>{hidden}
        <span className="subline" style={{ flex: 1 }}>{unlinked} dokumen belum terhubung ke daftar.</span>
        <SubmitButton className="btn secondary small" pendingText="Mencocokkan…"><Sparkles size={13}/> Cocokkan dengan AI</SubmitButton></form>}
      {tpl && <p className="subline" style={{ marginTop: 12 }}>{tpl.photos}</p>}
      <form action={addChecklistItem} className="checklist-add">
        {hidden}
        <div className="field" style={{ flex: 1, minWidth: 220 }}><input name="label" placeholder="Tambah dokumen lain ke daftar…" maxLength={120} required/></div>
        <label className="check"><input type="checkbox" name="required" defaultChecked/> Wajib</label>
        <SubmitButton className="btn secondary small" pendingText="…"><Plus size={13}/> Tambah</SubmitButton>
      </form>
      <details className="checklist-more"><summary>Tambah daftar dari jenis laporan lain</summary>{picker}</details>
    </>}
  </section>;
}
