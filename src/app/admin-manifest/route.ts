import { NextResponse } from "next/server";

export const dynamic = "force-static";

/** Admin app (alada installable PWA): scope /admin, alada icon + name. */
export function GET() {
  const manifest = {
    id: "/admin",
    name: "Free Blood Bank — Admin",
    short_name: "FBB Admin",
    description: "Free Blood Bank admin panel",
    start_url: "/admin?source=pwa",
    scope: "/admin",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#5c0a18",
    lang: "bn",
    icons: [
      { src: "/admin-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/admin-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/admin-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new NextResponse(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
