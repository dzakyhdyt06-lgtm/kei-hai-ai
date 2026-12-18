import Link from "next/link";
import { redirect } from "next/navigation";
import { FolderKanban, Plus, ArrowUpRight } from "lucide-react";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { DashboardHero, DashboardInsights, type DashDoc, type DashItem, type DashPhoto, type DashProject, type DashReport } from "@/components/dashboard-insights";
import { statusLabel, statusPillClass } from "@/lib/status";
import type { ProjectListItem } from "@/lib/types";

export default async function DashboardPage() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  // Semua query jalan bersamaan, bukan satu per satu.
  const head = { count: "exact" as const, head: true };
  const [{ data: projects }, { count: total }, { count: active }, { count: review }, { count: completed }, { data: pinData }, { data: allP }, itemsRes, { data: docRows }, { data: photoRows }, { data: reportRows }] = await Promise.all([
    supabase.from("projects").select("id,name,customer_name,status,created_at,project_types(name,code)").order("created_at",{ascending:false}).limit(8),
    supabase.from("projects").select("*",head),
    supabase.from("projects").select("*",head).in("status",["draft","in_progress"]),
    supabase.from("projects").select("*",head).eq("status","awaiting_review"),
    supabase.from("projects").select("*",head).eq("status","completed"),
    supabase.rpc("pin_status"),
    supabase.from("projects").select("id,name,status,created_at").limit(500),
    supabase.from("project_checklist_items").select("id,project_id,required,status").limit(3000), // gagal diam-diam kalau SQL v5 belum dijalankan
    supabase.from("project_documents").select("id,project_id,title,notes,checklist_item_id,created_at").order("created_at",{ascending:false}).limit(400),
    supabase.from("project_photos").select("id,project_id,caption_title,created_at").order("created_at",{ascending:false}).limit(8),
    supabase.from("project_reports").select("project_id,created_at").order("created_at",{ascending:false}).limit(8),
  ]);
  // Tanpa tipe hasil generate, Supabase menganggap relasi sebagai array; saat runtime berupa objek.
  const all = (projects ?? []) as unknown as ProjectListItem[];
  const pin = (pinData ?? {}) as { has_pin?: boolean; display_name?: string | null };
  const stats = [
    {label:"Total Project",value:total||0,note:"Seluruh project",href:"/projects?status=all"},
    {label:"Dalam Proses",value:active||0,note:"Sedang dikerjakan",href:"/projects?status=open"},
    {label:"Menunggu Review",value:review||0,note:"Perlu pemeriksaan",href:"/projects?status=awaiting_review"},
    {label:"Selesai",value:completed||0,note:"Project completed",href:"/projects?status=completed"},
  ];
  return <AppShell email={user.email||"Owner"} active="dashboard"><div className="content">
    <div className="page-head"><div><div className="eyebrow">OVERVIEW</div><h1 className="page-title">{pin.display_name ? `Hai ${pin.display_name},` : "Dashboard"}</h1><p className="page-desc">Ini ringkasan project dan dokumentasi pekerjaan Anda.</p></div><Link href="/projects/new" className="btn"><Plus size={15}/> Buat Project</Link></div>
    {pin.has_pin === false && <Link href="/settings#pin" className="alert info pin-banner">Buat PIN supaya nanti cukup masukkan PIN saat membuka aplikasi, tanpa email dan password →</Link>}
    <DashboardHero projects={(allP ?? []) as DashProject[]} items={(itemsRes.error ? [] : itemsRes.data ?? []) as DashItem[]} docs={(docRows ?? []) as DashDoc[]}/>
    <h2 className="section-title">Ringkasan cepat</h2>
    <div className="stats">{stats.map(s=><Link className="stat" href={s.href} key={s.label}><div className="stat-top"><span>{s.label}</span></div><div className="stat-value">{s.value}</div><div className="stat-note">{s.note}</div></Link>)}</div>
    <DashboardInsights projects={(allP ?? []) as DashProject[]} items={(itemsRes.error ? [] : itemsRes.data ?? []) as DashItem[]} docs={(docRows ?? []) as DashDoc[]} photos={(photoRows ?? []) as DashPhoto[]} reports={(reportRows ?? []) as DashReport[]}/>
    <section className="panel"><div className="panel-head"><div><div className="panel-title">Project Terbaru</div><div className="subline">Project yang terakhir dibuat atau diperbarui</div></div><Link href="/projects" className="btn secondary">Lihat semua <ArrowUpRight size={14}/></Link></div>
    {all.length ? <table className="table"><thead><tr><th>NAMA PROJECT</th><th>CUSTOMER</th><th>JENIS PROJECT</th><th>STATUS</th><th></th></tr></thead><tbody>{all.map(p=><tr key={p.id}><td><Link className="project-name" href={`/projects/${p.id}`}>{p.name}</Link><div className="subline">{p.id.slice(0,8).toUpperCase()}</div></td><td>{p.customer_name||"—"}</td><td>{p.project_types?.name||"—"}</td><td><span className={statusPillClass(p.status)}>{statusLabel(p.status)}</span></td><td><Link href={`/projects/${p.id}`}><ArrowUpRight size={15}/></Link></td></tr>)}</tbody></table> : <div className="empty"><div className="empty-icon"><FolderKanban size={22}/></div><strong>Belum ada project</strong><p>Buat project pertama untuk mulai mengumpulkan dokumentasi.</p><Link href="/projects/new" className="btn">Buat Project Pertama</Link></div>}
    </section>
  </div></AppShell>;
}
