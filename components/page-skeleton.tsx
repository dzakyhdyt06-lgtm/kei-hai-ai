// Kerangka halaman saat data sedang dimuat (dipakai oleh loading.tsx).
export function PageSkeleton({ variant = "table" }: { variant?: "table" | "detail" | "form" }) {
  return <div className="shell" aria-busy="true" aria-live="polite">
    <aside className="sidebar"><div className="brand"><div className="brand-mark logo"><img src="/keihai-mark.png" alt="Kei Hai"/></div><div><div className="brand-name">KEI HAI AI</div><div className="brand-sub">PROJECT WORKSPACE</div></div></div></aside>
    <main className="main">
      <header className="topbar"><div className="sk sk-line" style={{width:180}}/><div className="sk sk-circle"/></header>
      <div className="content">
        <span className="sr-only">Memuat…</span>
        <div className="sk sk-line" style={{width:110,marginBottom:12}}/>
        <div className="sk sk-title"/>
        <div className="sk sk-line" style={{width:"min(420px,80%)",marginBottom:28}}/>
        {variant === "table" && <>
          <div className="stats">{[0,1,2,3].map(i=><div key={i} className="sk sk-card"/>)}</div>
          <div className="panel">{[0,1,2,3,4].map(i=><div key={i} className="sk sk-row"/>)}</div>
        </>}
        {variant === "detail" && <div className="detail-grid"><div className="sk sk-block" style={{height:320}}/><div className="sk sk-block" style={{height:220}}/></div>}
        {variant === "form" && <div className="sk sk-block" style={{height:420,maxWidth:850}}/>}
      </div>
    </main>
  </div>;
}
