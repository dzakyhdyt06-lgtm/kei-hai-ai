'use client';

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, MapPin, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { prepareImage, getCurrentPosition } from "@/lib/image";
import { readExif } from "@/lib/exif";
import { STORAGE_BUCKET } from "@/lib/labels";
import { autoFillPhotos } from "@/app/projects/autofill-actions";

type Item = { name: string; state: "waiting" | "uploading" | "done" | "error"; message?: string };

export function PhotoUploader({ projectId, userId }: { projectId: string; userId: string }) {
  const router = useRouter();
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [useDeviceGps, setUseDeviceGps] = useState(true);
  const [stampOn, setStampOn] = useState(true);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const setItem = (i: number, patch: Partial<Item>) =>
    setItems(prev => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));

  async function handleFiles(list: FileList | null, fromCamera: boolean) {
    const files = Array.from(list ?? []).filter(f => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (!files.length) return;
    setBusy(true);
    setNotice(null);
    setItems(files.map(f => ({ name: f.name, state: "waiting" })));

    // Lokasi perangkat hanya dipakai bila foto tidak membawa GPS sendiri.
    // Untuk foto dari kamera langsung, lokasi sekarang = lokasi jepret.
    let device: GeolocationPosition | null = null;
    if (useDeviceGps) {
      device = await getCurrentPosition();
      if (!device) setNotice("Lokasi perangkat tidak tersedia (izin ditolak atau GPS mati). Foto tetap diupload tanpa lokasi perangkat.");
    }

    const supabase = createClient();
    let ok = 0;
    const newIds: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setItem(i, { state: "uploading" });
      try {
        const exif = await readExif(file);
        const hasExifGps = exif.latitude != null && exif.longitude != null;
        const gps = hasExifGps
          ? { latitude: exif.latitude, longitude: exif.longitude, accuracy_m: null }
          : device ? { latitude: device.coords.latitude, longitude: device.coords.longitude, accuracy_m: device.coords.accuracy } : {};
        const takenAt = exif.takenAt ?? (fromCamera ? new Date() : new Date(file.lastModified));
        // Foto dari kamera diberi cap waktu (dan koordinat bila ada) di pojok kiri bawah.
        const stamp = fromCamera && stampOn ? [
          takenAt.toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Jakarta" }).replace(/\./g, ":") + " WIB",
          ...(gps.latitude != null && gps.longitude != null ? [`${Number(gps.latitude).toFixed(5)}, ${Number(gps.longitude).toFixed(5)}`] : []),
        ] : undefined;
        const img = await prepareImage(file, stamp);
        const path = `${userId}/${projectId}/photos/${crypto.randomUUID()}.${img.ext}`;
        const up = await supabase.storage.from(STORAGE_BUCKET).upload(path, img.blob, { contentType: img.type, upsert: false });
        if (up.error) throw new Error(up.error.message);

        const row: Record<string, unknown> = {
          project_id: projectId,
          owner_id: userId,
          storage_path: path,
          category: "site", // kategori sebenarnya ditentukan AI setelah foto dibaca
          taken_at: takenAt.toISOString(),
          width: img.width || null,
          height: img.height || null,
          ...gps,
        };
        let ins: { error: { message: string } | null; data: { id: string } | null } = await supabase.from("project_photos").insert({ ...row, original_name: file.name.slice(0, 200) }).select("id").single();
        // Kolom original_name baru ada setelah schema-v4 dijalankan; sebelum itu simpan tanpa nama.
        if (ins.error && /original_name/.test(ins.error.message)) ins = await supabase.from("project_photos").insert(row).select("id").single();
        if (ins.error) {
          await supabase.storage.from(STORAGE_BUCKET).remove([path]);
          throw new Error(ins.error.message);
        }
        ok++;
        if (ins.data?.id) newIds.push(ins.data.id);
        setItem(i, { state: "done" });
      } catch (e) {
        setItem(i, { state: "error", message: e instanceof Error ? e.message : "Gagal upload" });
      }
    }
    // Caption foto diisi otomatis oleh AI (4 foto per panggilan). Caption yang sudah ada tidak ditimpa.
    if (newIds.length) {
      setNotice("Membaca foto (kategori dan caption otomatis)…");
      let failed = "";
      for (let i = 0; i < newIds.length; i += 4) {
        const r = await autoFillPhotos(projectId, newIds.slice(i, i + 4), true);
        if (!r.ok) { failed = r.reason === "no_key" ? "Foto tersimpan. Caption otomatis belum aktif (kunci AI belum dipasang)." : `Foto tersimpan. ${r.message ?? "Caption belum terisi otomatis."}`; break; }
      }
      setNotice(failed);
    }
    setBusy(false);
    if (galleryRef.current) galleryRef.current.value = "";
    if (cameraRef.current) cameraRef.current.value = "";
    if (ok) router.refresh();
  }

  return <section className="panel uploader">
    <div className="panel-head"><div><div className="panel-title">Upload Foto</div><div className="subline">Foto otomatis diperkecil (maks. 2000 px). Lokasi diambil dari GPS di foto, atau dari HP Anda.</div></div></div>
    <div className="uploader-row">
      <label className="check"><input type="checkbox" checked={stampOn} onChange={e => setStampOn(e.target.checked)} disabled={busy}/> Cap waktu dan lokasi di foto dari kamera</label>
      <label className="check"><input type="checkbox" checked={useDeviceGps} onChange={e => setUseDeviceGps(e.target.checked)} disabled={busy}/><MapPin size={14}/> Pakai lokasi HP jika foto tidak punya GPS</label>
    </div>
    <div className="uploader-actions">
      <button type="button" className="btn" disabled={busy} onClick={() => cameraRef.current?.click()}><Camera size={15}/> Ambil Foto</button>
      <button type="button" className="btn secondary" disabled={busy} onClick={() => galleryRef.current?.click()}><ImagePlus size={15}/> Pilih dari Galeri</button>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={e => handleFiles(e.target.files, true)}/>
      <input ref={galleryRef} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={e => handleFiles(e.target.files, false)}/>
    </div>
    {notice && <div className="alert info" style={{marginTop:14}}>{notice}</div>}
    {items.length > 0 && <ul className="upload-list">
      {items.map((it, i) => <li key={i} className={it.state}>
        {it.state === "uploading" ? <Loader2 size={14} className="spin"/> : it.state === "done" ? <CheckCircle2 size={14}/> : it.state === "error" ? <XCircle size={14}/> : <span className="dot"/>}
        <span className="name">{it.name}</span>{it.message && <span className="msg">{it.message}</span>}
      </li>)}
    </ul>}
  </section>;
}
