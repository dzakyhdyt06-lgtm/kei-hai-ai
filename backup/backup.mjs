// Backup KEI HAI AI: salin semua data tabel + foto/dokumen dari Supabase ke PC.
// Jalankan lewat backup.cmd. Pengaturan ada di backup-config.txt (jangan dibagikan).
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const BUCKET = "project-files";
const TABLES = ["project_types", "projects", "project_photos", "project_documents", "project_reports"];
const KEEP_SNAPSHOTS = 30;

const logLines = [];
const log = (msg) => { const line = `[${new Date().toLocaleString("sv-SE")}] ${msg}`; console.log(line); logLines.push(line); };

function readConfig() {
  const file = path.join(here, "backup-config.txt");
  if (!fs.existsSync(file)) throw new Error(`File ${file} tidak ditemukan.`);
  const cfg = {};
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i > 0) cfg[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"|"$/g, "");
  }
  if (!cfg.SUPABASE_URL) throw new Error("SUPABASE_URL belum diisi di backup-config.txt");
  if (!cfg.SUPABASE_SECRET_KEY || cfg.SUPABASE_SECRET_KEY.includes("TEMPEL")) throw new Error("SUPABASE_SECRET_KEY belum diisi di backup-config.txt");
  // Default di luar OneDrive supaya backup tidak ikut tersinkron ke cloud.
  cfg.BACKUP_DIR ||= process.platform === "win32" ? "C:\\Backup KEI HAI" : path.join(here, "Backup KEI HAI");
  return cfg;
}

const csvCell = (v) => {
  const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows) => {
  if (!rows.length) return "";
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
  return "﻿" + [cols.join(","), ...rows.map(r => cols.map(c => csvCell(r[c])).join(","))].join("\r\n");
};

async function fetchAll(supabase, table) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select("*").range(from, from + 999);
    if (error) throw new Error(`Tabel ${table}: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

async function listAll(supabase, prefix = "") {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(BUCKET).list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`Storage ${prefix || "/"}: ${error.message}`);
    for (const item of data) {
      const full = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) files.push(...await listAll(supabase, full)); // folder
      else files.push({ path: full, size: item.metadata?.size ?? null });
    }
    if (data.length < 1000) return files;
  }
}

const safeName = (s) => String(s || "").replace(/[<>:"/\\|?*\x00-\x1f]/g, "").replace(/\s+/g, " ").trim().slice(0, 80) || "tanpa-nama";

async function main() {
  const cfg = readConfig();
  const supabase = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const root = cfg.BACKUP_DIR;
  const stamp = new Date().toLocaleString("sv-SE").replace(/:/g, "").replace(" ", "_").slice(0, 15);
  const snapDir = path.join(root, "data", stamp);
  const filesDir = path.join(root, "file");
  fs.mkdirSync(snapDir, { recursive: true });
  fs.mkdirSync(filesDir, { recursive: true });
  log(`Backup ke ${root}`);

  // 1. Data tabel
  const data = {};
  for (const t of TABLES) {
    data[t] = await fetchAll(supabase, t);
    fs.writeFileSync(path.join(snapDir, `${t}.json`), JSON.stringify(data[t], null, 2));
    fs.writeFileSync(path.join(snapDir, `${t}.csv`), toCsv(data[t]));
    log(`Tabel ${t}: ${data[t].length} baris`);
  }

  // 2. File (foto & dokumen). Yang sudah ada dengan ukuran sama dilewati.
  const objects = await listAll(supabase);
  let downloaded = 0, skipped = 0, failed = 0, bytes = 0;
  for (const obj of objects) {
    const dest = path.join(filesDir, ...obj.path.split("/"));
    if (fs.existsSync(dest) && (obj.size == null || fs.statSync(dest).size === obj.size)) { skipped++; continue; }
    const { data: blob, error } = await supabase.storage.from(BUCKET).download(obj.path);
    if (error || !blob) { failed++; log(`GAGAL unduh ${obj.path}: ${error?.message ?? "kosong"}`); continue; }
    const buf = Buffer.from(await blob.arrayBuffer());
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    downloaded++; bytes += buf.length;
  }
  log(`File: ${objects.length} total, ${downloaded} baru (${(bytes / 1048576).toFixed(1)} MB), ${skipped} sudah ada, ${failed} gagal`);

  // 3. Daftar file yang mudah dibaca: file di storage -> project, jenis, judul
  const projName = new Map(data.projects.map(p => [p.id, p.name]));
  const rows = [
    ...data.project_photos.map(p => ({ project: projName.get(p.project_id), jenis: "foto", kategori: p.category, judul: p.caption_title, keterangan: p.caption_desc, waktu: p.taken_at, latitude: p.latitude, longitude: p.longitude, file: path.join("file", ...p.storage_path.split("/")) })),
    ...data.project_documents.map(d => ({ project: projName.get(d.project_id), jenis: "dokumen", kategori: d.doc_type, judul: d.title, keterangan: d.reference_no, waktu: d.created_at, latitude: "", longitude: "", file: path.join("file", ...d.storage_path.split("/")) })),
  ];
  fs.writeFileSync(path.join(root, "daftar-file.csv"), toCsv(rows));
  fs.writeFileSync(path.join(root, "daftar-project.csv"), toCsv(data.projects.map(p => ({ nama: p.name, customer: p.customer_name, lokasi: p.site_name, po: p.purchase_order_no, status: p.status, mulai: p.start_date, selesai: p.actual_end_date, folder_file: path.join("file", p.owner_id, p.id) }))));

  // 4. Simpan hanya 30 snapshot data terakhir (file foto/dokumen tidak dihapus)
  const snaps = fs.readdirSync(path.join(root, "data")).sort();
  for (const old of snaps.slice(0, Math.max(0, snaps.length - KEEP_SNAPSHOTS))) {
    fs.rmSync(path.join(root, "data", old), { recursive: true, force: true });
  }
  log(failed ? `SELESAI dengan ${failed} file gagal.` : "SELESAI tanpa error.");
  return failed ? 2 : 0;
}

let code = 1;
try {
  code = await main();
} catch (e) {
  const msg = e instanceof Error ? e.message : String(e);
  log(`ERROR: ${msg}`);
  if (/fetch failed|ENOTFOUND|ECONN/i.test(msg)) log("Cek koneksi internet. Kalau project Supabase di-pause (tidak dipakai seminggu), aktifkan lagi di dashboard Supabase.");
}
try { fs.appendFileSync(path.join(here, "backup-log.txt"), logLines.join("\r\n") + "\r\n"); } catch {}
process.exitCode = code;
