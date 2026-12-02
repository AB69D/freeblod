"use client";

import Link from "next/link";
import { useState } from "react";
import { Droplet, Search } from "lucide-react";
import { BLOOD_GROUPS, donorsFor, recipientsFor } from "@/lib/utils";
import { useT } from "@/lib/i18n";

type Mode = "give" | "take";
/** বৃত্তের ওপর i-তম গ্রুপের অবস্থান (শতাংশে)। */
const spot = (i: number) => {
  const a = (i / BLOOD_GROUPS.length) * 2 * Math.PI - Math.PI / 2;
  return { x: 50 + 40 * Math.cos(a), y: 50 + 40 * Math.sin(a) };
};

/** নিজের গ্রুপ বাছলে দেখায় কাকে রক্ত দেওয়া যায় / কার কাছ থেকে নেওয়া যায় (লোহিত রক্তকণিকার হিসাব)। */
export function BloodCompat() {
  const { t } = useT();
  const [group, setGroup] = useState<string>("O+");
  const [mode, setMode] = useState<Mode>("give");
  const match = mode === "give" ? recipientsFor(group) : donorsFor(group);

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === m}
      onClick={() => setMode(m)}
      className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${mode === m ? "bg-brand text-white shadow" : "text-gray-600 hover:text-brand"}`}
    >
      {t(label)}
    </button>
  );

  return (
    <div className="grid items-center gap-8 md:grid-cols-2">
      <div className="space-y-5">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 md:text-3xl">{t("রক্তের মিল দেখুন")}</h2>
          <p className="mt-1 text-sm text-gray-600">{t("আপনার রক্তের গ্রুপে চাপ দিন।")}</p>
        </div>
        <div className="flex gap-1 rounded-xl bg-brand-light p-1">
          {tab("give", "কাকে দিতে পারি")}
          {tab("take", "কার থেকে নিতে পারি")}
        </div>
        <p className="min-h-14 text-gray-800" role="status">
          {t(mode === "give" ? "{g} গ্রুপ যাদের রক্ত দিতে পারে:" : "{g} গ্রুপ যাদের থেকে রক্ত নিতে পারে:", { g: group })}{" "}
          <b className="text-brand">{match.join(", ")}</b>
        </p>
        <Link href={`/dashboard?tab=search&bg=${encodeURIComponent(group)}`} className="btn">
          <Search size={16} /> {t("{g} ডোনার খুঁজুন", { g: group })}
        </Link>
        <p className="text-xs text-gray-500">{t("এটি সাধারণ ধারণা (লোহিত রক্তকণিকা)। রক্ত নেওয়ার আগে হাসপাতালে ক্রস-ম্যাচ অবশ্যই করাতে হবে।")}</p>
      </div>

      <div className="relative mx-auto aspect-square w-full max-w-sm">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
          <circle cx="50" cy="50" r="40" fill="none" stroke="#f3d3d8" strokeWidth="0.4" />
          {BLOOD_GROUPS.map((g, i) => {
            if (!match.includes(g)) return null;
            const p = spot(i);
            // দেওয়ার সময় রক্ত মাঝখান থেকে বাইরে যায়, নেওয়ার সময় বাইরে থেকে ভেতরে
            const [a, b] = mode === "give" ? [{ x: 50, y: 50 }, p] : [p, { x: 50, y: 50 }];
            return <line key={`${group}${mode}${g}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#c8102e" strokeWidth="0.9" strokeLinecap="round" className="flow-line" />;
          })}
        </svg>
        <span className="absolute left-1/2 top-1/2 grid h-24 w-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white shadow-lg ring-4 ring-brand-light">
          <span className="beat flex flex-col items-center text-brand">
            <Droplet size={30} fill="currentColor" aria-hidden />
            <span className="text-xl font-extrabold">{group}</span>
          </span>
        </span>
        {BLOOD_GROUPS.map((g, i) => {
          const p = spot(i);
          const on = match.includes(g);
          return (
            <button
              key={g}
              type="button"
              aria-pressed={group === g}
              aria-label={g}
              onClick={() => setGroup(g)}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              className={`absolute grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 text-base font-bold transition duration-300 hover:scale-110 active:scale-95 ${
                on ? "border-brand bg-brand text-white shadow-lg shadow-brand/30" : "border-gray-200 bg-white text-gray-400"
              } ${group === g ? "ring-4 ring-navy ring-offset-2" : ""}`}
            >
              {g}
            </button>
          );
        })}
      </div>
    </div>
  );
}
