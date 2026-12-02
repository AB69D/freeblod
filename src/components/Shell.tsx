"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Droplet, Languages, Download, Menu, X, Home, Search, User, Sparkles, Ambulance as AmbIcon } from "lucide-react";
import { useT } from "@/lib/i18n";

// ───── stale-deploy recovery ───────────────────────────────────────
/** নতুন ডিপ্লয়ের পর পুরোনো JS/ক্যাশ থেকে ক্র্যাশ হলে নিজে থেকে ক্যাশ মুছে একবার রিলোড করে (ইউজারকে ক্যাশ ডিলিট করতে হবে না) */
export const STALE_RE = /ChunkLoadError|Loading chunk|Loading CSS chunk|Failed to load chunk|dynamically imported module|Importing a module script|Failed to fetch RSC|Connection closed|Unexpected token '<'|client-side exception/i;
export function recoverFromStale(force = false): boolean {
  try {
    const k = "fbb_recover_at";
    const last = Number(sessionStorage.getItem(k) || 0);
    if (!force && Date.now() - last < 20000) return false; // লুপ আটকাতে
    sessionStorage.setItem(k, String(Date.now()));
  } catch {}
  const done = () => window.location.reload();
  try {
    const jobs: Promise<unknown>[] = [];
    if ("caches" in window) jobs.push(caches.keys().then((ks) => Promise.all(ks.map((x) => caches.delete(x)))));
    if ("serviceWorker" in navigator) jobs.push(navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.update().catch(() => {})))));
    Promise.all(jobs).then(done, done);
    setTimeout(done, 1500);
  } catch {
    done();
  }
  return true;
}

// ───── Header.tsx ──────────────────────────────────────────────────
export function Header() {
  const { t, lang, setLang } = useT();
  const [loggedIn, setLoggedIn] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin") ?? false;

  useEffect(() => {
    if (isAdmin) return;
    fetch("/api/donor/me")
      .then((r) => r.json())
      .then((d) => setLoggedIn(Boolean(d.loggedIn)))
      .catch(() => {});
  }, [isAdmin]);
  useEffect(() => setOpen(false), [pathname]);

  if (isAdmin) return null; // admin app-e public header dekhabe na

  const link =
    "relative whitespace-nowrap rounded-lg px-3 py-2 text-white/90 transition hover:bg-white/10 hover:text-white after:absolute after:inset-x-3 after:bottom-1 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-brand after:transition-transform hover:after:scale-x-100";
  return (
    <header className="sticky top-0 z-40 bg-navy text-white shadow-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4 py-2.5">
        <Link href="/" className="flex items-center gap-2 py-1">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-brand">
            <Droplet size={30} fill="currentColor" />
          </span>
          <span className="text-xl font-semibold leading-tight">Free<br className="md:hidden" /> Blood Bank</span>
        </Link>
        <div className="order-2 flex items-center gap-2 md:order-3">
          <span className="hidden items-center gap-2 md:flex">
            <InstallApp className="!border-white/40 !text-white hover:!bg-white/10" />
            <button
              type="button"
              onClick={() => setLang(lang === "bn" ? "en" : "bn")}
              className="inline-flex items-center gap-1 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
              aria-label="Change language"
            >
              <Languages size={14} /> {lang === "bn" ? "English" : "বাংলা"}
            </button>
          </span>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="grid h-10 w-10 place-items-center rounded-lg hover:bg-white/10 md:hidden"
            aria-label="Menu"
            aria-expanded={open}
          >
            {open ? <X size={26} /> : <Menu size={26} />}
          </button>
        </div>
        <nav className={`${open ? "flex" : "hidden"} order-3 w-full flex-col gap-1 border-t border-white/15 pb-2 pt-2 text-sm font-medium md:order-2 md:flex md:w-auto md:flex-row md:items-center md:border-0 md:pb-0 md:pt-0`}>
          <Link href="/sos" className="whitespace-nowrap rounded-lg bg-white px-3 py-2 font-extrabold text-brand transition hover:bg-brand-light">🆘 SOS</Link>
          <Link href="/news" className={link}>{t("খবর")}</Link>
          <Link href="/dashboard?tab=search" className={link}>{t("রক্ত খুঁজুন")}</Link>
          <Link href="/map" className={link}>🗺️ {t("ম্যাপ")}</Link>
          <Link href="/requests" className={link}>{t("রক্তের অনুরোধ")}</Link>
          <Link href="/dashboard?tab=register" className={link}>{t("ডোনার হোন")}</Link>
          <Link href="/ai" className={link}>✨ {t("এআই সহায়ক")}</Link>
          <Link href="/ambulance" className="whitespace-nowrap rounded-lg bg-brand px-3 py-2 font-semibold text-white transition hover:bg-brand-dark">🚑 {t("অ্যাম্বুলেন্স")}</Link>
          <Link href="/impact" className={link}>{t("প্রভাব")}</Link>
          <Link href="/hospital" className={link}>{t("হাসপাতাল")}</Link>
          <Link href={loggedIn ? "/account" : "/login"} className={`${link} font-semibold`}>
            {loggedIn ? t("আমার অ্যাকাউন্ট") : t("লগইন")}
          </Link>
          <div className="flex flex-wrap items-center gap-2 border-t border-white/15 px-1 pt-2 md:hidden">
            <button type="button" onClick={() => setLang(lang === "bn" ? "en" : "bn")} className="inline-flex items-center gap-1 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/10">
              <Languages size={14} /> {lang === "bn" ? "English" : "বাংলা"}
            </button>
            <InstallApp className="!border-white/40 !text-white hover:!bg-white/10" />
          </div>
        </nav>
      </div>
    </header>
  );
}

