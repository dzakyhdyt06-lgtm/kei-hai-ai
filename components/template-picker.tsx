'use client';

import { useFormStatus } from "react-dom";

function Select({ defaultValue, options }: { defaultValue: string; options: { key: string; name: string }[] }) {
  const { pending } = useFormStatus();
  return <>
    <select id="tpl" name="template" defaultValue={defaultValue} disabled={pending} required
      onChange={e => e.currentTarget.form?.requestSubmit()}>
      <option value="" disabled>Pilih jenis laporan…</option>
      {options.map(o => <option key={o.key} value={o.key}>{o.name}</option>)}
    </select>
    {pending && <span className="subline">Menyiapkan daftar dokumen…</span>}
  </>;
}

// Memilih jenis laporan langsung menerapkan template, tanpa tombol terpisah.
export function TemplatePicker({ action, projectId, defaultValue, options }: {
  action: (formData: FormData) => void | Promise<void>; projectId: string; defaultValue: string; options: { key: string; name: string }[];
}) {
  return <form action={action} className="checklist-pick">
    <input type="hidden" name="project_id" value={projectId}/>
    <div className="field"><label htmlFor="tpl">JENIS LAPORAN</label><Select defaultValue={defaultValue} options={options}/></div>
  </form>;
}
