"use client";

import { useRef, useState } from "react";

type Props = { previewUrl: string | null; kind: "pdf" | "image" | null; title: string; children: React.ReactNode };
type Pos = { left: number; top: number; w: number; h: number };

// Baris dokumen: saat kursor mendekat, muncul pop up pratinjau dokumen (hanya di perangkat dengan mouse).
export function DocRow({ previewUrl, kind, title, children }: Props) {
  const [pos, setPos] = useState<Pos | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const canPreview = !!previewUrl && !!kind;

  function enter() {
    if (!canPreview || !window.matchMedia("(hover: hover)").matches) return;
    timer.current = setTimeout(() => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = Math.min(440, Math.max(260, vw * 0.4)), h = Math.min(580, vh - 40);
      const left = r.right + 16 + w <= vw ? r.right + 16 : Math.max(8, Math.min(vw - w - 8, r.left + 60));
      const top = Math.max(20, Math.min(vh - h - 20, r.top + r.height / 2 - h / 2));
      setPos({ left, top, w, h });
    }, 250);
  }
  function leave() {
    if (timer.current) clearTimeout(timer.current);
    setPos(null);
  }

  // Klik baris membuka dokumen di tab baru (kecuali yang diklik tombol unduh atau hapus).
  function open(e: React.MouseEvent) {
    if (!canPreview || (e.target as HTMLElement).closest("a,button,form")) return;
    window.open(previewUrl!, "_blank", "noopener");
  }

  return <div ref={ref} className={`doc-row doc-simple${canPreview ? " clickable" : ""}`} onMouseEnter={enter} onMouseLeave={leave} onClick={open}>
    {children}
    {pos && previewUrl && <div className="doc-popup" style={{ left: pos.left, top: pos.top, width: pos.w, height: pos.h }} aria-hidden>
      {kind === "pdf"
        ? <iframe src={`${previewUrl}#toolbar=0&navpanes=0&view=FitH`} title={`Pratinjau ${title}`}/>
        // eslint-disable-next-line @next/next/no-img-element -- URL bertanda tangan dari Supabase
        : <img src={previewUrl} alt={title}/>}
    </div>}
  </div>;
}