// ───── BottomNav.tsx (mobile-only, 5 buttons) ─────────────────────
export function BottomNav() {
  const { t } = useT();
  const pathname = usePathname() ?? "";
  const [loggedIn, setLoggedIn] = useState(false);
  const isAdmin = pathname.startsWith("/admin");
  useEffect(() => {
    if (isAdmin) return;
    fetch("/api/donor/me")
      .then((r) => r.json())
      .then((d) => setLoggedIn(Boolean(d.loggedIn)))
      .catch(() => {});
  }, [isAdmin, pathname]);
  if (isAdmin) return null;

  const items: { href: string; path: string; icon: typeof Home; label: string; ai?: boolean }[] = [
    { href: "/", path: "/", icon: Home, label: t("হোম") },
    { href: "/dashboard?tab=search", path: "/dashboard", icon: Search, label: t("রক্ত খুঁজুন") },
    { href: "/ai", path: "/ai", icon: Sparkles, label: "AI", ai: true },
    { href: "/ambulance", path: "/ambulance", icon: AmbIcon, label: t("অ্যাম্বুলেন্স") },
    { href: loggedIn ? "/account" : "/login", path: loggedIn ? "/account" : "/login", icon: User, label: loggedIn ? t("অ্যাকাউন্ট") : t("লগইন") },
  ];
  return (
    <div className="md:hidden">
      <div className="h-16" aria-hidden />
      <nav className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 bg-navy pb-[env(safe-area-inset-bottom)] text-white shadow-[0_-2px_8px_rgba(0,0,0,0.2)]" aria-label="Main">
        {items.map(({ href, path, icon: Icon, label, ai }) => {
          if (ai) {
            const on = pathname.startsWith("/ai");
            return (
              <Link key="ai" href={href} aria-label="AI" className="relative flex flex-col items-center justify-end pb-1.5 text-[11px] font-bold text-white">
                <span className="absolute -top-7 grid h-16 w-16 place-items-center">
                  <span className="ai-wave absolute inset-0 rounded-full bg-brand/60" aria-hidden />
                  <span className="ai-wave absolute inset-0 rounded-full bg-brand/50" style={{ animationDelay: "0.7s" }} aria-hidden />
                  <span className="ai-wave absolute inset-0 rounded-full bg-brand/40" style={{ animationDelay: "1.4s" }} aria-hidden />
                  <span className={`relative grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-brand to-red-500 text-white shadow-xl ring-4 ring-navy ${on ? "scale-105" : ""}`}>
                    <Icon size={30} aria-hidden />
                  </span>
                </span>
                <span>{label}</span>
              </Link>
            );
          }
          const active = path === "/" ? pathname === "/" : path === "/dashboard?" ? false : pathname.startsWith(path);
          return (
            <Link key={label} href={href} className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${active ? "bg-navy-dark text-white" : "text-blue-100/80 hover:text-white"}`}>
              <Icon size={22} aria-hidden />
              <span className="max-w-full truncate px-1">{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

// ───── Footer.tsx ──────────────────────────────────────────────────
export function Footer() {
  const { t } = useT();
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return (
    <footer className="border-t border-red-100 bg-brand-light/50">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-sm text-gray-600 sm:flex-row">
        <p>© {new Date().getFullYear()} Free Blood Bank — {t("রক্ত দিন, জীবন বাঁচান")}</p>
        <nav className="flex gap-4">
          <Link href="/terms" className="hover:text-brand">{t("শর্তাবলী")}</Link>
          <Link href="/privacy" className="hover:text-brand">{t("গোপনীয়তা নীতি")}</Link>
          <Link href="/admin" className="text-gray-400 hover:text-brand">Admin</Link>
        </nav>
      </div>
    </footer>
  );
}

// ───── InstallApp.tsx ──────────────────────────────────────────────
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** "অ্যাপ ইনস্টল করুন" button (Android/Chrome/Edge) + iPhone-er jonno hint. Install kora thakle kichu dekhay na. */
export function InstallApp({ className = "" }: { className?: string }) {
  const { t } = useT();
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) return setInstalled(true);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;
  if (evt) {
    return (
      <button
        type="button"
        className={`inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand-light ${className}`}
        onClick={async () => {
          await evt.prompt();
          await evt.userChoice.catch(() => null);
          setEvt(null);
        }}
      >
        <Download size={14} /> {t("অ্যাপ ইনস্টল করুন")}
      </button>
    );
  }
  if (ios) return <p className={`text-xs text-gray-500 ${className}`}>{t("iPhone-এ: Share বাটন → “Add to Home Screen”")}</p>;
  return null;
}

// ───── PwaRegister.tsx ─────────────────────────────────────────────
export function PwaRegister() {
  useEffect(() => {
    const onErr = (e: ErrorEvent) => { if (STALE_RE.test(`${e.message} ${e.error?.name ?? ""}`)) recoverFromStale(); };
    const onRej = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      if (STALE_RE.test(`${r?.name ?? ""} ${r?.message ?? r ?? ""}`)) recoverFromStale();
    };
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => { window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); };
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => reg.update().catch(() => {})) // পুরোনো (বাগি) SW থাকলে দ্রুত নতুনটা নেবে
        .catch(() => {});
    }
  }, []);
  return null;
}

