import { ImageOff, MapPin, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ProjectHeader, ProjectTabs } from "@/components/project-tabs";
import { PhotoUploader } from "@/components/photo-uploader";
import { ConfirmButton } from "@/components/confirm-button";
import { CategorySelect } from "@/components/category-select";
import { deletePhoto } from "@/app/projects/file-actions";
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
    <ProjectHeader id={p.id} name={p.name} eyebrow="DOKUMENTASI FOTO" sub={`${photos.length} foto · kategori dan caption dibuat AI saat Generate laporan`}/>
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
              <div className="photo-caption">
                {ph.caption_title ? <><strong>{ph.caption_title}</strong><span>{ph.caption_desc}</span></> : <span className="muted">Caption dibuat AI saat laporan digenerate.</span>}
              </div>
              <CategorySelect projectId={p.id} photoId={ph.id} value={ph.category}/>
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
