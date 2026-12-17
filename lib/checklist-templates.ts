import type { DocumentType } from "@/lib/types";

export type TemplateItem = { key: string; label: string; docType: DocumentType; required: boolean; hint?: string };
export type ReportTemplate = { key: string; name: string; description: string; photos: string; items: TemplateItem[] };

// Disusun dari tiga contoh laporan Kei Hai: Biofilter Ducting, RPT-FAB-091 (tank), dan Dye Penetrant MSD10.
const COMMON_HINT_PRICE = "Harga disensor sebelum masuk laporan.";

export const REPORT_TEMPLATES: ReportTemplate[] = [
  {
    key: "fab_install",
    name: "Fabrikasi & Instalasi",
    description: "Contoh: Biofilter Ducting, penggantian ducting, instalasi di site.",
    photos: "Foto: before dan after, fabrikasi di workshop, instalasi di site.",
    items: [
      { key: "po", label: "Purchase Order (PO)", docType: "po", required: true, hint: COMMON_HINT_PRICE },
      { key: "quotation", label: "Quotation", docType: "quotation", required: true, hint: COMMON_HINT_PRICE },
      { key: "drawing", label: "Drawing / gambar teknik", docType: "drawing", required: true, hint: "Semua sheet, revisi yang berlaku." },
      { key: "mtc", label: "Material Test Certificate (MTC)", docType: "mtc", required: true, hint: "Untuk semua material utama." },
      { key: "welder", label: "Sertifikat juru las + lisensi K3", docType: "personnel", required: true },
      { key: "scaffold", label: "Sertifikat scaffolder / work at height + lisensi K3", docType: "personnel", required: false, hint: "Kalau ada pekerjaan di ketinggian." },
      { key: "crane_operator", label: "Lisensi K3 operator crane", docType: "personnel", required: false, hint: "Kalau pakai crane." },
      { key: "jsea", label: "JSEA", docType: "other", required: true, hint: "Job Safety and Environmental Analysis." },
      { key: "crane_docs", label: "Dokumen crane: izin pakai, pemeriksaan berkala, laporan PJK3", docType: "other", required: false, hint: "Kalau pakai crane." },
    ],
  },
  {
    key: "tank_fab",
    name: "Fabrikasi Tank / Bejana",
    description: "Contoh: RPT-FAB-091 Sand & Carbon Filter Tank.",
    photos: "Foto: before dan after, material, workshop, pengiriman, pembongkaran, pemasangan, hydrotest.",
    items: [
      { key: "po", label: "Purchase Order (PO)", docType: "po", required: true, hint: COMMON_HINT_PRICE },
      { key: "quotation", label: "Quotation", docType: "quotation", required: true, hint: COMMON_HINT_PRICE },
      { key: "drawing", label: "Drawing / gambar teknik", docType: "drawing", required: true },
      { key: "jsea", label: "JSEA", docType: "other", required: true },
      { key: "flowchart", label: "Work flowchart", docType: "other", required: true },
      { key: "ppe", label: "APD dan kontrol kerja", docType: "other", required: true, hint: "Personal Protective Equipment and Work Controls." },
      { key: "mtc", label: "MTC semua material (plat, pipa, flange)", docType: "mtc", required: true },
      { key: "welder", label: "Sertifikat juru las + lisensi K3", docType: "personnel", required: true },
      { key: "confined", label: "Sertifikat confined space", docType: "personnel", required: false, hint: "Kalau ada kerja di dalam tank." },
      { key: "calc", label: "Laporan perhitungan (satu per tank)", docType: "calculation", required: true },
      { key: "pjk3_letter", label: "Surat inspeksi dan pengujian dari PJK3", docType: "inspection", required: true, hint: "Termasuk surat sementara kalau sertifikat belum terbit." },
      { key: "hydrotest", label: "Catatan hydrotest bertanda tangan", docType: "inspection", required: false, hint: "Di laporan contoh tidak ada. Kalau tidak ada, laporan menulis tidak disertakan." },
      { key: "kemnaker", label: "Sertifikat Kemnaker", docType: "kemnaker", required: false, hint: "Atau catat statusnya kalau masih proses." },
    ],
  },
  {
    key: "ndt_pt",
    name: "NDT / Dye Penetrant",
    description: "Contoh: Dye Penetrant Inspection MSD10 Chamber and Cyclone Tanks.",
    photos: "Foto: kondisi alat sebelum dan sesudah, foto merah (penetrant) dan putih (developer) per titik, foto perbaikan dan retest.",
    items: [
      { key: "technician", label: "Sertifikat kualifikasi teknisi PT (Level II)", docType: "personnel", required: true, hint: "Metode, level, tanggal ujian, masa berlaku." },
      { key: "sds_cleaner", label: "SDS cleaner / remover", docType: "other", required: true, hint: "Safety Data Sheet." },
      { key: "sds_penetrant", label: "SDS penetrant", docType: "other", required: true },
      { key: "sds_developer", label: "SDS developer", docType: "other", required: true },
      { key: "point_register", label: "Register titik inspeksi", docType: "inspection", required: true, hint: "Area, nomor titik, foto merah dan putih per titik." },
      { key: "parameters", label: "Parameter lapangan", docType: "inspection", required: true, hint: "Metode, persiapan permukaan, dwell time, suhu." },
      { key: "repair_retest", label: "Catatan perbaikan dan retest", docType: "inspection", required: false, hint: "Kalau ada titik yang diperbaiki." },
      { key: "procedure", label: "Prosedur dan kriteria akseptansi", docType: "other", required: false, hint: "Di laporan contoh tidak tersedia. Kalau ada, sebut edisi dan acuannya." },
    ],
  },
];

export const templateByKey = (key: string | null | undefined) => REPORT_TEMPLATES.find(t => t.key === key) ?? null;
