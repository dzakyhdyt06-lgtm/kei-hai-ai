"use client";

import { useState } from "react";
import type { ReportTemplate } from "@/lib/checklist-templates";

// Pilihan jenis laporan: template siap pakai, atau "Isi sendiri" untuk jenis lain (tanpa daftar dokumen otomatis).
export function ReportTypeField({ templates, pastTypes = [] }: { templates: ReportTemplate[]; pastTypes?: string[] }) {
  const [value, setValue] = useState("");
  const custom = value === "__custom";
  const past = value.startsWith("__past:") ? value.slice(7) : null;
  return <div className="field"><label htmlFor="report_template">JENIS LAPORAN *</label>
    <select id="report_template" name="report_template" required value={value} onChange={e => setValue(e.target.value)}>
      <option value="" disabled>Pilih jenis laporan…</option>
      {templates.map(t => <option key={t.key} value={t.key}>{t.name}</option>)}
      {pastTypes.map(n => <option key={n} value={`__past:${n}`}>{n}</option>)}
      <option value="__custom">Isi sendiri…</option>
    </select>
    {past && <input type="hidden" name="project_type_name" value={past}/>}
    {custom && <input name="project_type_name" required maxLength={60} placeholder="Tulis jenis laporan, contoh: Servis Forklift" style={{ marginTop: 8 }} autoFocus/>}
    <div className="subline">{custom || past ? "Jenis laporan buatan sendiri tidak punya daftar dokumen otomatis. Dokumennya tetap bisa diunggah seperti biasa." : "Daftar dokumen yang harus disiapkan langsung muncul setelah project dibuat."}</div>
  </div>;
}
