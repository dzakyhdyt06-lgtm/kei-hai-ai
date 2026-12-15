import Link from "next/link";
import { signOut } from "@/app/auth/actions";
import { LayoutDashboard, FolderKanban, Plus, Settings, LogOut } from "lucide-react";

export function AppShell({ children, email, active = "dashboard" }: { children: React.ReactNode; email: string; active?: string }) {
  const nav = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, key: "dashboard" },
    { href: "/projects", label: "My Projects", icon: FolderKanban, key: "projects" },
    { href: "/projects/new", label: "New Project", icon: Plus, key: "new" },
  ];
  const mobileNav = [...nav, { href: "/settings", label: "Settings", icon: Settings, key: "settings" }];
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark logo"><img src="/keihai-mark.png" alt="Kei Hai"/></div><div><div className="brand-name">KEI HAI AI</div><div className="brand-sub">PROJECT WORKSPACE</div></div></div>
      <div className="nav-label">WORKSPACE</div>
      {nav.map(item => <Link key={item.key} className={`nav-link ${active === item.key ? "active" : ""}`} href={item.href}><item.icon size={16}/>{item.label}</Link>)}
      <div className="nav-label" style={{marginTop:18}}>SYSTEM</div>
      <Link className={`nav-link ${active === "settings" ? "active" : ""}`} href="/settings"><Settings size={16}/>Settings</Link>
      <div className="side-bottom">Kei Hai AI · Versi 2<br/>Private project workspace</div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="crumb">Workspace / <strong style={{color:"var(--navy)"}}>Project Management</strong></div><div className="user-chip"><div className="avatar">{email.slice(0,1).toUpperCase()}</div><span>{email}</span><form action={signOut}><button className="btn secondary" style={{padding:"8px 10px"}} title="Keluar"><LogOut size={14}/></button></form></div></header>
      {children}
    </main>
    <nav className="mobile-head">
      {mobileNav.map(item => <Link key={item.key} className={`mobile-item ${active===item.key?"active":""}`} href={item.href}><item.icon size={18}/>{item.label}</Link>)}
    </nav>
  </div>;
}
