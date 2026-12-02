"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import { Building2, Clock, LogOut, ShieldAlert, XCircle, CheckCircle2, Loader2, MapPin, MessageCircle, MessageSquare, Phone, Search } from "lucide-react";
import { PhoneOtp, LocationSelect, Loc, Turnstile } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { LOCATIONS } from "@/data/locations";
import { BLOOD_GROUPS, formatDate, waLink } from "@/lib/utils";

// ───── page.tsx ────────────────────────────────────────────────────
export default function HospitalPage() {
  const { t, loc } = useT();
  const [me, setMe] = useState<HospitalMe | null>(null);
  const [state, setState] = useState<"loading" | "out" | "in">("loading");
  const [tab, setTab] = useState<"login" | "register">("login");

  const load = useCallback(async () => {
    try {
      const d = await (await fetch("/api/hospital/me", { cache: "no-store" })).json();
      if (d.loggedIn) { setMe(d.hospital); setState("in"); } else setState("out");
    } catch {
      setState((s) => (s === "loading" ? "out" : s));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function logout() {
    await fetch("/api/hospital/logout", { method: "POST" });
    setMe(null);
    setState("out");
  }

  const tabCls = (a: boolean) => `flex-1 rounded-lg px-3 py-2.5 text-center text-sm font-semibold transition ${a ? "bg-brand text-white shadow" : "text-gray-600 hover:bg-brand-light hover:text-brand"}`;

  if (state === "loading") return <div className="mx-auto max-w-5xl px-4 py-16"><div className="h-40 animate-pulse rounded-2xl bg-red-50" /></div>;

  if (state === "out" || !me) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8">
        <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold text-gray-900"><Building2 className="text-brand" /> {t("হাসপাতাল পোর্টাল")}</h1>
        <p className="mb-5 text-sm text-gray-500">{t("যাচাইকৃত হাসপাতাল নিজের জেলার সব ডোনারকে সহজে খুঁজে যোগাযোগ করতে পারবে।")}</p>
        <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex gap-2 rounded-xl bg-red-50 p-1.5">
            <button className={tabCls(tab === "login")} onClick={() => setTab("login")}>{t("হাসপাতাল লগইন")}</button>
            <button className={tabCls(tab === "register")} onClick={() => setTab("register")}>{t("হাসপাতাল নিবন্ধন")}</button>
          </div>
          {tab === "login" ? (
            <>
              <p className="mb-4 text-sm text-gray-500">{t("নিবন্ধনের সময় দেওয়া মোবাইল নম্বরে OTP পাঠানো হবে।")}</p>
              <PhoneOtp purpose="hospital_login" onVerified={() => { load(); }} />
            </>
          ) : (
            <HospitalRegister onDone={load} />
          )}
        </div>
      </div>
    );
  }

  const header = (
    <div className="mb-5 flex items-center justify-between gap-3">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900"><Building2 className="text-brand" /> {t("হাসপাতাল পোর্টাল")}</h1>
      <button onClick={logout} className="btn-outline px-3 py-2 text-sm"><LogOut size={16} /> {t("লগআউট")}</button>
    </div>
  );

  if (me.status === "approved") {
    return <div className="mx-auto max-w-5xl px-4 py-8">{header}<HospitalDashboard h={me} /></div>;
  }

  const info: Record<string, { icon: React.ReactNode; cls: string; title: string; text: string }> = {
    pending: { icon: <Clock size={22} />, cls: "border-amber-200 bg-amber-50 text-amber-900", title: "অনুমোদনের অপেক্ষায়", text: "আপনার আবেদন জমা হয়েছে। অ্যাডমিন DGHS ID ও লাইসেন্স যাচাই করে অনুমোদন দিলে আপনার জেলার ডোনার ড্যাশবোর্ড খুলে যাবে। পরে এই নম্বর দিয়ে লগইন করে দেখুন।" },
    rejected: { icon: <XCircle size={22} />, cls: "border-red-200 bg-red-50 text-red-900", title: "আবেদন বাতিল হয়েছে", text: "যাচাইয়ে আপনার আবেদন গ্রহণ করা যায়নি।" },
    suspended: { icon: <ShieldAlert size={22} />, cls: "border-red-200 bg-red-50 text-red-900", title: "অ্যাক্সেস স্থগিত", text: "আপনার হাসপাতালের অ্যাক্সেস সাময়িকভাবে স্থগিত আছে।" },
  };
  const i = info[me.status] ?? info.pending;
  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      {header}
      <div className={`rounded-2xl border p-5 ${i.cls}`}>
        <p className="flex items-center gap-2 text-lg font-semibold">{i.icon} {t(i.title)}</p>
        <p className="mt-2 text-sm">{t(i.text)}</p>
        {me.reviewNote && <p className="mt-2 rounded-lg bg-white/70 p-2 text-sm">{me.reviewNote}</p>}
        <p className="mt-3 text-xs opacity-80">{t("অ্যাডমিনের সঙ্গে যোগাযোগ করুন")}</p>
      </div>
      <dl className="mt-4 space-y-2 rounded-2xl border border-red-100 bg-white p-5 text-sm shadow-sm">
        {[
          [t("হাসপাতালের নাম"), me.name],
          [t("DGHS Facility ID / Code"), me.dghsId],
          [t("লাইসেন্স রেজিস্ট্রেশন নম্বর"), me.licenseNo],
          [t("হাসপাতালের ঠিকানা"), `${me.address}, ${me.upazila}, ${loc(me.district)}`],
          [t("যোগাযোগের মোবাইল নম্বর"), me.phone],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3"><dt className="w-48 shrink-0 text-gray-500">{k}</dt><dd className="font-medium text-gray-900">{v}</dd></div>
        ))}
      </dl>
    </div>
  );
}

