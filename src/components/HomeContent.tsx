"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { HeartHandshake, LockKeyhole, MapPin, Search, UserPlus, Users, CheckCircle2, ClipboardList } from "lucide-react";
import { BloodRequest } from "@/lib/utils";
import { LatestNews } from "@/components/ui";
import { CountUp, Reveal } from "@/components/motion";
import { BloodCompat } from "@/components/BloodCompat";
import { LiveMapHero } from "@/components/LiveMapHero";
import { BloodBags } from "@/components/BloodBags";
import { useMapData } from "@/components/useMapData";
import { useT } from "@/lib/i18n";


function UrgentRequests() {
  const { t, loc } = useT();
  const [rows, setRows] = useState<BloodRequest[] | null>(null);
  useEffect(() => {
    fetch("/api/requests", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setRows((d.requests ?? []).slice(0, 8)))
      .catch(() => setRows([]));
  }, []);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <h2 className="mb-3 text-2xl font-bold text-gray-900">{t("জরুরি অনুরোধ")}</h2>
      {rows && rows.length === 0 && (
        <p className="rounded-xl border border-gray-200 bg-white px-4 py-5 text-center text-sm font-medium text-gray-500 shadow-sm">{t("আর কোনো অনুরোধ নেই")}</p>
      )}
      <div className={`stagger -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 pt-1 ${rows && rows.length === 0 ? "hidden" : ""}`}>
        {rows === null
          ? [0, 1].map((i) => <div key={i} className="h-24 w-64 shrink-0 animate-pulse rounded-xl bg-navy-light" />)
          : rows.map((r) => (
              <div key={r.id} className="lift w-72 shrink-0 snap-start rounded-xl border border-gray-200 border-l-4 border-l-brand bg-white p-3 shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-bold text-brand">
                    <span className="relative flex h-2.5 w-2.5" aria-hidden>
                      <span className="absolute inline-flex h-full w-full rounded-full bg-brand opacity-60 motion-safe:animate-ping" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand" />
                    </span>
                    {t("জরুরি")}: {r.bloodGroup}
                  </p>
                  <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">{r.units} {t("ব্যাগ লাগবে")}</span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-gray-900">{r.hospital}</p>
                    <p className="truncate text-xs text-gray-500">{loc(r.district)}</p>
                  </div>
                  <Link href="/requests" className="shrink-0 rounded-md bg-brand px-3 py-1.5 text-xs font-bold uppercase text-white hover:bg-brand-dark">{t("রক্ত দিন")}</Link>
                </div>
              </div>
            ))}
      </div>
    </section>
  );
}

function useHeroImage() {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/settings?r=hero-info", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.version && setSrc(`/api/settings?r=hero&v=${d.version}`))
      .catch(() => {});
  }, []);
  return src;
}

