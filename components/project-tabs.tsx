import Link from "next/link";
import { Info, Camera, FileText, BrainCircuit } from "lucide-react";

const TABS = [
  { key: "overview", label: "Ringkasan", href: "", icon: Info },
  { key: "photos", label: "Foto", href: "/photos", icon: Camera },
  { key: "documents", label: "Dokumen", href: "/documents", icon: FileText },
  { key: "report", label: "Laporan AI", href: "/report", icon: BrainCircuit },
] as const;

export type ProjectTabKey = (typeof TABS)[number]["key"];

export function ProjectTabs({ id, active, counts }: { id: string; active: ProjectTabKey; counts?: Partial<Record<ProjectTabKey, number>> }) {
  return <nav className="tabs" aria-label="Bagian project">
    {TABS.map(t => <Link key={t.key} href={`/projects/${id}${t.href}`} className={`tab ${active === t.key ? "active" : ""}`} aria-current={active === t.key ? "page" : undefined}>
      <t.icon size={14}/>{t.label}{counts?.[t.key] != null && <span className="tab-count">{counts[t.key]}</span>}
    </Link>)}
  </nav>;
}

export function ProjectHeader({ id, name, sub, eyebrow, actions }: { id: string; name: string; sub: string; eyebrow: string; actions?: React.ReactNode }) {
  return <div className="page-head"><div>
    <Link href="/projects" className="crumb back-link">← Kembali ke project</Link>
    <div className="eyebrow">{eyebrow}</div>
    <h1 className="page-title"><Link href={`/projects/${id}`}>{name}</Link></h1>
    <p className="page-desc">{sub}</p>
  </div>{actions && <div className="head-actions">{actions}</div>}</div>;
}
