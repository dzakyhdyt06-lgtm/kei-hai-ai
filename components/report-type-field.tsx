"use client";

import { useState } from "react";
import type { ReportTemplate } from "@/lib/checklist-templates";

// Pilihan jenis laporan: template siap pakai, jenis yang pernah dibuat, atau "Lainnya" (kolom yang sama berubah jadi isian teks).
export function ReportTypeField({ templates, pastTypes = [] }: { templates: ReportTemplate[]; pastTypes?: string[] }) {
  const [value, setValue] = useState("");
  const [custom, setCustom] = useState(false);
  const past = value.startsWith("__past:") ? value.slice(7) : null;
  return <div className="field"><label htmlFor="report_template">JENIS LAPORAN *</label>
    {custom
      ? <>
          <input type="hidden" name="report_template" value="__custom"/>
          <input id="report_template" name="project_type_name" required maxLength={60} autoFocus autoComplete="off" placeholder="Tulis jenis laporan, contoh: Servis Forklift"/>
          <button type="button" className="text-link" style={{ background: "none", border: 0, padding: 0, marginTop: 6, cursor: "pointer", textAlign: "left" }}
            onClick={() => { setCustom(false); setValue(""); }}>← Pilih dari daftar</button>
        </>
      : <select id="report_template" name="report_template" required value={value}
          onChange={e => { if (e.target.value === "__custom") { setCustom(true); setValue(""); } else setValue(e.target.value); }}>
          <option value="" disabled>Pilih jenis laporan…</option>
          {templates.map(t => <option key={t.key} value={t.key}>{t.name}</option>)}
          {pastTypes.map(n => <option key={n} value={`__past:${n}`}>{n}</option>)}
          <option value="__custom">Lainnya</option>
        </select>}
    {past && <input type="hidden" name="project_type_name" value={past}/>}
    <div className="subline">{custom || past ? "Jenis laporan di luar daftar tidak punya daftar dokumen otomatis. Dokumennya tetap bisa diunggah seperti biasa." : "Daftar dokumen yang harus disiapkan langsung muncul setelah project dibuat."}</div>
  </div>;
}
