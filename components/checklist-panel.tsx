import { CheckCircle2, Circle, ClipboardList, MinusCircle, Trash2, Plus } from "lucide-react";
import { ConfirmButton, SubmitButton } from "@/components/confirm-button";
import { TemplatePicker } from "@/components/template-picker";
import { addChecklistItem, applyTemplate, removeChecklistItem, toggleDone, toggleNotApplicable } from "@/app/projects/checklist-actions";
import { REPORT_TEMPLATES, templateByKey } from "@/lib/checklist-templates";
import type { ChecklistItem, ProjectDocument } from "@/lib/types";

export function ChecklistPanel({ projectId, template, items, docs }: {
  projectId: string; template: string | null; items: ChecklistItem[]; docs: ProjectDocument[];
}) {
  const tpl = templateByKey(template);
  const docsOf = (id: string) => docs.filter(d => d.checklist_item_id === id);
  const required = items.filter(i => i.required);
  const isDone = (i: ChecklistItem) => i.status === "done" || docsOf(i.id).length > 0;
  const doneCount = required.filter(i => i.status === "na" || isDone(i)).length;
  const hidden = <input type="hidden" name="project_id" value={projectId}/>;

  const picker = <TemplatePicker action={applyTemplate} projectId={projectId} defaultValue={tpl?.key ?? ""} options={REPORT_TEMPLATES.map(t => ({ key: t.key, name: t.name }))}/>;

  return <section className="panel checklist">
    <div className="panel-head">
      <div>
        <div className="panel-title"><ClipboardList size={15}/> Daftar Dokumen yang Harus Disiapkan {items.length > 0 && <span className={`pill ${doneCount === required.length ? "green" : "amber"}`}>Wajib {doneCount}/{required.length} lengkap</span>}</div>
        <div className="subline">{tpl ? `${tpl.name}. ${tpl.description} Klik lingkaran untuk menandai dokumen yang sudah siap.` : "Pilih jenis laporan, daftar dokumen yang harus lu siapkan langsung terisi."}</div>
      </div>
    </div>
    {!items.length ? picker : <>
      <div className="checklist-list">
        {items.map(i => {
          const linked = docsOf(i.id);
          const state = i.status === "na" ? "na" : isDone(i) ? "ok" : "missing";
          return <div key={i.id} className={`checklist-row ${state}`}>
            {state === "na" ? <span className="checklist-icon"><MinusCircle size={18}/></span>
              : <form action={toggleDone} className="checklist-icon">{hidden}<input type="hidden" name="item_id" value={i.id}/>
                  <button type="submit" className="checklist-tick" disabled={linked.length > 0} title={linked.length ? "Sudah ada dokumen terhubung" : state === "ok" ? "Batalkan centang" : "Tandai sudah siap"}>{state === "ok" ? <CheckCircle2 size={18}/> : <Circle size={18}/>}</button></form>}
            <div className="checklist-main">
              <div className="checklist-title">{i.label} <span className={`pill ${i.required ? "blue" : ""}`}>{i.required ? "Wajib" : "Kalau ada"}</span>{i.status === "na" && <span className="pill">Tidak berlaku</span>}</div>
              {i.hint && <div className="subline">{i.hint}</div>}
              {linked.length > 0 && <div className="subline checklist-files">{linked.map(d => d.file_name).join(" · ")}</div>}
            </div>
            <div className="checklist-actions">
              <form action={toggleNotApplicable}>{hidden}<input type="hidden" name="item_id" value={i.id}/>
                <SubmitButton className="btn secondary small" pendingText="…">{i.status === "na" ? "Berlaku lagi" : "Tidak berlaku"}</SubmitButton></form>
              <form action={removeChecklistItem}>{hidden}<input type="hidden" name="item_id" value={i.id}/>
                <ConfirmButton message={`Hapus "${i.label}" dari daftar? Dokumen yang sudah diunggah tidak ikut terhapus.`} className="btn danger small" title="Hapus dari daftar"><Trash2 size={13}/></ConfirmButton></form>
            </div>
          </div>;
        })}
      </div>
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
