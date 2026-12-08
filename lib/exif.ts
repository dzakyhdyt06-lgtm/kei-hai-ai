// Pembaca EXIF minimal untuk JPEG: waktu jepret (DateTimeOriginal) dan koordinat GPS.
// Foto dari WhatsApp biasanya sudah tidak punya EXIF; foto kamera langsung biasanya punya.

export type ExifInfo = { takenAt?: Date; latitude?: number; longitude?: number };

export async function readExif(file: Blob): Promise<ExifInfo> {
  try {
    const buf = await file.slice(0, 256 * 1024).arrayBuffer();
    const view = new DataView(buf);
    if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return {};
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset);
      const size = view.getUint16(offset + 2);
      if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966) { // "Exif"
        return parseTiff(view, offset + 10);
      }
      if ((marker & 0xff00) !== 0xff00 || size < 2) break;
      offset += 2 + size;
    }
  } catch {
    // EXIF rusak atau tidak terbaca: abaikan saja.
  }
  return {};
}

function parseTiff(view: DataView, start: number): ExifInfo {
  const little = view.getUint16(start) === 0x4949;
  const u16 = (o: number) => view.getUint16(o, little);
  const u32 = (o: number) => view.getUint32(o, little);
  if (u16(start + 2) !== 42) return {};

  const readIfd = (ifdOffset: number) => {
    const entries = new Map<number, { type: number; count: number; valueOffset: number }>();
    const base = start + ifdOffset;
    if (base + 2 > view.byteLength) return entries;
    const n = u16(base);
    for (let i = 0; i < n; i++) {
      const e = base + 2 + i * 12;
      if (e + 12 > view.byteLength) break;
      entries.set(u16(e), { type: u16(e + 2), count: u32(e + 4), valueOffset: e + 8 });
    }
    return entries;
  };
  const dataAt = (entry: { type: number; count: number; valueOffset: number }) => {
    const unit = entry.type === 5 ? 8 : entry.type === 3 ? 2 : entry.type === 4 ? 4 : 1;
    return entry.count * unit > 4 ? start + u32(entry.valueOffset) : entry.valueOffset;
  };
  const ascii = (entry?: { type: number; count: number; valueOffset: number }) => {
    if (!entry) return undefined;
    const at = dataAt(entry);
    let s = "";
    for (let i = 0; i < entry.count - 1 && at + i < view.byteLength; i++) s += String.fromCharCode(view.getUint8(at + i));
    return s;
  };
  const rationals = (entry?: { type: number; count: number; valueOffset: number }) => {
    if (!entry || entry.type !== 5) return undefined;
    const at = dataAt(entry);
    const out: number[] = [];
    for (let i = 0; i < entry.count; i++) {
      const den = u32(at + i * 8 + 4);
      out.push(den ? u32(at + i * 8) / den : 0);
    }
    return out;
  };

  const info: ExifInfo = {};
  const ifd0 = readIfd(u32(start + 4));

  const exifPtr = ifd0.get(0x8769);
  if (exifPtr) {
    const raw = ascii(readIfd(u32(exifPtr.valueOffset)).get(0x9003));
    const m = raw?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
    if (m) {
      // Waktu EXIF tidak membawa zona waktu; dianggap waktu lokal perangkat.
      const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
      if (!Number.isNaN(d.getTime()) && d.getFullYear() > 1990) info.takenAt = d;
    }
  }

  const gpsPtr = ifd0.get(0x8825);
  if (gpsPtr) {
    const gps = readIfd(u32(gpsPtr.valueOffset));
    const lat = rationals(gps.get(2));
    const lng = rationals(gps.get(4));
    if (lat?.length === 3 && lng?.length === 3) {
      const toDeg = (v: number[]) => v[0] + v[1] / 60 + v[2] / 3600;
      let latitude = toDeg(lat);
      let longitude = toDeg(lng);
      if (ascii(gps.get(1)) === "S") latitude = -latitude;
      if (ascii(gps.get(3)) === "W") longitude = -longitude;
      if (latitude !== 0 || longitude !== 0) Object.assign(info, { latitude, longitude });
    }
  }
  return info;
}
