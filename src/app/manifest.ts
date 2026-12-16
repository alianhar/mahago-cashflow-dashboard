import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Kas mahago",
    short_name: "Kas mahago",
    description: "Absen, tagihan, setoran, dan buku kas driver mahago",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fff8e7",
    theme_color: "#ffd23f",
    lang: "id",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Isi absen hari ini", url: "/absen", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Tagihan minggu ini", url: "/tagihan", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
