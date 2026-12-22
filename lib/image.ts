// Perkecil foto di browser sebelum upload: hemat kuota data di lapangan dan storage Supabase.
// Orientasi foto (EXIF) diluruskan; tidak ada crop, filter, atau retouch.

const MAX_SIDE = 2000;
const QUALITY = 0.85;

export type PreparedImage = { blob: Blob; width: number; height: number; type: string; ext: string };

export async function prepareImage(file: File, stamp?: string[]): Promise<PreparedImage> {
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bitmap = null;
  }
  if (!bitmap) {
    // Format yang tidak bisa dibaca browser (mis. HEIC di Chrome): kirim apa adanya jika aman.
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
      return { blob: file, width: 0, height: 0, type: file.type, ext: file.type.split("/")[1].replace("jpeg", "jpg") };
    }
    throw new Error(`Format ${file.type || "file"} tidak didukung. Ubah ke JPG di HP lalu upload ulang.`);
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser tidak bisa memproses gambar.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  if (stamp?.length) drawStamp(ctx, width, height, stamp);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", QUALITY));
  if (!blob) throw new Error("Gagal mengompres foto.");
  return { blob, width, height, type: "image/jpeg", ext: "jpg" };
}

// Cap waktu (dan lokasi) di pojok kiri bawah, di atas pita gelap transparan supaya tetap terbaca.
function drawStamp(ctx: CanvasRenderingContext2D, w: number, h: number, lines: string[]) {
  const size = Math.max(14, Math.round(Math.min(w, h) / 32));
  const pad = Math.round(size * 0.6);
  ctx.font = `600 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textBaseline = "top";
  const boxW = Math.min(w, Math.max(...lines.map(l => ctx.measureText(l).width)) + pad * 2);
  const lineH = Math.round(size * 1.3);
  const boxH = lines.length * lineH + pad * 2 - Math.round(size * 0.3);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, h - boxH, boxW, boxH);
  ctx.fillStyle = "#fff";
  lines.forEach((l, i) => ctx.fillText(l, pad, h - boxH + pad + i * lineH, w - pad * 2));
}

export function getCurrentPosition(timeoutMs = 10000): Promise<GeolocationPosition | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), {
      enableHighAccuracy: true,
      timeout: timeoutMs,
      maximumAge: 60000,
    });
  });
}
