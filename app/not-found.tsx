import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return <main className="state-page">
    <div className="state-card">
      <div className="empty-icon state-icon"><SearchX size={22}/></div>
      <div className="eyebrow">404</div>
      <h1>Halaman tidak ditemukan</h1>
      <p>Project atau halaman yang Anda cari tidak ada, sudah dihapus, atau bukan milik akun ini.</p>
      <div className="state-actions"><Link href="/projects" className="btn">Lihat Project</Link><Link href="/dashboard" className="btn secondary">Ke Dashboard</Link></div>
    </div>
  </main>;
}
