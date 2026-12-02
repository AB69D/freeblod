import type { MetadataRoute } from "next";

/** User (public) app. Admin app-er alada manifest: /admin-manifest */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Free Blood Bank",
    short_name: "Blood Bank",
    description: "Find blood donors in Bangladesh — free",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#c8102e",
    lang: "bn",
    categories: ["health", "medical"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "রক্ত খুঁজুন", url: "/dashboard?tab=search" },
      { name: "রক্তের অনুরোধ", url: "/requests" },
      { name: "ডোনার হোন", url: "/dashboard?tab=register" },
    ],
  };
}
