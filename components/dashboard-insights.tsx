import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, FileText, Camera, ClipboardList, Activity, Sparkles } from "lucide-react";
import { statusLabel } from "@/lib/status";

export type DashProject = { id: string; name: string; status: string; created_at: string };
export type DashItem = { id: string; project_id: string; required: boolean; status: string };
export type DashDoc = { id: string; project_id: string; title: string; notes: string | null; checklist_item_id: string | null; created_at: string };
export type DashPhoto = { id: string; project_id: string; caption_title: string | null; created_at: string };
export type DashReport = { project_id: string; created_at: string };

const STATUS_COLOR: Record<string, string> = {
  draft: "#9AA0B4", in_progress: "#202124", awaiting_review: "#E0A800", completed: "#2E9E5B", archived: "#CDD2E0",
};
const OPEN = new Set(["draft", "in_progress", "awaiting_review"]);
const day = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });


// Progres dokumen wajib per project yang masih berjalan, yang paling kurang di atas.
function calcProgress(projects: DashProject[], items: DashItem[], docs: DashDoc[]) {
  const linked = new Set(docs.map(d => d.checklist_item_id).filter(Boolean) as string[]);
  return projects.filter(p => OPEN.has(p.status)).map(p => {
    const req = items.filter(i => i.project_id === p.id && i.required);
    if (!req.length) return null;
    const done = req.filter(i => i.status === "na" || i.status === "done" || linked.has(i.id)).length;
    return { id: p.id, name: p.name, done, total: req.length };
  }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => a.done / a.total - b.done / b.total);
}

// Kartu ringkasan biru (angka + grafik batang project per bulan) dan banner ajakan kuning.
export function DashboardHero({ projects, items, docs }: { projects: DashProject[]; items: DashItem[]; docs: DashDoc[] }) {
  const progress = calcProgress(projects, items, docs);
  const todo = progress.find(p => p.done < p.total);
  const ready = progress.find(p => p.done === p.total);
  const cta = !projects.length ? { text: "Buat project pertama dan pilih jenis laporannya, daftar dokumen langsung disiapkan.", href: "/projects/new" }
    : todo ? { text: `Lengkapi ${todo.total - todo.done} dokumen wajib di ${todo.name}.`, href: `/projects/${todo.id}/documents` }
    : ready ? { text: `Dokumen wajib ${ready.name} sudah lengkap. Saatnya susun laporan.`, href: `/projects/${ready.id}/report` }
    : { text: "Pilih jenis laporan di project supaya daftar dokumen yang harus disiapkan muncul.", href: projects[0] ? `/projects/${projects[0].id}/documents` : "/projects/new" };

  const now = new Date();
  const months = Array.from({ length: 8 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (7 - i), 1));
  const bars = months.map(m => ({
    label: m.toLocaleDateString("id-ID", { month: "short" }),
    n: projects.filter(p => { const d = new Date(p.created_at); return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth(); }).length,
  }));
  const max = Math.max(1, ...bars.map(b => b.n));
  const thisMonth = bars[bars.length - 1].n;
  const active = projects.filter(p => p.status === "draft" || p.status === "in_progress").length;
  const done = projects.filter(p => p.status === "completed").length;

  return <>
    {projects.length > 0 && <section className="hero">
      <div className="hero-title">Ringkasan project</div>
      <div className="hero-metrics">
        <div className="hero-metric"><small>Total project</small><strong>{projects.length}</strong><span>{thisMonth > 0 ? `+${thisMonth} bulan ini` : "belum ada baru bulan ini"}</span></div>
        <div className="hero-metric"><small>Dalam proses</small><strong>{active}</strong><span>sedang dikerjakan</span></div>
        <div className="hero-metric"><small>Selesai</small><strong>{done}</strong><span>laporan rampung</span></div>
      </div>
      <div className="hero-bars" role="img" aria-label={`Project dibuat per bulan: ${bars.map(b => `${b.label} ${b.n}`).join(", ")}`}>
        {bars.map((b, i) => <div className="hero-bar" key={i} title={`${b.label}: ${b.n} project`}>
          <i style={{ height: `${Math.max(8, Math.round((b.n / max) * 100))}%`, opacity: b.n ? 0.4 + 0.6 * (i / (bars.length - 1)) : 0.18 }}/>
          <small>{b.label}</small>
        </div>)}
      </div>
    </section>}
    <Link href={cta.href} className="cta"><span className="cta-icon"><Sparkles size={18}/></span><span className="cta-text">{cta.text}</span><span className="cta-go"><ArrowRight size={18}/></span></Link>
  </>;
}

