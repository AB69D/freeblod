"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowLeft, Radar, X } from "lucide-react";
import DonorCard from "@/components/DonorCard";
import { LocationSelect, Loc } from "@/components/ui";
import { BLOOD_GROUPS, PublicDonor } from "@/lib/utils";
import { useT } from "@/lib/i18n";

type Found = PublicDonor & { km: number; at: [number, number] };
type Step = "ask" | "scan" | "done";
const SWEEP_MS = 2400;

/** রাডারে বিন্দুর জায়গা: দিক আসল, দূরত্ব অনুপাতে (কাছেরগুলো যেন গায়ে গায়ে না লাগে তাই বর্গমূল)। */
function blip(origin: [number, number], d: Found, i: number, max: number) {
  const dy = d.at[0] - origin[0], dx = (d.at[1] - origin[1]) * 0.916;
  // একই থানার ডোনারদের আলাদা আলাদা দিকে ছড়িয়ে দেখানো হয়
  const angle = d.km === 0 ? i * 2.399 : Math.atan2(dx, dy) + ((i % 5) - 2) * 0.09;
  const r = d.km === 0 ? 11 + (i % 4) * 3 : 18 + 28 * Math.sqrt(d.km / max);
  const turn = (angle / (Math.PI * 2) + 1) % 1;
  return { left: 50 + r * Math.sin(angle), top: 50 - r * Math.cos(angle), delay: turn * SWEEP_MS };
}

