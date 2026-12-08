import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "Kei Hai AI Project Manager",
    short_name: "Kei Hai AI",
    description: "Dokumentasi project dan pembuatan laporan berbantuan AI.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    lang: "id",
    background_color: "#ECEBE7",
    theme_color: "#ECEBE7",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
    shortcuts: [
      { name: "Buat Project", url: "/projects/new" },
      { name: "My Projects", url: "/projects" },
    ],
  };
}
