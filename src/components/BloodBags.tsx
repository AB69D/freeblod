"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMapData } from "@/components/useMapData";
import { BLOOD_GROUPS } from "@/lib/utils";
import { useT } from "@/lib/i18n";

const BAG = "M22 14h56a8 8 0 0 1 8 8v78c0 14-12 24-36 24s-36-10-36-24V22a8 8 0 0 1 8-8Z";

/** একটি রক্তের ব্যাগ: level (০–১) অনুযায়ী ভরা, ওপরে ঢেউ। */
function Bag({ id, level }: { id: string; level: number }) {
  // ব্যাগের ভেতর y=14 (পুরো ভরা) থেকে y=124 (খালি)
  const y = 124 - level * 100;
  return (
    <svg viewBox="0 0 100 140" className="mx-auto h-32 w-full" aria-hidden>
      <defs>
        <clipPath id={id}><path d={BAG} /></clipPath>
      </defs>
      <path d="M40 14V4h20v10M50 124v14" stroke="#9ca3af" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d={BAG} fill="#fff5f6" />
      <g clipPath={`url(#${id})`}>
        <g className="bag-level" style={{ transform: `translateY(${y}px)` }}>
          <path className="bag-wave-back" d="M-100 4q25-8 50 0t50 0 50 0 50 0 50 0 50 0V140H-100Z" fill="#ee6b7f" />
          <path className="bag-wave" d="M-100 6q25 8 50 0t50 0 50 0 50 0 50 0 50 0V140H-100Z" fill="#c8102e" />
        </g>
      </g>
      <path d={BAG} fill="none" stroke="#c8102e" strokeOpacity="0.45" strokeWidth="2.5" />
      <path d="M24 28v62" stroke="#fff" strokeOpacity="0.55" strokeWidth="5" strokeLinecap="round" />
      <rect x="29" y="45" width="42" height="28" rx="7" fill="#fff" fillOpacity="0.94" />
    </svg>
  );
}

/** গ্রুপ অনুযায়ী এখন রক্ত দিতে প্রস্তুত ডোনার। (রক্তের মজুদ নয়।) */
export function BloodBags() {
  const { t } = useT();
  const areas = useMapData();
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setSeen(true);
        io.disconnect();
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [areas]);

  if (!areas?.length) return null;
  const ready = BLOOD_GROUPS.map((g) => ({ g, n: areas.reduce((sum, a) => sum + (a.groups[g]?.ready ?? 0), 0) }));
  const max = Math.max(1, ...ready.map((r) => r.n));
  // সবচেয়ে বেশি গ্রুপের ১০%-এর কম (অন্তত ১০ জনের কম) হলে "ডোনার দরকার"
  const low = Math.max(10, Math.ceil(max * 0.1));

  return (
    <section className="mx-auto max-w-6xl px-4 pt-12">
      <h2 className="text-center text-2xl font-bold text-gray-900 md:text-3xl">{t("কোন গ্রুপে কত ডোনার প্রস্তুত")}</h2>
      <p className="mt-1 text-center text-sm text-gray-500">{t("এটি রক্তের মজুদ নয়, এখন রক্ত দিতে পারেন এমন ডোনারের সংখ্যা। ব্যাগে চাপ দিলে ডোনার দেখবেন।")}</p>
      <div ref={ref} className="mt-6 grid grid-cols-4 gap-2 md:grid-cols-8 md:gap-3">
        {ready.map(({ g, n }) => (
          <Link key={g} href={`/dashboard?tab=search&bg=${encodeURIComponent(g)}`}
            className={`lift relative rounded-2xl border bg-white px-1 pb-2 pt-3 text-center shadow-sm ${n < low ? "need-glow border-brand" : "border-red-100"}`}>
            <div className="relative">
              <Bag id={`bag-${g.replace("+", "p").replace("-", "n")}`} level={seen && n > 0 ? 0.08 + 0.84 * (n / max) : 0} />
              <span className="absolute inset-x-0 top-[34%] text-base font-extrabold text-brand md:text-lg">{g}</span>
            </div>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-gray-900">{n}</p>
            <p className={`min-h-4 text-[11px] font-semibold ${n < low ? "text-brand" : "text-gray-400"}`}>{n < low ? t("ডোনার দরকার") : t("প্রস্তুত")}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
