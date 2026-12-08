'use client';

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <main className="state-page">
    <div className="state-card">
      <div className="empty-icon state-icon danger"><AlertTriangle size={22}/></div>
      <div className="eyebrow">TERJADI KESALAHAN</div>
      <h1>Halaman gagal dimuat</h1>
      <p>Ada masalah saat memproses permintaan Anda. Coba muat ulang. Jika terus terjadi, periksa koneksi internet atau konfigurasi Supabase.</p>
      {error.digest && <div className="subline">Kode error: {error.digest}</div>}
      <div className="state-actions"><button className="btn" onClick={reset}>Coba lagi</button><Link href="/dashboard" className="btn secondary">Ke Dashboard</Link></div>
    </div>
  </main>;
}