// ───── HospitalDashboard.tsx ───────────────────────────────────────
type HospitalMe = {
  id: number; name: string; dghsId: string; licenseNo: string; address: string;
  division: string; district: string; upazila: string; phone: string;
  status: "pending" | "approved" | "rejected" | "suspended"; reviewNote: string | null;
};
type D = { id: number; name: string; age: number | null; phone: string; bloodGroup: string; upazila: string; address: string | null; lastDonationDate: string | null; nextEligible: string | null; isSmoker: boolean; ready: boolean; paused: boolean };
type Res = { donors: D[]; total: number; pageSize: number; stats: { total: number; ready: number; byGroup: Record<string, { total: number; ready: number }> } };

/** অনুমোদিত হাসপাতালের ড্যাশবোর্ড — শুধু নিজের জেলার ডোনার, এক ট্যাপে কল/WhatsApp/SMS */
function HospitalDashboard({ h }: { h: HospitalMe }) {
  const { t, loc } = useT();
  const [bg, setBg] = useState("");
  const [upazila, setUpazila] = useState("");
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [ready, setReady] = useState(true);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<D[]>([]);
  const [res, setRes] = useState<Res | null>(null);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState("");

  const upazilas = useMemo(() => LOCATIONS.find((d) => d.name === h.division)?.districts.find((d) => d.name === h.district)?.upazilas ?? [], [h]);

  useEffect(() => {
    const i = setTimeout(() => setDq(q), 350);
    return () => clearTimeout(i);
  }, [q]);

  const load = useCallback(
    async (p: number) => {
      setBusy(true);
      setErr("");
      const qs = new URLSearchParams({ page: String(p), ready: ready ? "1" : "0" });
      if (bg) qs.set("bg", bg);
      if (upazila) qs.set("upazila", upazila);
      if (dq) qs.set("q", dq);
      try {
        const r = await fetch(`/api/hospital/donors?${qs}`, { cache: "no-store" });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return setErr(t(String(d.error || "কিছু একটা সমস্যা হয়েছে।")));
        setRes(d);
        setRows((cur) => (p === 1 ? d.donors : [...cur, ...d.donors]));
        setPage(p);
      } catch {
        setErr(t("নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন।"));
      } finally {
        setBusy(false);
      }
    },
    [bg, upazila, dq, ready, t]
  );
  useEffect(() => { load(1); }, [load]);

  const btn = "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-3 text-sm font-semibold transition";
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-br from-brand to-brand-dark p-5 text-white">
        <p className="flex items-center gap-1.5 text-xs text-red-100"><CheckCircle2 size={14} /> {t("যাচাইকৃত হাসপাতাল")}</p>
        <h2 className="mt-1 text-xl font-bold">{h.name}</h2>
        <p className="mt-1 flex items-center gap-1 text-sm text-red-100"><MapPin size={14} /> {t("{d} জেলার ডোনার", { d: loc(h.district) })}</p>
        {res && (
          <div className="mt-4 grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-white/15 p-3"><div className="text-2xl font-bold">{res.stats.total}</div><div className="text-xs">{t("মোট ডোনার")}</div></div>
            <div className="rounded-xl bg-white/15 p-3"><div className="text-2xl font-bold">{res.stats.ready}</div><div className="text-xs">{t("এখন রক্ত দিতে প্রস্তুত")}</div></div>
          </div>
        )}
      </div>

      <div>
        <p className="label">{t("রক্তের গ্রুপ")}</p>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-9">
          <button onClick={() => setBg("")} className={`rounded-lg border py-2 text-sm font-bold ${bg === "" ? "border-brand bg-brand text-white" : "border-gray-300 bg-white text-gray-700"}`}>{t("সব")}</button>
          {BLOOD_GROUPS.map((g) => {
            const c = res?.stats.byGroup[g];
            return (
              <button key={g} onClick={() => setBg(bg === g ? "" : g)} className={`rounded-lg border py-1.5 leading-tight ${bg === g ? "border-brand bg-brand text-white" : "border-gray-300 bg-white text-gray-700 hover:border-brand"}`}>
                <span className="block text-sm font-bold">{g}</span>
                <span className={`block text-[11px] ${bg === g ? "text-red-100" : (c?.ready ?? 0) === 0 ? "text-red-500" : "text-gray-500"}`}>{c ? c.ready : "…"}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto]">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-3.5 text-gray-400" aria-hidden />
          <input className="field pl-9" placeholder={t("নাম, ফোন বা ঠিকানা দিয়ে খুঁজুন")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        </div>
        <select className="field" value={upazila} onChange={(e) => setUpazila(e.target.value)} aria-label="Upazila">
          <option value="">{t("সব উপজেলা")}</option>
          {upazilas.map((u) => <option key={u}>{u}</option>)}
        </select>
        <label className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm">
          <input type="checkbox" checked={ready} onChange={(e) => setReady(e.target.checked)} /> {t("শুধু প্রস্তুত ডোনার")}
        </label>
      </div>

      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

      {busy && rows.length === 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-40 animate-pulse rounded-xl bg-red-50" />)}</div>
      ) : rows.length === 0 && !err ? (
        <div className="rounded-xl border border-dashed border-red-200 p-8 text-center text-gray-500">{t("এই ফিল্টারে কোনো ডোনার পাওয়া যায়নি।")}</div>
      ) : (
        <>
          <p className="text-sm text-gray-500">{t("{n} জন ডোনার পাওয়া গেছে", { n: res?.total ?? rows.length })}</p>
          <div className={`grid gap-3 sm:grid-cols-2 ${busy ? "opacity-60" : ""}`}>
            {rows.map((d) => (
              <div key={d.id} className="rounded-xl border border-red-100 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-gray-900">{d.name}</h3>
                    <p className="mt-0.5 flex items-start gap-1 text-sm text-gray-500"><MapPin size={14} className="mt-0.5 shrink-0" />{d.address ? `${d.address}, ` : ""}{d.upazila}</p>
                  </div>
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-base font-bold text-white">{d.bloodGroup}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  <span className={`rounded-full px-2.5 py-1 font-medium ${d.ready ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}>
                    {d.ready ? t("রক্ত দিতে পারবেন") : d.paused ? t("এখন বিরতিতে") : d.nextEligible ? t("পরবর্তী রক্তদান: {d}", { d: formatDate(d.nextEligible) }) : t("রক্তদানে অযোগ্য (স্বাস্থ্য তথ্য)")}
                  </span>
                  {d.age && <span className="rounded-full bg-gray-100 px-2.5 py-1 text-gray-600">{t("বয়স")}: {d.age}</span>}
                  <span className="rounded-full bg-gray-100 px-2.5 py-1 text-gray-600">{d.lastDonationDate ? t("শেষ রক্তদান: {d}", { d: formatDate(d.lastDonationDate) }) : t("আগে কখনো রক্ত দেননি")}</span>
                </div>
                <p className="mt-3 text-base font-semibold tracking-wide text-gray-900">{d.phone}</p>
                <div className="mt-2 flex gap-2">
                  <a href={`tel:${d.phone}`} className={`${btn} bg-brand text-white hover:bg-brand-dark`}><Phone size={16} /> {t("কল")}</a>
                  <a href={waLink(d.phone)} target="_blank" rel="noopener noreferrer" className={`${btn} border border-green-600 text-green-700 hover:bg-green-50`}><MessageCircle size={16} /> WhatsApp</a>
                  <a href={`sms:${d.phone}`} className={`${btn} border border-gray-300 text-gray-700 hover:bg-gray-50`}><MessageSquare size={16} /> SMS</a>
                </div>
              </div>
            ))}
          </div>
          {res && rows.length < res.total && (
            <button onClick={() => load(page + 1)} disabled={busy} className="btn-outline mx-auto flex">
              {busy && <Loader2 size={16} className="animate-spin" />} {t("আরও দেখুন")}
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ───── HospitalRegister.tsx ────────────────────────────────────────
const EMPTY_LOC: Loc = { division: "", district: "", upazila: "" };

function HospitalRegister({ onDone }: { onDone: () => void }) {
  const { t } = useT();
  const [f, setF] = useState({ name: "", dghsId: "", licenseNo: "", address: "" });
  const [loc, setLoc] = useState<Loc>(EMPTY_LOC);
  const [ver, setVer] = useState<{ phone: string; token: string } | null>(null);
  const [phone, setPhone] = useState("");
  const [otpOn, setOtpOn] = useState<boolean | null>(null);
  const [consent, setConsent] = useState(false);
  const [tsToken, setTsToken] = useState("");
  const [tsReset, setTsReset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setOtpOn(d.registerOtp !== false))
      .catch(() => setOtpOn(true));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    if (otpOn === null) return;
    if (otpOn && !ver) return setMsg(t("মোবাইল নম্বর OTP দিয়ে যাচাই করুন।"));
    if (!otpOn && phone.trim().length < 11) return setMsg(t("সঠিক মোবাইল নম্বর দিন।"));
    if (!consent) return setMsg(t("শর্তে সম্মতি দিন।"));
    setBusy(true);
    try {
      const res = await fetch("/api/hospital/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, ...loc, phone: otpOn ? ver?.phone : phone, consent, ...(otpOn ? { otpToken: ver?.token } : { turnstileToken: tsToken }) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setMsg(t(String(data.error || "কিছু একটা সমস্যা হয়েছে।")));
      onDone();
    } catch {
      setMsg(t("নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন।"));
    } finally {
      setBusy(false);
      if (!otpOn) setTsReset((n) => n + 1);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="label">{t("হাসপাতালের নাম")} *</span>
        <input className="field" required maxLength={150} value={f.name} onChange={(e) => set("name", e.target.value)} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">{t("DGHS Facility ID / Code")} *</span>
          <input className="field uppercase" required maxLength={40} value={f.dghsId} onChange={(e) => set("dghsId", e.target.value)} />
        </label>
        <label className="block">
          <span className="label">{t("লাইসেন্স রেজিস্ট্রেশন নম্বর")} *</span>
          <input className="field uppercase" required maxLength={60} value={f.licenseNo} onChange={(e) => set("licenseNo", e.target.value)} />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-3"><LocationSelect value={loc} onChange={setLoc} /></div>
      <label className="block">
        <span className="label">{t("হাসপাতালের ঠিকানা")} *</span>
        <textarea className="field" rows={2} required maxLength={250} value={f.address} onChange={(e) => set("address", e.target.value)} />
      </label>

      {otpOn === true && (
        <PhoneOtp purpose="hospital_register" label={t("যোগাযোগের মোবাইল নম্বর")} onVerified={(p, token) => setVer({ phone: p, token: token ?? "" })} onReset={() => setVer(null)} />
      )}
      {otpOn === false && (
        <>
          <label className="block max-w-sm">
            <span className="label">{t("যোগাযোগের মোবাইল নম্বর")} *</span>
            <input className="field" required inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <Turnstile onToken={setTsToken} resetSignal={tsReset} />
        </>
      )}
      <p className="text-xs text-gray-500">{t("এই নম্বর দিয়েই পরে OTP দিয়ে লগইন করবেন।")}</p>

      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>{t("আমি নিশ্চিত করছি তথ্যগুলো সঠিক, এবং ডোনারদের ফোন নম্বর শুধু জরুরি রক্তের প্রয়োজনে ব্যবহার করব।")}</span>
      </label>

      {msg && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
      <button className="btn w-full sm:w-auto" disabled={busy || otpOn === null}>
        {busy && <Loader2 size={16} className="animate-spin" />} {t("নিবন্ধনের আবেদন করুন")}
      </button>
    </form>
  );
}