function HomeImpact() {
  const { t } = useT();
  const [d, setD] = useState<{ verifiedDonations: number; successfulRequests: number; totalRequests: number; activeDonors: number } | null>(null);
  useEffect(() => {
    fetch("/api/settings?r=impact", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((x) => x && setD(x))
      .catch(() => {});
  }, []);
  if (!d) return null;
  const tiles = [
    { icon: Users, v: d.activeDonors, l: "অনুমোদিত ডোনার" },
    { icon: CheckCircle2, v: d.successfulRequests, l: "সফল অনুরোধ" },
    { icon: ClipboardList, v: d.totalRequests, l: "মোট অনুরোধ" },
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <Reveal>
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy to-navy-deep p-6 text-center text-white shadow-lg">
          <Heartbeat className="absolute inset-x-0 top-1/2 h-20 w-full -translate-y-1/2 text-brand/50" />
          <p className="relative text-xs font-semibold tracking-widest text-blue-100">{t("বাঁচানো জীবন")}</p>
          <p className="relative mt-1 text-6xl font-extrabold"><CountUp value={Number(d.verifiedDonations ?? 0)} /></p>
        </div>
      </Reveal>
      <h2 className="mb-3 mt-8 text-2xl font-bold text-gray-900">{t("আমাদের প্রভাব")}</h2>
      <div className="grid grid-cols-3 gap-3">
        {tiles.map(({ icon: Icon, v, l }, i) => (
          <Reveal key={l} delay={i * 90}>
            <div className="lift h-full rounded-2xl border border-navy/10 bg-navy-light p-4 text-center">
              <Icon className="mx-auto mb-1 text-navy" size={24} aria-hidden />
              <p className="text-3xl font-extrabold text-navy"><CountUp value={Number(v ?? 0)} /></p>
              <p className="text-xs text-gray-600">{t(l)}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/** হৃৎস্পন্দনের রেখা (সাজসজ্জা)। */
function Heartbeat({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 600 80" preserveAspectRatio="none" fill="none" aria-hidden>
      <path className="ecg" pathLength={100} d="M0 40H150l14-10 14 10h30l12 22 18-56 18 62 14-28h40l16-14 18 14h60l12 22 18-56 18 62 14-28h134" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** সবচেয়ে বেশি ডোনার যেসব থানায়, সাথে ম্যাপের লিংক। */
function MapTeaser() {
  const { t } = useT();
  const areas = useMapData() ?? [];
  if (!areas.length) return null;
  const top = [...areas].sort((a, b) => b.total - a.total).slice(0, 5);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-10">
      <Reveal>
        <div className="grid gap-6 rounded-3xl border border-red-100 bg-gradient-to-br from-white to-brand-light p-6 shadow-sm md:grid-cols-2 md:p-8">
          <div className="flex flex-col items-start justify-center">
            <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand text-white shadow-lg shadow-brand/30"><MapPin size={24} aria-hidden /></span>
            <h2 className="text-2xl font-bold text-gray-900 md:text-3xl">{t("আপনার থানায় কত ডোনার?")}</h2>
            <p className="mt-2 text-sm text-gray-600">{t("{n} টি থানায় ডোনার আছেন। ম্যাপে দেখুন কোথায় বেশি, কোথায় কম।", { n: areas.length })}</p>
            <Link href="/map" className="btn mt-5">{t("ম্যাপ খুলুন")} →</Link>
          </div>
          <ol className="space-y-3 self-center">
            {top.map((a, i) => (
              <li key={a.key}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-medium text-gray-800">{a.thana} <span className="text-xs text-gray-500">{a.district}</span></span>
                  <b className="tabular-nums text-gray-900">{a.total}</b>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-white">
                  <div className="grow-x h-full rounded-full bg-brand" style={{ width: `${(a.total / top[0].total) * 100}%`, animationDelay: `${150 + i * 90}ms` }} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Reveal>
    </section>
  );
}

export default function HomeContent() {
  const { t } = useT();
  const hero = useHeroImage();
  const steps = [
    { icon: UserPlus, title: "ডোনার নিবন্ধন", text: "রক্তের গ্রুপ, এলাকা ও শেষ রক্তদানের তারিখসহ নিজের তথ্য দিন এবং OTP দিয়ে নম্বর যাচাই করুন।" },
    { icon: Search, title: "রক্ত খুঁজুন", text: "রক্তের গ্রুপ, জেলা ও উপজেলা দিয়ে কাছের ডোনার খুঁজে নিন।" },
    { icon: HeartHandshake, title: "সরাসরি যোগাযোগ", text: "অনুমোদিত ডোনাররা ফোন নম্বর দেখে কল, WhatsApp বা SMS করতে পারবেন।" },
  ];
  return (
    <>
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_70%_40%,#12264d,#050b18_70%)] text-white">
        {/* অ্যাডমিনের দেওয়া ব্যানার ছবি থাকলে হালকা করে পেছনে */}
        {hero && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={hero} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />
          </>
        )}
        <Heartbeat className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full text-brand/50" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-2 px-5 pb-12 pt-10 md:grid-cols-2 md:py-6">
          <div>
            <h1 className="rise text-5xl font-extrabold uppercase leading-[1.15] tracking-tight md:text-6xl lg:text-7xl">
              {t("জীবন বাঁচানোর")}
              <span className="block text-[#ff3355] [text-shadow:0_0_40px_rgba(255,45,85,0.55)]">{t("উপহার দিন")}</span>
            </h1>
            <p className="rise mt-4 max-w-md text-base text-blue-100 [animation-delay:120ms] md:text-lg">
              {t("আপনার রক্তদান বদলে দেয় অনেক জীবন। রক্তের জন্য খুঁজুন অথবা আজই ডোনার হিসেবে নিবন্ধন করুন।")}
            </p>
            <div className="rise mt-7 flex max-w-md items-center gap-5 [animation-delay:240ms]">
              <Link href="/sos" aria-label={t("SOS জরুরি রক্ত খোঁজ")} className="sos-ring relative grid h-24 w-24 shrink-0 place-items-center rounded-full bg-gradient-to-br from-red-500 to-brand-dark text-2xl font-black shadow-[0_0_44px_rgba(255,45,85,0.65)] transition hover:scale-105 active:scale-95">
                SOS
              </Link>
              <div className="grid flex-1 gap-3">
                <Link href="/dashboard?tab=search" className="inline-flex items-center justify-center rounded-xl bg-white px-3 py-3 text-center text-sm font-bold uppercase text-navy-deep shadow-lg transition hover:-translate-y-0.5 active:scale-95">
                  {t("রক্ত খুঁজুন")}
                </Link>
                <Link href="/dashboard?tab=register" className="inline-flex items-center justify-center rounded-xl bg-white/10 px-3 py-3 text-center text-sm font-bold uppercase text-white ring-1 ring-white/30 transition hover:-translate-y-0.5 hover:bg-white/20 active:scale-95">
                  {t("ডোনার হোন")}
                </Link>
              </div>
            </div>
          </div>
          <LiveMapHero />
        </div>
      </section>

      <UrgentRequests />
      <BloodBags />
      <HomeImpact />

      <MapTeaser />

      <section className="mx-auto max-w-6xl px-4 py-14">
        <Reveal>
          <BloodCompat />
        </Reveal>
      </section>

      <section className="bg-red-50/60">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="mb-6 text-center text-xl font-bold text-gray-900">{t("কীভাবে কাজ করে")}</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, text }, i) => (
              <Reveal key={title} delay={i * 120}>
              <div className="lift h-full rounded-2xl border border-red-100 bg-white p-5 text-center shadow-sm">
                <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-brand-light text-brand">
                  <Icon size={22} aria-hidden />
                </span>
                <h3 className="font-semibold text-gray-900">{t(title)}</h3>
                <p className="mt-1 text-sm text-gray-600">{t(text)}</p>
              </div>
              </Reveal>
            ))}
          </div>
          <p className="mt-6 flex items-center justify-center gap-1 text-center text-sm text-gray-500">
            <LockKeyhole size={14} /> {t("ডোনারদের গোপনীয়তা রক্ষায় ফোন নম্বর শুধু যাচাইকৃত ডোনারদের দেখানো হয়।")}
          </p>
          <p className="mt-2 flex items-center justify-center gap-1 text-sm text-gray-500">
            <MapPin size={14} aria-hidden /> {t("বাংলাদেশের ৮ বিভাগ, ৬৪ জেলার সব উপজেলা সমর্থিত")}
          </p>
        </div>
      </section>

      <LatestNews />
    </>
  );
}
