// Perkecil foto di browser sebelum upload: hemat kuota data di lapangan dan storage Supabase.
// Orientasi foto (EXIF) diluruskan; tidak ada crop, filter, atau retouch.

const MAX_SIDE = 2000;
const QUALITY = 0.85;

export type PreparedImage = { blob: Blob; width: number; height: number; type: string; ext: string };

export async function prepareImage(file: File): Promise<PreparedImage> {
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
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", QUALITY));
  if (!blob) throw new Error("Gagal mengompres foto.");
  return { blob, width, height, type: "image/jpeg", ext: "jpg" };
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
