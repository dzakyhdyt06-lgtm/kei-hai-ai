import type { Project } from "@/lib/types";

type Defaults = Partial<Pick<Project,
  "name" | "project_type_id" | "customer_name" | "site_name" | "site_address" |
  "purchase_order_no" | "quotation_no" | "start_date" | "target_end_date" |
  "actual_end_date" | "description">> & { project_type_name?: string | null };

// Isian form project, dipakai halaman "Buat Project" dan "Edit Project".
export function ProjectFormFields({ defaults = {}, showActualEnd = false }: {
  defaults?: Defaults;
  showActualEnd?: boolean;
}) {
  const v = (value: string | null | undefined) => value ?? "";
  return <div className="form-grid">
    <div className="field full"><label htmlFor="name">NAMA PROJECT *</label><input id="name" name="name" required defaultValue={v(defaults.name)} placeholder="Contoh: Tank Fabrication PT ABC"/></div>
    <div className="field"><label htmlFor="project_type_name">JENIS PROJECT *</label><input id="project_type_name" name="project_type_name" required maxLength={60} defaultValue={v(defaults.project_type_name)} placeholder="Contoh: Tank Fabrication, Forklift, Instalasi Pipa" autoComplete="off"/></div>
    <div className="field"><label htmlFor="customer_name">CUSTOMER</label><input id="customer_name" name="customer_name" defaultValue={v(defaults.customer_name)} placeholder="Nama perusahaan customer"/></div>
    <div className="field"><label htmlFor="site_name">NAMA LOKASI / PLANT</label><input id="site_name" name="site_name" defaultValue={v(defaults.site_name)} placeholder="Contoh: Plant Cikarang"/></div>
    <div className="field"><label htmlFor="site_address">ALAMAT LOKASI</label><input id="site_address" name="site_address" defaultValue={v(defaults.site_address)} placeholder="Alamat lokasi project"/></div>
    <div className="field"><label htmlFor="purchase_order_no">PO NUMBER</label><input id="purchase_order_no" name="purchase_order_no" defaultValue={v(defaults.purchase_order_no)} placeholder="Nomor purchase order"/></div>
    <div className="field"><label htmlFor="quotation_no">QUOTATION NUMBER</label><input id="quotation_no" name="quotation_no" defaultValue={v(defaults.quotation_no)} placeholder="Nomor quotation"/></div>
    <div className="field"><label htmlFor="start_date">TANGGAL MULAI</label><input id="start_date" name="start_date" type="date" defaultValue={v(defaults.start_date)}/></div>
    <div className="field"><label htmlFor="target_end_date">TARGET SELESAI</label><input id="target_end_date" name="target_end_date" type="date" defaultValue={v(defaults.target_end_date)}/></div>
    {showActualEnd && <div className="field"><label htmlFor="actual_end_date">TANGGAL SELESAI AKTUAL</label><input id="actual_end_date" name="actual_end_date" type="date" defaultValue={v(defaults.actual_end_date)}/></div>}
    <div className="field full"><label htmlFor="description">DESKRIPSI PROJECT</label><textarea id="description" name="description" defaultValue={v(defaults.description)} placeholder="Jelaskan ringkasan pekerjaan, unit, kapasitas, atau ruang lingkup awal..."/></div>
  </div>;
}
