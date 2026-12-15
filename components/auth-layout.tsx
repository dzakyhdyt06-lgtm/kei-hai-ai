// Tata letak dua kolom untuk halaman login, lupa password, dan reset password.
export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-wrap">
      <section className="auth-art">
        <div className="brand"><div className="brand-mark logo"><img src="/keihai-mark.png" alt="Kei Hai"/></div><div><div className="brand-name">KEI HAI AI</div><div className="brand-sub">PROJECT MANAGEMENT WORKSPACE</div></div></div>
        <div className="eyebrow">PROJECT DOCUMENTATION · AI REPORTING</div>
        <h1>Dokumentasi project lebih rapi. Laporan lebih cepat.</h1>
        <p>Satu ruang kerja untuk mengelola project, menyimpan dokumentasi lapangan, memahami dokumen, dan menyiapkan laporan perusahaan.</p>
      </section>
      <section className="auth-form-side">{children}</section>
    </main>
  );
}
