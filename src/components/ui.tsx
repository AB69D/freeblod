"use client";

import { Share2, CheckCircle2, Loader2, Droplet, Pin, Newspaper } from "lucide-react";
import { useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { LOCATIONS } from "@/data/locations";
import Link from "next/link";
import { NewsItem } from "@/lib/utils";


// ───── ShareButton.tsx ─────────────────────────────────────────────
export function ShareButton({ text, path = "/requests" }: { text: string; path?: string }) {
  const { t } = useT();
  async function share() {
    const url = `${window.location.origin}${path}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Free Blood Bank", text, url });
        return;
      } catch {
        /* cancelled */
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank", "noopener");
  }
  return (
    <button type="button" onClick={share} className="btn-outline px-3 py-2 text-xs">
      <Share2 size={14} /> {t("শেয়ার")}
    </button>
  );
}

// ───── Turnstile.tsx ───────────────────────────────────────────────
declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
    };
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/** Cloudflare Turnstile widget. Renders nothing if no site key is configured. */
export function Turnstile({ onToken, resetSignal }: { onToken: (t: string) => void; resetSignal: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);

  useEffect(() => {
    if (!SITE_KEY) return;
    const render = () => {
      if (!ref.current || !window.turnstile || id.current) return;
      id.current = window.turnstile.render(ref.current, {
        sitekey: SITE_KEY,
        callback: (t: string) => onToken(t),
        "expired-callback": () => onToken(""),
      });
    };
    if (window.turnstile) render();
    else {
      let s = document.querySelector<HTMLScriptElement>("script[data-turnstile]");
      if (!s) {
        s = document.createElement("script");
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        s.async = true;
        s.dataset.turnstile = "1";
        document.head.appendChild(s);
      }
      s.addEventListener("load", render);
      return () => s?.removeEventListener("load", render);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (resetSignal > 0 && id.current) {
      window.turnstile?.reset(id.current);
      onToken("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  if (!SITE_KEY) return null;
  return <div ref={ref} className="my-2" />;
}

// ───── PhoneOtp.tsx ────────────────────────────────────────────────

/**
 * Phone number + OTP verification.
 * purpose "register"/"request": calls onVerified(phone, proofToken).
 * purpose "login": server sets the session cookie, onVerified(phone, null).
 */
export function PhoneOtp({
  purpose,
  onVerified,
  onReset,
  label,
}: {
  purpose: "register" | "join" | "login" | "request" | "hospital_register" | "hospital_login";
  onVerified: (phone: string, token: string | null) => void;
  onReset?: () => void;
  label?: string;
}) {
  const { t } = useT();
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState<"phone" | "code" | "done">("phone");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [devCode, setDevCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [tsToken, setTsToken] = useState("");
  const [tsReset, setTsReset] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const i = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(i);
  }, [cooldown]);

  async function post(url: string, body: Record<string, unknown>) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  }

  async function send() {
    setMsg("");
    if (SITE_KEY && !tsToken) return setMsg(t("বট যাচাই সম্পন্ন করুন।"));
    setBusy(true);
    const { ok, data } = await post("/api/otp/send", { phone, purpose, turnstileToken: tsToken });
    setBusy(false);
    setTsReset((n) => n + 1);
    if (!ok) {
      const m = String(data.error || "কিছু একটা সমস্যা হয়েছে।");
      const wait = m.match(/(\d+) সেকেন্ড/);
      if (wait) setCooldown(Number(wait[1]));
      return setMsg(wait ? t("আবার OTP পাঠাতে {n} সেকেন্ড অপেক্ষা করুন।", { n: wait[1] }) : t(m));
    }
    setStep("code");
    setCooldown(60);
    setDevCode(data.devCode ?? "");
  }

  async function verify() {
    setMsg("");
    setBusy(true);
    const { ok, data } = await post("/api/otp/verify", { phone, purpose, code });
    setBusy(false);
    if (!ok) return setMsg(t(String(data.error || "কিছু একটা সমস্যা হয়েছে।")));
    setStep("done");
    onVerified(phone, data.token ?? null);
  }

  if (step === "done") {
    return (
      <div>
        <span className="label">{label ?? t("মোবাইল নম্বর")}</span>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-700">
          <span className="flex items-center gap-2">
            <CheckCircle2 size={18} /> {phone} — {t("যাচাই হয়েছে")}
          </span>
          {purpose !== "login" && purpose !== "hospital_login" && (
            <button
              type="button"
              className="text-xs underline"
              onClick={() => {
                setStep("phone");
                setCode("");
                setMsg("");
                onReset?.();
              }}
            >
              {t("পরিবর্তন")}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <label className="block">
        <span className="label">{label ?? t("মোবাইল নম্বর")} *</span>
        <input
          className="field"
          inputMode="tel"
          autoComplete="tel"
          placeholder="01XXXXXXXXX"
          value={phone}
          disabled={step === "code"}
          onChange={(e) => setPhone(e.target.value)}
        />
      </label>

      {step === "phone" && <Turnstile onToken={setTsToken} resetSignal={tsReset} />}

      {step === "phone" ? (
        <button type="button" className="btn-outline w-full sm:w-auto" disabled={busy || phone.length < 11} onClick={send}>
          {busy && <Loader2 size={16} className="animate-spin" />} {t("OTP পাঠান")}
        </button>
      ) : (
        <div className="space-y-2">
          <label className="block">
            <span className="label">{t("৬ সংখ্যার OTP কোড")}</span>
            <input
              className="field tracking-widest"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          {devCode && (
            <p className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-700">Dev mode OTP: {devCode}</p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn" disabled={busy || code.length !== 6} onClick={verify}>
              {busy && <Loader2 size={16} className="animate-spin" />} {t("যাচাই করুন")}
            </button>
            <button
              type="button"
              className="text-sm text-brand underline disabled:text-gray-400 disabled:no-underline"
              disabled={cooldown > 0 || busy}
              onClick={() => {
                setStep("phone");
                setCode("");
              }}
            >
              {cooldown > 0 ? t("{n} সেকেন্ড পর আবার পাঠান", { n: cooldown }) : t("নম্বর পরিবর্তন / আবার পাঠান")}
            </button>
          </div>
        </div>
      )}

      {msg && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {msg}
        </p>
      )}
    </div>
  );
}

// ───── LocationSelect.tsx ──────────────────────────────────────────
export type Loc = { division: string; district: string; upazila: string };

export function LocationSelect({
  value,
  onChange,
  allLabel,
}: {
  value: Loc;
  onChange: (v: Loc) => void;
  /** If set, each dropdown has an "all" option with this label (used for search). Otherwise fields are required. */
  allLabel?: string;
}) {
  const { t, loc } = useT();
  const required = !allLabel;
  const div = LOCATIONS.find((d) => d.name === value.division);
  const dist = div?.districts.find((d) => d.name === value.district);
  const ph = (text: string) => <option value="">{allLabel ?? text}</option>;
  const star = required ? " *" : "";

  return (
    <>
      <label className="block">
        <span className="label">
          {t("বিভাগ")}
          {star}
        </span>
        <select
          className="field"
          required={required}
          value={value.division}
          onChange={(e) => onChange({ division: e.target.value, district: "", upazila: "" })}
        >
          {ph(t("বিভাগ নির্বাচন করুন"))}
          {LOCATIONS.map((d) => (
            <option key={d.name} value={d.name}>
              {loc(d.name)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">
          {t("জেলা")}
          {star}
        </span>
        <select
          className="field"
          required={required}
          disabled={!div}
          value={value.district}
          onChange={(e) => onChange({ ...value, district: e.target.value, upazila: "" })}
        >
          {ph(t("জেলা নির্বাচন করুন"))}
          {div?.districts.map((d) => (
            <option key={d.name} value={d.name}>
              {loc(d.name)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">
          {t("থানা / উপজেলা")}
          {star}
        </span>
        <select
          className="field"
          required={required}
          disabled={!dist}
          value={value.upazila}
          onChange={(e) => onChange({ ...value, upazila: e.target.value })}
        >
          {ph(t("থানা / উপজেলা নির্বাচন করুন"))}
          {dist?.upazilas.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

// ───── Legal.tsx ─────
const wrap = "mx-auto max-w-3xl px-4 py-10";
const h = "mb-4 text-2xl font-bold text-gray-900";
const ul = "list-disc space-y-2 pl-5 text-gray-700";

export function Terms() {
  const { lang } = useT();
  return (
    <div className={wrap}>
      {lang === "bn" ? (
        <>
          <h1 className={h}>শর্তাবলী</h1>
          <ul className={ul}>
            <li>Free Blood Bank একটি বিনামূল্যের স্বেচ্ছাসেবী প্ল্যাটফর্ম। এটি রক্তদাতা ও রক্তগ্রহীতার মধ্যে যোগাযোগে সহায়তা করে; রক্তের গুণমান বা সরবরাহের নিশ্চয়তা দেয় না।</li>
            <li>নিবন্ধনের সময় আপনাকে সঠিক তথ্য দিতে হবে। ভুল বা অন্যের তথ্য দিয়ে নিবন্ধন করা নিষেধ।</li>
            <li>রক্তদানের আগে আপনার স্বাস্থ্য ও যোগ্যতা নিশ্চিত করার দায়িত্ব আপনার। সাধারণত দুই রক্তদানের মধ্যে অন্তত ৩ মাস বিরতি দরকার। প্রয়োজনে চিকিৎসকের পরামর্শ নিন।</li>
            <li>ডোনার ও রক্তের অনুরোধের ফোন নম্বর শুধু লগইন করা অনুমোদিত ডোনার ও অ্যাডমিন দেখতে পারবেন। সেই নম্বর ব্যবহার করে বিরক্ত করা, বিজ্ঞাপন পাঠানো বা অর্থের বিনিময়ে রক্ত বিক্রি/দালালি করা নিষিদ্ধ।</li>
            <li>নিয়ম ভঙ্গ করলে অ্যাডমিন যেকোনো অ্যাকাউন্ট বা অনুরোধ মুছে ফেলতে পারেন।</li>
            <li>আপনি যেকোনো সময় নিজের অ্যাকাউন্ট থেকে প্রোফাইল পরিবর্তন, সাময়িক বন্ধ বা স্থায়ীভাবে মুছে ফেলতে পারবেন।</li>
          </ul>
        </>
      ) : (
        <>
          <h1 className={h}>Terms of Use</h1>
          <ul className={ul}>
            <li>Free Blood Bank is a free, volunteer-run platform that helps donors and patients get in touch. It does not guarantee blood quality or availability.</li>
            <li>You must provide accurate information. Registering with false details or someone else&apos;s details is not allowed.</li>
            <li>You are responsible for checking your own health and eligibility before donating. A gap of at least 3 months between donations is usually needed. Consult a doctor when in doubt.</li>
            <li>Phone numbers of donors and blood requests are visible only to logged-in approved donors and admins. Using them for harassment, advertising, or selling blood / brokering is prohibited.</li>
            <li>Admins may remove any account or request that breaks these rules.</li>
            <li>You can edit, pause, or permanently delete your profile any time from your account page.</li>
          </ul>
        </>
      )}
    </div>
  );
}

export function Privacy() {
  const { lang } = useT();
  return (
    <div className={wrap}>
      {lang === "bn" ? (
        <>
          <h1 className={h}>গোপনীয়তা নীতি</h1>
          <ul className={ul}>
            <li>আমরা যে তথ্য সংগ্রহ করি: নাম, বয়স (ঐচ্ছিক), মোবাইল নম্বর, রক্তের গ্রুপ, এলাকা (বিভাগ/জেলা/উপজেলা), শেষ রক্তদানের তারিখ ও ধূমপানের তথ্য।</li>
            <li>মোবাইল নম্বর OTP দিয়ে যাচাই করা হয়। নিরাপত্তার জন্য OTP কোড এনক্রিপ্টেড (হ্যাশ) অবস্থায় রাখা হয় এবং ৫ মিনিট পর মেয়াদ শেষ হয়।</li>
            <li>আপনার ফোন নম্বর সাধারণ দর্শকদের কাছে আংশিক আড়াল করা থাকে। শুধু লগইন করা অনুমোদিত ডোনার ও অ্যাডমিন সম্পূর্ণ নম্বর দেখতে পারেন।</li>
            <li>নাম, রক্তের গ্রুপ, এলাকা, শেষ রক্তদানের তারিখ ও ধূমপানের তথ্য অনুমোদনের পর সার্চ রেজাল্টে সবার কাছে দেখা যায়।</li>
            <li>আমরা আপনার তথ্য বিক্রি বা বিজ্ঞাপনের জন্য শেয়ার করি না।</li>
            <li>লগইন সেশনের জন্য একটি নিরাপদ কুকি ব্যবহার করা হয়। বিজ্ঞাপন বা ট্র্যাকিং কুকি ব্যবহার করা হয় না।</li>
            <li>আপনি যেকোনো সময় আপনার অ্যাকাউন্ট থেকে তথ্য সংশোধন, সাময়িক লুকানো বা স্থায়ীভাবে মুছে ফেলতে পারবেন।</li>
          </ul>
        </>
      ) : (
        <>
          <h1 className={h}>Privacy Policy</h1>
          <ul className={ul}>
            <li>Data we collect: name, age (optional), mobile number, blood group, location (division/district/upazila), last donation date, and smoking status.</li>
            <li>Your mobile number is verified by OTP. OTP codes are stored hashed and expire after 5 minutes.</li>
            <li>Your phone number is masked for the general public. Only logged-in approved donors and admins can see the full number.</li>
            <li>After approval, your name, blood group, location, last donation date and smoking status appear in public search results.</li>
            <li>We do not sell your data or share it for advertising.</li>
            <li>A secure cookie is used for your login session. No advertising or tracking cookies are used.</li>
            <li>You can correct, hide (pause), or permanently delete your data any time from your account page.</li>
          </ul>
        </>
      )}
    </div>
  );
}

// ───── News.tsx ─────
// ───── NewsCard.tsx ────────────────────────────────────────────────
export function useNewsDate() {
  const { lang } = useT();
  return (iso?: string | null) =>
    iso ? new Date(iso).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
}

export function NewsCard({ n }: { n: NewsItem }) {
  const { t } = useT();
  const fmt = useNewsDate();
  return (
    <Link href={`/news/${n.id}`} className="flex gap-3 rounded-xl border border-red-100 bg-white p-3 shadow-sm transition hover:border-brand sm:gap-4 sm:p-4">
      {n.hasImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/news/${n.id}/image?v=${new Date(n.updatedAt).getTime()}`} alt="" loading="lazy" className="h-24 w-28 shrink-0 rounded-lg object-cover sm:h-28 sm:w-40" />
      ) : (
        <span className="grid h-24 w-28 shrink-0 place-items-center rounded-lg bg-brand-light text-brand sm:h-28 sm:w-40"><Droplet size={32} fill="currentColor" aria-hidden /></span>
      )}
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 font-semibold text-gray-900">{n.title}</h3>
        {n.summary && <p className="mt-1 line-clamp-2 text-sm text-gray-600">{n.summary}</p>}
        <p className="mt-2 flex items-center gap-2 text-xs text-gray-400">
          {n.pinned && <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-medium text-brand"><Pin size={11} /> {t("গুরুত্বপূর্ণ")}</span>}
          {fmt(n.publishedAt)}
        </p>
      </div>
    </Link>
  );
}

// ───── LatestNews.tsx ──────────────────────────────────────────────
/** হোম পেজের নিচে সর্বশেষ ৫টি খবর। খবর না থাকলে সেকশনই দেখায় না। */
export function LatestNews() {
  const { t } = useT();
  const [items, setItems] = useState<NewsItem[] | null>(null);
  useEffect(() => {
    fetch("/api/news?limit=5", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setItems(d.news ?? []))
      .catch(() => setItems([]));
  }, []);
  if (items && items.length === 0) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900"><Newspaper size={22} className="text-brand" /> {t("সর্বশেষ খবর")}</h2>
        <Link href="/news" className="text-sm font-semibold text-brand hover:underline">{t("সব খবর দেখুন")} →</Link>
      </div>
      {items === null ? (
        <div className="grid gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-red-50" />)}</div>
      ) : (
        <div className="stagger grid gap-3 md:grid-cols-2">{items.map((n) => <NewsCard key={n.id} n={n} />)}</div>
      )}
    </section>
  );
}
