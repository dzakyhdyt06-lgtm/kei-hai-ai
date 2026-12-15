'use client';

// Cadangan terakhir bila layout utama ikut gagal; harus punya <html> dan <body> sendiri.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="id">
    <body style={{fontFamily:"system-ui,sans-serif",display:"grid",placeItems:"center",minHeight:"100vh",margin:0,background:"#EEF0F6",color:"#2A2B2D"}}>
      <div style={{textAlign:"center",padding:24}}>
        <h1 style={{fontSize:22}}>Aplikasi mengalami gangguan</h1>
        <p style={{color:"#6b7787",fontSize:14}}>Silakan coba lagi beberapa saat.</p>
        <button onClick={reset} style={{border:0,borderRadius:999,padding:"11px 20px",background:"#D81B24",color:"#FFFFFF",fontWeight:600,cursor:"pointer"}}>Coba lagi</button>
      </div>
    </body>
  </html>;
}