export function DashboardInsights({ projects, items, docs, photos, reports }: {
  projects: DashProject[]; items: DashItem[]; docs: DashDoc[]; photos: DashPhoto[]; reports: DashReport[];
}) {
  if (!projects.length) return null;
  const name = new Map(projects.map(p => [p.id, p.name]));

  // 1. Project per status (donat)
  const order = ["draft", "in_progress", "awaiting_review", "completed", "archived"];
  const counts = order.map(s => ({ s, n: projects.filter(p => p.status === s).length })).filter(x => x.n > 0);
  const total = projects.length;
  let acc = 0;
  const stops = counts.map(c => { const from = (acc / total) * 100; acc += c.n; return `${STATUS_COLOR[c.s]} ${from}% ${(acc / total) * 100}%`; }).join(", ");

  // 4. Kelengkapan dokumen wajib per project yang masih berjalan
  const progress = calcProgress(projects, items, docs);

  // 5. Perlu perhatian: dokumen wajib kurang dan sertifikat mau habis
  const attention: { key: string; text: string; sub: string; href: string; hot: boolean }[] = [];
  for (const p of progress) if (p.done < p.total) attention.push({
    key: "m" + p.id, text: `${p.total - p.done} dokumen wajib belum ada`, sub: p.name, href: `/projects/${p.id}/documents`, hot: false,
  });
  const now = Date.now();
  for (const d of docs) {
    const m = d.notes?.match(/Berlaku sampai: (\d{4}-\d{2}-\d{2})/);
    if (!m) continue;
    const left = Math.ceil((new Date(m[1]).getTime() - now) / 86400000);
    if (left > 60 || !name.has(d.project_id)) continue;
    attention.push({
      key: "v" + d.id, text: left < 0 ? `${d.title} sudah kedaluwarsa (${day(m[1])})` : `${d.title} berlaku sampai ${day(m[1])} (${left} hari lagi)`,
      sub: name.get(d.project_id)!, href: `/projects/${d.project_id}/documents`, hot: left < 0,
    });
  }
  attention.sort((a, b) => Number(b.hot) - Number(a.hot));

  // 6. Aktivitas terakhir
  const activity = [
    ...docs.slice(0, 8).map(d => ({ key: "d" + d.id, at: d.created_at, icon: <FileText size={14}/>, text: `Dokumen: ${d.title}`, pid: d.project_id, href: `/projects/${d.project_id}/documents` })),
    ...photos.map(f => ({ key: "f" + f.id, at: f.created_at, icon: <Camera size={14}/>, text: `Foto${f.caption_title ? `: ${f.caption_title}` : " baru"}`, pid: f.project_id, href: `/projects/${f.project_id}/photos` })),
    ...reports.map((r, i) => ({ key: "r" + i + r.created_at, at: r.created_at, icon: <ClipboardList size={14}/>, text: "Laporan dibuat", pid: r.project_id, href: `/projects/${r.project_id}/report` })),
  ].filter(a => name.has(a.pid)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);

  return <div className="dash-grid">
    <section className="panel"><div className="panel-head"><div><div className="panel-title">Project per Status</div><div className="subline">{total} project</div></div></div>
      <div className="donut-wrap">
        <div className="donut" style={{ background: `conic-gradient(${stops})` }} role="img" aria-label={counts.map(c => `${statusLabel(c.s)} ${c.n}`).join(", ")}><div className="donut-hole"><strong>{total}</strong><span>project</span></div></div>
        <ul className="legend">{counts.map(c => <li key={c.s}><i style={{ background: STATUS_COLOR[c.s] }}/>{statusLabel(c.s)}<b>{c.n}</b></li>)}</ul>
      </div>
    </section>

    <section className="panel"><div className="panel-head"><div><div className="panel-title">Kelengkapan Dokumen</div><div className="subline">Dokumen wajib per project yang masih berjalan</div></div></div>
      {progress.length ? <div className="progress-list">{progress.slice(0, 6).map(p => <Link key={p.id} href={`/projects/${p.id}/documents`} className="progress-row">
        <div className="progress-top"><span className="project-name">{p.name}</span><span className="subline">{p.done}/{p.total}{p.done === p.total && <CheckCircle2 size={13} style={{ marginLeft: 4, verticalAlign: "-2px", color: "#2E9E5B" }}/>}</span></div>
        <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.round((p.done / p.total) * 100)}%`, background: p.done === p.total ? "#2E9E5B" : undefined }}/></div>
      </Link>)}</div> : <p className="subline" style={{ padding: "4px 0" }}>Belum ada project dengan daftar dokumen. Pilih jenis laporan waktu membuat project, daftarnya muncul di sini.</p>}
    </section>

    <section className="panel"><div className="panel-head"><div><div className="panel-title"><AlertTriangle size={15}/> Perlu Perhatian</div><div className="subline">Yang masih kurang atau mau habis masa berlakunya</div></div></div>
      {attention.length ? <ul className="attn">{attention.slice(0, 6).map(a => <li key={a.key}><Link href={a.href} className={a.hot ? "hot" : ""}><span>{a.text}</span><small>{a.sub}</small></Link></li>)}</ul>
        : <p className="subline" style={{ padding: "4px 0" }}>Tidak ada yang perlu dikejar saat ini.</p>}
    </section>

    <section className="panel"><div className="panel-head"><div><div className="panel-title"><Activity size={15}/> Aktivitas Terakhir</div><div className="subline">Dokumen, foto, dan laporan terbaru</div></div></div>
      {activity.length ? <ul className="activity">{activity.map(a => <li key={a.key}><Link href={a.href}><span className="act-icon">{a.icon}</span><span className="act-main">{a.text}<small>{name.get(a.pid)}</small></span><span className="subline">{day(a.at)}</span></Link></li>)}</ul>
        : <p className="subline" style={{ padding: "4px 0" }}>Belum ada aktivitas.</p>}
    </section>
  </div>;
}
