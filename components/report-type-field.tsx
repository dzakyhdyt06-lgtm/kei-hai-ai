"use client";

import { useState } from "react";
import type { ReportTemplate } from "@/lib/checklist-templates";

// Pilihan jenis laporan: template siap pakai, atau "Isi sendiri" untuk jenis lain (tanpa daftar dokumen otomatis).
export function ReportTypeField({ templates }: { templates: ReportTemplate[] }) {
  const [value, setValue] = useState("");
  const custom = value === "__custom";
  return <div className="field"><label htmlFor="report_template">JENIS LAPORAN *</label>
    <select id="report_template" name="report_template" required value={value} onChange={e => setValue(e.target.value)}>
      <option value="" disabled>Pilih jenis laporan…</option>
      {templates.map(t => <option key={t.key} value={t.key}>{t.name}</option>)}
      <option value="__custom">Isi sendiri…</option>
    </select>
    {custom && <input name="project_type_name" required maxLength={60} placeholder="Tulis jenis laporan, contoh: Servis Forklift" style={{ marginTop: 8 }} autoFocus/>}
    <div className="subline">{custom ? "Jenis laporan buatan sendiri tidak punya daftar dokumen otomatis. Dokumennya tetap bisa diunggah seperti biasa." : "Daftar dokumen yang harus disiapkan langsung muncul setelah project dibuat."}</div>
  </div>;
}
