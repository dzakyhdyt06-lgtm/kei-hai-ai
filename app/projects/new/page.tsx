import { ReportTypeField } from "@/components/report-type-field";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { createProject } from "@/app/projects/actions";
import { AppShell } from "@/components/app-shell";
import { REPORT_TEMPLATES } from "@/lib/checklist-templates";

export default async function NewProjectPage({searchParams}:{searchParams:Promise<{error?:string}>}) {
  const params=await searchParams;
  const supabase=await createClient();
  const user = await getAuthUser(supabase);
  if(!user) redirect("/login");
  // Riwayat: nama customer, lokasi, project, dan jenis laporan buatan sendiri yang pernah dipakai muncul sebagai saran.
  const [{ data: past }, { data: types }] = await Promise.all([
    supabase.from("projects").select("name,customer_name,site_name").order("created_at",{ascending:false}).limit(300),
    supabase.from("project_types").select("name"),
  ]);
  const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.map(x => (x ?? "").trim()).filter(Boolean))];
  const customers = uniq((past ?? []).map(r => r.customer_name as string | null));
  const sites = uniq((past ?? []).map(r => r.site_name as string | null));
  const names = uniq((past ?? []).map(r => r.name as string | null));
  const tplNames = new Set(REPORT_TEMPLATES.map(t => t.name.toLowerCase()));
  const pastTypes = uniq((types ?? []).map(r => r.name as string)).filter(n => !tplNames.has(n.toLowerCase()) && !["tank fabrication","forklift","field service"].includes(n.toLowerCase()));
  return <AppShell email={user.email||"Owner"} active="new"><div className="content">
    <div className="page-head"><div><div className="eyebrow">PROJECT SETUP</div><h1 className="page-title">Buat Project Baru</h1><p className="page-desc">Cukup nama dan jenis laporan. Dokumen dan foto diunggah setelahnya, AI yang membaca isinya.</p></div><Link href="/projects" className="btn secondary">Kembali</Link></div>
    <form action={createProject} className="form-card">
      {params.error&&<div className="alert">{params.error}</div>}
      <div className="form-grid">
        <div className="field full"><label htmlFor="name">NAMA PROJECT *</label><input id="name" name="name" required list="past-names" autoComplete="off" placeholder="Contoh: Tank Fabrication PT ABC"/></div>
        <ReportTypeField templates={REPORT_TEMPLATES} pastTypes={pastTypes}/>
        <div className="field"><label htmlFor="customer_name">CUSTOMER (OPSIONAL)</label><input id="customer_name" name="customer_name" list="past-customers" autoComplete="off" placeholder="Nama perusahaan customer"/></div>
      </div>
      <details className="more-fields"><summary>Data tambahan (opsional)</summary>
        <div className="form-grid" style={{marginTop:14}}>
          <div className="field"><label htmlFor="site_name">NAMA LOKASI / PLANT</label><input id="site_name" name="site_name" list="past-sites" autoComplete="off" placeholder="Contoh: Plant Cikarang"/></div>
          <div className="field"><label htmlFor="site_address">ALAMAT LOKASI</label><input id="site_address" name="site_address"/></div>
          <div className="field"><label htmlFor="purchase_order_no">PO NUMBER</label><input id="purchase_order_no" name="purchase_order_no"/></div>
          <div className="field"><label htmlFor="quotation_no">QUOTATION NUMBER</label><input id="quotation_no" name="quotation_no"/></div>
          <div className="field"><label htmlFor="start_date">TANGGAL MULAI</label><input id="start_date" name="start_date" type="date"/></div>
          <div className="field"><label htmlFor="target_end_date">TARGET SELESAI</label><input id="target_end_date" name="target_end_date" type="date"/></div>
          <div className="field full"><label htmlFor="description">DESKRIPSI</label><textarea id="description" name="description"/></div>
        </div>
      </details>
      <div className="form-actions"><Link href="/projects" className="btn secondary">Batal</Link><button className="btn" type="submit">Simpan Project →</button></div>
      <datalist id="past-names">{names.map(n => <option key={n} value={n}/>)}</datalist>
      <datalist id="past-customers">{customers.map(n => <option key={n} value={n}/>)}</datalist>
      <datalist id="past-sites">{sites.map(n => <option key={n} value={n}/>)}</datalist>
    </form>
  </div></AppShell>;
}
