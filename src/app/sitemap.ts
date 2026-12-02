import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const now = new Date();
  return ["", "/dashboard?tab=search", "/dashboard?tab=register", "/requests", "/sos", "/map", "/news", "/impact", "/ambulance", "/hospital", "/login", "/terms", "/privacy"].map((p) => ({
    url: `${base}${p}`,
    lastModified: now,
  }));
}
