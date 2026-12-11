import Link from "next/link";
import { redirect } from "next/navigation";
import { FolderKanban, Clock3, FileText, CheckCircle2, Plus, ArrowUpRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { statusLabel, statusPillClass } from "@/lib/status";
import type { ProjectListItem } from "@/lib/types";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: projects } = await supabase.from("projects").select("id,name,customer_name,status,created_at,project_types(name,code)").order("created_at",{ascending:false}).limit(8);
  // Tanpa tipe hasil generate, Supabase menganggap relasi sebagai array; saat runtime berupa objek.
  const all = (projects ?? []) as unknown as ProjectListItem[];
  const { count: total } = await supabase.from("projects").select("*",{count:"exact",head:true});
  const { count: active } = await supabase.from("projects").select("*",{count:"exact",head:true}).eq("status","in_progress");
  const { count: review } = await supabase.from("projects").select("*",{count:"exact",head:true}).eq("status","awaiting_review");
  const { count: completed } = await supabase.from("projects").select("*",{count:"exact",head:true}).eq("status","completed");
  const { data: pinData } = await supabase.rpc("pin_status");
  const pin = (pinData ?? {}) as { has_pin?: boolean; display_name?: string | null };
  const stats = [
    {label:"Total Project",value:total||0,note:"Seluruh project",icon:FolderKanban},
    {label:"Dalam Proses",value:active||0,note:"Project aktif",icon:Clock3},
    {label:"Menunggu Review",value:review||0,note:"Perlu pemeriksaan",icon:FileText},
    {label:"Selesai",value:completed||0,note:"Project completed",icon:CheckCircle2},
  ];
  return <AppShell email={user.email||"Owner"} active="dashboard"><div className="content">
    <div className="page-head"><div><div className="eyebrow">OVERVIEW</div><h1 className="page-title">Dashboard</h1><p className="page-desc">{pin.display_name ? `Hai ${pin.display_name}! ` : "Selamat datang. "}Kelola project dan dokumentasi pekerjaan Anda dari satu tempat.</p></div><Link href="/projects/new" className="btn"><Plus size={15}/> Buat Project</Link></div>
    {pin.has_pin === false && <Link href="/settings#pin" className="alert info pin-banner">Buat PIN supaya nanti cukup masukkan PIN saat membuka aplikasi, tanpa email dan password →</Link>}
    <div className="stats">{stats.map(s=><div className="stat" key={s.label}><div className="stat-top"><span>{s.label}</span><s.icon size={16}/></div><div className="stat-value">{s.value}</div><div className="stat-note">{s.note}</div></div>)}</div>
    <section className="panel"><div className="panel-head"><div><div className="panel-title">Project Terbaru</div><div className="subline">Project yang terakhir dibuat atau diperbarui</div></div><Link href="/projects" className="btn secondary">Lihat semua <ArrowUpRight size={14}/></Link></div>
    {all.length ? <table className="table"><thead><tr><th>NAMA PROJECT</th><th>CUSTOMER</th><th>JENIS PROJECT</th><th>STATUS</th><th></th></tr></thead><tbody>{all.map(p=><tr key={p.id}><td><Link className="project-name" href={`/projects/${p.id}`}>{p.name}</Link><div className="subline">{p.id.slice(0,8).toUpperCase()}</div></td><td>{p.customer_name||"—"}</td><td>{p.project_types?.name||"—"}</td><td><span className={statusPillClass(p.status)}>{statusLabel(p.status)}</span></td><td><Link href={`/projects/${p.id}`}><ArrowUpRight size={15}/></Link></td></tr>)}</tbody></table> : <div className="empty"><div className="empty-icon"><FolderKanban size={22}/></div><strong>Belum ada project</strong><p>Buat project pertama untuk mulai mengumpulkan dokumentasi.</p><Link href="/projects/new" className="btn">Buat Project Pertama</Link></div>}
    </section>
  </div></AppShell>;
}
