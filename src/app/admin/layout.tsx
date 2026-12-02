import type { Metadata, Viewport } from "next";

// Admin = alada PWA: alada manifest, icon, theme color; search engine-e index hobe na.
export const metadata: Metadata = {
  title: "Admin — Free Blood Bank",
  manifest: "/admin-manifest",
  robots: { index: false, follow: false },
  applicationName: "FBB Admin",
  appleWebApp: { capable: true, title: "FBB Admin", statusBarStyle: "default" },
  icons: { icon: "/admin-icon-192.png", apple: "/admin-icon-192.png" },
};

export const viewport: Viewport = { themeColor: "#5c0a18", width: "device-width", initialScale: 1 };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
