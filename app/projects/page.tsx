import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, FolderKanban, Search } from "lucide-react";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { PROJECT_STATUSES, isProjectStatus, statusLabel, statusPillClass } from "@/lib/status";
import type { ProjectListItem, ProjectType } from "@/lib/types";

type Filters = { q?: string; status?: string; type?: string };

// Buang karakter yang punya arti khusus di filter PostgREST (koma, kurung, wildcard).
function cleanSearch(value: string): string {
  return value.replace(/[,()%*\\:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<Filters> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if(!user) redirect("/login");

  const q = cleanSearch(params.q ?? "");
  const status = params.status === "all" || params.status === "open" || isProjectStatus(params.status ?? "") ? params.status! : "";
  const { data: typeRows } = await supabase.from("project_types").select("id,code,name").order("name");
  const types = (typeRows ?? []) as ProjectType[];
  const typeId = types.some(t => t.id === params.type) ? params.type! : "";

  let query = supabase.from("projects")
    .select("id,name,customer_name,status,start_date,created_at,project_types(name)")
    .order("created_at",{ascending:false});
  if (q) {
    const like = `%${q}%`;
    query = query.or(`name.ilike.${like},customer_name.ilike.${like},site_name.ilike.${like},purchase_order_no.ilike.${like},quotation_no.ilike.${like}`);
  }
  // Default: project yang diarsipkan disembunyikan, kecuali difilter khusus.
  if (status === "") query = query.neq("status", "archived");
  else if (status === "open") query = query.in("status", ["draft", "in_progress"]);
  else if (status !== "all") query = query.eq("status", status);
  if (typeId) query = query.eq("project_type_id", typeId);

  const {data,error} = await query;
  // Tanpa tipe hasil generate, Supabase menganggap relasi sebagai array; saat runtime berupa objek.
  const projects = (data ?? []) as unknown as ProjectListItem[];
  const filtered = Boolean(q || status || typeId);

  return <AppShell email={user.email||"Owner"} active="projects"><div className="content">
    <div className="page-head"><div><div className="eyebrow">PROJECT DATABASE</div><h1 className="page-title">My Projects</h1><p className="page-desc">Semua pekerjaan tersimpan dalam workspace pribadi Anda.</p></div><Link href="/projects/new" className="btn"><Plus size={15}/> New Project</Link></div>

    <form className="filter-bar" action="/projects" method="get" role="search">
      <div className="field search-field"><label htmlFor="q">CARI PROJECT</label><div className="input-icon"><Search size={14}/><input id="q" name="q" type="search" defaultValue={q} placeholder="Nama, customer, lokasi, PO, atau quotation"/></div></div>
      <div className="field"><label htmlFor="status">STATUS</label><select id="status" name="status" defaultValue={status}><option value="">Aktif (tanpa arsip)</option><option value="open">Sedang dikerjakan (draft + proses)</option><option value="all">Semua status</option>{PROJECT_STATUSES.map(s=><option key={s} value={s}>{statusLabel(s)}</option>)}</select></div>
      <div className="field"><label htmlFor="type">JENIS</label><select id="type" name="type" defaultValue={typeId}><option value="">Semua jenis</option>{types.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
      <div className="filter-actions"><button className="btn" type="submit">Terapkan</button>{filtered&&<Link href="/projects" className="btn secondary">Reset</Link>}</div>
    </form>

    <section className="panel"><div className="panel-head"><div className="panel-title">{filtered?"Hasil Pencarian":"Daftar Project"} <span className="pill">{projects.length}</span></div></div>
    {error?<div className="alert">{error.message}</div>:projects.length?<table className="table"><thead><tr><th>NAMA PROJECT</th><th>CUSTOMER</th><th>JENIS</th><th>TANGGAL MULAI</th><th>STATUS</th></tr></thead><tbody>{projects.map(p=><tr key={p.id}><td><Link className="project-name" href={`/projects/${p.id}`}>{p.name}</Link><div className="subline">{p.id.slice(0,8).toUpperCase()}</div></td><td>{p.customer_name||"—"}</td><td>{p.project_types?.name||"—"}</td><td>{p.start_date?new Date(p.start_date).toLocaleDateString("id-ID"):"—"}</td><td><span className={statusPillClass(p.status)}>{statusLabel(p.status)}</span></td></tr>)}</tbody></table>
    :filtered?<div className="empty"><div className="empty-icon"><Search size={22}/></div><strong>Tidak ada project yang cocok</strong><p>Coba kata kunci lain atau ubah filter.</p><Link href="/projects" className="btn secondary">Reset filter</Link></div>
    :<div className="empty"><div className="empty-icon"><FolderKanban size={22}/></div><strong>Project belum tersedia</strong><p>Mulai dengan membuat project baru.</p><Link href="/projects/new" className="btn">Buat Project</Link></div>}
    </section>
  </div></AppShell>;
}
