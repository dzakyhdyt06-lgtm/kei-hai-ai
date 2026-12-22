'use client';

import { PHOTO_CATEGORIES } from "@/lib/labels";
import { setPhotoCategory } from "@/app/projects/file-actions";

// Koreksi kategori foto satu klik (tersimpan langsung saat dipilih).
export function CategorySelect({ projectId, photoId, value }: { projectId: string; photoId: string; value: string }) {
  return <form action={setPhotoCategory} className="cat-select">
    <input type="hidden" name="project_id" value={projectId}/><input type="hidden" name="photo_id" value={photoId}/>
    <select name="category" defaultValue={value} aria-label="Kategori foto" onChange={e => e.currentTarget.form?.requestSubmit()}>
      {PHOTO_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
    </select>
  </form>;
}
