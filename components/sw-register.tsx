'use client';

import { useEffect } from "react";

// Daftarkan service worker hanya di produksi (di mode dev cache bikin bingung).
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
