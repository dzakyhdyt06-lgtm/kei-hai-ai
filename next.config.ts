import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PWA installability is provided by app/manifest.ts; service worker ada di public/sw.js.
  // Izinkan HP di jaringan Wi-Fi yang sama membuka mode dev (npm run dev) lewat IP laptop.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.16.*.*"],
};

export default nextConfig;