export function SosFinder() {
  const { t } = useT();
  const [step, setStep] = useState<Step>("ask");
  const [bg, setBg] = useState("");
  const [loc, setLoc] = useState<Loc>({ division: "", district: "", upazila: "" });
  const [origin, setOrigin] = useState<[number, number]>([0, 0]);
  const [found, setFound] = useState<Found[]>([]);
  const [error, setError] = useState("");
  const run = useRef(0);

  async function scan(e: React.FormEvent) {
    e.preventDefault();
    if (!bg) return setError(t("রক্তের গ্রুপ ও থানা বাছুন।"));
    setError("");
    setFound([]);
    setStep("scan");
    const mine = ++run.current;
    try {
      const r = await fetch(`/api/sos?${new URLSearchParams({ bloodGroup: bg, district: loc.district, upazila: loc.upazila })}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      if (mine !== run.current) return;
      setOrigin(data.origin);
      setFound(data.donors);
      // রাডার অন্তত এক পাক ঘুরুক, তারপর তালিকা
      setTimeout(() => mine === run.current && setStep("done"), SWEEP_MS + 300);
    } catch (err) {
      if (mine !== run.current) return;
      setError(t(err instanceof Error && err.message ? err.message : "সমস্যা হয়েছে"));
      setStep("ask");
    }
  }

  const back = () => {
    run.current++;
    setStep("ask");
  };
  const max = Math.max(1, ...found.map((d) => d.km));

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-[radial-gradient(circle_at_50%_0%,#3a0a18,#0a0f1f_60%)] text-white">
      <div className="mx-auto max-w-5xl px-4 pb-16 pt-4">
        <div className="flex items-center justify-between">
          {step === "ask" ? <span /> : (
            <button type="button" onClick={back} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-white/80 hover:bg-white/10"><ArrowLeft size={18} /> {t("আবার খুঁজুন")}</button>
          )}
          <Link href="/" aria-label={t("বন্ধ করুন")} className="rounded-full bg-white/10 p-2 hover:bg-white/20"><X size={22} /></Link>
        </div>

        {step === "ask" && (
          <form onSubmit={scan} className="rise mx-auto max-w-xl space-y-6 pt-4 text-center">
            <div>
              <h1 className="text-4xl font-extrabold md:text-5xl">{t("জরুরি রক্ত দরকার?")}</h1>
              <p className="mt-2 text-white/70">{t("গ্রুপ আর থানা বাছুন। কাছের প্রস্তুত ডোনার খুঁজে দিচ্ছি।")}</p>
            </div>
            <div className="grid grid-cols-4 gap-3" role="group" aria-label={t("রক্তের গ্রুপ")}>
              {BLOOD_GROUPS.map((g) => (
                <button key={g} type="button" aria-pressed={bg === g} onClick={() => setBg(g)}
                  className={`rounded-2xl border-2 py-4 text-2xl font-extrabold transition active:scale-95 ${bg === g ? "scale-105 border-white bg-brand shadow-[0_0_32px_rgba(255,45,85,0.7)]" : "border-white/20 bg-white/5 hover:border-white/50"}`}>
                  {g}
                </button>
              ))}
            </div>
            <div className="grid gap-3 rounded-2xl bg-white p-4 text-left text-gray-900 sm:grid-cols-3">
              <LocationSelect value={loc} onChange={setLoc} />
            </div>
            {error && <p role="alert" className="rounded-lg bg-white/10 px-3 py-2 text-sm text-amber-200">{error}</p>}
            <button className="sos-ring relative mx-auto grid h-32 w-32 place-items-center rounded-full bg-gradient-to-br from-red-500 to-brand-dark text-3xl font-black shadow-[0_0_60px_rgba(255,45,85,0.6)] transition active:scale-95">
              SOS
            </button>
          </form>
        )}

        {step !== "ask" && (
          <div className="pt-2 text-center">
            <p className="mb-4 text-lg font-semibold" role="status">
              {step === "scan"
                ? t("{t} এর আশপাশে খোঁজা হচ্ছে…", { t: loc.upazila })
                : found.length
                  ? t("{n} জন প্রস্তুত ডোনার পাওয়া গেছে", { n: found.length })
                  : t("কাছাকাছি কোনো প্রস্তুত ডোনার পাওয়া যায়নি।")}
            </p>
            <div className="relative mx-auto aspect-square w-full max-w-[22rem] overflow-hidden rounded-full border border-emerald-300/30 bg-emerald-950/40" aria-hidden>
              {[25, 50, 75].map((s) => <span key={s} className="absolute rounded-full border border-emerald-300/20" style={{ inset: `${(100 - s) / 2}%` }} />)}
              <span className="absolute inset-x-0 top-1/2 h-px bg-emerald-300/15" />
              <span className="absolute inset-y-0 left-1/2 w-px bg-emerald-300/15" />
              <span className="radar-sweep absolute inset-0 rounded-full" />
              <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-400 shadow-[0_0_14px_#38bdf8]" />
              {found.map((d, i) => {
                const p = blip(origin, d, i, max);
                return (
                  <span key={d.id} className="radar-blip absolute grid h-8 w-8 place-items-center rounded-full bg-brand text-[10px] font-bold shadow-[0_0_16px_rgba(255,45,85,0.9)]"
                    style={{ left: `calc(${p.left}% - 1rem)`, top: `calc(${p.top}% - 1rem)`, animationDelay: `${p.delay}ms` }}>
                    {d.bloodGroup}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="mt-8">
            {found.length === 0 ? (
              <div className="text-center">
                <Link href="/requests" className="btn"><Radar size={16} /> {t("রক্তের অনুরোধ দিন")}</Link>
              </div>
            ) : (
              <>
                <ul className="stagger grid gap-4 text-left text-gray-800 sm:grid-cols-2 lg:grid-cols-3">
                  {found.map((d) => (
                    <li key={d.id}>
                      <p className="mb-1 text-xs font-semibold text-emerald-200">{d.km === 0 ? t("আপনার থানায়") : t("প্রায় {n} কিমি দূরে", { n: d.km })}</p>
                      <DonorCard d={d} />
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-center text-xs text-white/60">{t("দূরত্ব থানার মাঝখান থেকে সরলরেখায় আনুমানিক। রক্ত নেওয়ার আগে হাসপাতালে ক্রস-ম্যাচ অবশ্যই করাতে হবে।")}</p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
