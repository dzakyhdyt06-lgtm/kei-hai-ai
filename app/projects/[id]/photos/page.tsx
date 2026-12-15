import { ImageOff, MapPin, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ProjectHeader, ProjectTabs } from "@/components/project-tabs";
import { PhotoUploader } from "@/components/photo-uploader";
import { ConfirmButton, SubmitButton } from "@/components/confirm-button";
import { deletePhoto, updatePhoto } from "@/app/projects/file-actions";
import { loadProject } from "@/lib/projects";
import { PHOTO_CATEGORIES, STORAGE_BUCKET } from "@/lib/labels";
import type { ProjectPhoto } from "@/lib/types";

export const maxDuration = 60; // membaca dokumen lewat AI bisa lebih dari 10 detik

const fmt = (iso: string | null) => iso
  ? new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })
  : "Waktu tidak diketahui";

export default async function PhotosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, project: p } = await loadProject(id);
  const { data, error } = await supabase.from("project_photos").select("*")
    .eq("project_id", id).order("sort_order").order("taken_at", { ascending: true, nullsFirst: false });
  const photos = (data ?? []) as ProjectPhoto[];
  const signed = photos.length
    ? (await supabase.storage.from(STORAGE_BUCKET).createSignedUrls(photos.map(x => x.storage_path), 3600)).data ?? []
    : [];
  const urlOf = new Map(signed.filter(s => s.path && s.signedUrl).map(s => [s.path as string, s.signedUrl]));

  return <AppShell email={user.email || "Owner"} active="projects"><div className="content">
    <ProjectHeader id={p.id} name={p.name} eyebrow="DOKUMENTASI FOTO" sub={`${photos.length} foto · dikelompokkan per kategori sesuai bagian laporan`}/>
    <ProjectTabs id={p.id} active="photos" counts={{ photos: photos.length }}/>
    <PhotoUploader projectId={p.id} userId={user.id}/>
    {error && <div className="alert">{error.message}</div>}
    {!photos.length && <div className="panel empty"><div className="empty-icon"><ImageOff size={22}/></div><strong>Belum ada foto</strong><p>Ambil foto langsung dari kamera HP atau pilih dari galeri.</p></div>}
    {PHOTO_CATEGORIES.map(cat => {
      const list = photos.filter(x => x.category === cat.value);
      if (!list.length) return null;
      return <section key={cat.value} className="photo-group">
        <h2 className="group-title">{cat.label} <span className="pill">{list.length}</span></h2>
        <div className="photo-grid">
          {list.map(ph => {
            const url = urlOf.get(ph.storage_path) ?? undefined;
            return <article key={ph.id} className={`photo-card ${ph.include_in_report ? "" : "excluded"}`}>
              <a href={url} target="_blank" rel="noreferrer" className="photo-thumb">
                {/* eslint-disable-next-line @next/next/no-img-element -- URL bertanda tangan dari Supabase, bukan aset statis */}
                {url ? <img src={url} alt={ph.caption_title || "Foto project"} loading="lazy"/> : <ImageOff size={20}/>}
              </a>
              <div className="photo-meta">
                <span>{fmt(ph.taken_at)}</span>
                {ph.latitude != null && ph.longitude != null
                  ? <a href={`https://www.google.com/maps?q=${ph.latitude},${ph.longitude}`} target="_blank" rel="noreferrer" className="gps"><MapPin size={11}/>{ph.latitude.toFixed(5)}, {ph.longitude.toFixed(5)}</a>
                  : <span className="muted">Tanpa GPS</span>}
              </div>
              <form action={updatePhoto} className="photo-form">
                <input type="hidden" name="project_id" value={p.id}/><input type="hidden" name="photo_id" value={ph.id}/>
                <select name="category" defaultValue={ph.category} aria-label="Kategori">{PHOTO_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
                <input name="caption_title" defaultValue={ph.caption_title ?? ""} placeholder="Judul (mis. Shell Fit-up)" maxLength={60} aria-label="Judul caption"/>
                <textarea name="caption_desc" defaultValue={ph.caption_desc ?? ""} placeholder="Keterangan singkat apa yang terlihat" maxLength={200} rows={2} aria-label="Keterangan"/>
                <label className="check small"><input type="checkbox" name="include_in_report" defaultChecked={ph.include_in_report}/> Masukkan ke laporan</label>
                <div className="photo-actions"><SubmitButton className="btn secondary small" pendingText="…">Simpan</SubmitButton></div>
              </form>
              <form action={deletePhoto} className="photo-delete">
                <input type="hidden" name="project_id" value={p.id}/><input type="hidden" name="photo_id" value={ph.id}/>
                <ConfirmButton message="Hapus foto ini secara permanen?" className="btn danger small" title="Hapus foto"><Trash2 size={13}/></ConfirmButton>
              </form>
            </article>;
          })}
        </div>
      </section>;
    })}
  </div></AppShell>;
}
