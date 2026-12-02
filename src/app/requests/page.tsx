"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Megaphone, Radio, Search } from "lucide-react";
import { LocationSelect, Loc, PhoneOtp, Turnstile } from "@/components/ui";
import { RequestCard, RequestTracker, saveMyRequest, AreaShortage } from "@/components/Requests";
import { BLOOD_GROUPS, BloodRequest } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { useAwaitingApproval } from "@/components/LockedPhone";

const EMPTY_LOC: Loc = { division: "", district: "", upazila: "" };

export default function RequestsPage() {
  const { t } = useT();
  const [tab, setTab] = useState<"list" | "new" | "mine">("list");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "mine") setTab("mine");
  }, []);
  const tabCls = (a: boolean) =>
    `flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition ${
      a ? "bg-brand text-white shadow" : "text-gray-600 hover:bg-brand-light hover:text-brand"
    }`;
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold text-gray-900">{t("রক্তের অনুরোধ")}</h1>
      <p className="mb-5 text-sm text-gray-500">{t("জরুরি রক্ত লাগলে অনুরোধ করুন, ডোনাররা দেখে যোগাযোগ করবেন।")}</p>
      <div className="mb-6 flex gap-2 rounded-xl bg-red-50 p-1.5">
        <button className={tabCls(tab === "list")} onClick={() => setTab("list")}><Search size={16} /> {t("অনুরোধ তালিকা")}</button>
        <button className={tabCls(tab === "new")} onClick={() => setTab("new")}><Megaphone size={16} /> {t("রক্তের অনুরোধ করুন")}</button>
        <button className={tabCls(tab === "mine")} onClick={() => setTab("mine")}><Radio size={16} /> {t("আমার অনুরোধ")}</button>
      </div>
      {tab === "list" ? <List /> : tab === "new" ? <NewRequest onDone={() => setTab("mine")} /> : <RequestTracker />}
    </div>
  );
}

function List() {
  const { t } = useT();
  const [bg, setBg] = useState("");
  const [loc, setLoc] = useState<Loc>(EMPTY_LOC);
  const [rows, setRows] = useState<BloodRequest[] | null>(null);
  const [canSee, setCanSee] = useState(false);
  const awaiting = useAwaitingApproval();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (bg) qs.set("bloodGroup", bg);
    if (loc.district) qs.set("district", loc.district);
    if (loc.upazila) qs.set("upazila", loc.upazila);
    try {
      const d = await (await fetch(`/api/requests?${qs}`, { cache: "no-store" })).json();
      setRows(d.requests ?? []);
      setCanSee(Boolean(d.canSeePhone));
    } catch {
      setRows((r) => r ?? []);
    } finally {
      setLoading(false);
    }
  }, [bg, loc.district, loc.upazila]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <AreaShortage district={loc.district || undefined} />
      <div className="mb-5 grid gap-4 rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:grid-cols-4">
        <label className="block">
          <span className="label">{t("রক্তের গ্রুপ")}</span>
          <select className="field" value={bg} onChange={(e) => setBg(e.target.value)}>
            <option value="">{t("সব")}</option>
            {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
          </select>
        </label>
        <LocationSelect value={loc} onChange={setLoc} allLabel={t("সব")} />
      </div>
      {!canSee && rows && rows.length > 0 && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {t(awaiting ? "আপনার প্রোফাইল অনুমোদনের অপেক্ষায়। অ্যাডমিন অনুমোদন দিলে ফোন নম্বর দেখতে পারবেন।" : "যোগাযোগের নম্বর দেখতে ডোনার হিসেবে রেজিস্টার করুন বা লগইন করুন।")}
        </p>
      )}
      <div aria-live="polite">
        {loading && !rows ? (
          <div className="grid gap-4 sm:grid-cols-2">{[0, 1].map((i) => <div key={i} className="h-40 animate-pulse rounded-xl bg-red-50" />)}</div>
        ) : rows && rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-red-200 p-8 text-center text-gray-500">{t("কোনো চলমান অনুরোধ নেই।")}</div>
        ) : (
          <div className={`stagger grid gap-4 sm:grid-cols-2 ${loading ? "opacity-60" : ""}`}>
            {rows?.map((r) => <RequestCard key={r.id} r={r} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function NewRequest({ onDone }: { onDone: () => void }) {
  const { t } = useT();
  const [f, setF] = useState({ patientName: "", bloodGroup: "", units: "1", hospital: "", neededDate: "", note: "" });
  const [loc, setLoc] = useState<Loc>(EMPTY_LOC);
  const [ver, setVer] = useState<{ phone: string; token: string } | null>(null);
  const [otpOn, setOtpOn] = useState<boolean | null>(null);
  const [phone, setPhone] = useState("");
  const [tsToken, setTsToken] = useState("");
  const [tsReset, setTsReset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setOtpOn(d.requestOtp !== false))
      .catch(() => setOtpOn(true));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!f.bloodGroup) return setMsg({ ok: false, text: t("রক্তের গ্রুপ নির্বাচন করুন।") });
    if (otpOn === null) return;
    if (otpOn && !ver) return setMsg({ ok: false, text: t("মোবাইল নম্বর OTP দিয়ে যাচাই করুন।") });
    if (!otpOn && phone.trim().length < 11) return setMsg({ ok: false, text: t("সঠিক মোবাইল নম্বর দিন।") });
    setBusy(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, units: Number(f.units), ...loc, contactPhone: otpOn ? ver?.phone : phone, ...(otpOn ? { otpToken: ver?.token } : { turnstileToken: tsToken }) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setMsg({ ok: false, text: t(String(data.error || "কিছু একটা সমস্যা হয়েছে।")) });
      if (data.trackingCode) saveMyRequest({ code: data.trackingCode, phone: data.contactPhone });
      setMsg({ ok: true, text: `${t("অনুরোধ প্রকাশ করা হয়েছে।")}${data.trackingCode ? ` ${t("ট্র্যাকিং কোড")}: ${data.trackingCode}` : ""}` });
      setTimeout(onDone, 2500);
    } finally {
      setBusy(false);
      if (!otpOn) setTsReset((n) => n + 1);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">{t("রোগীর নাম")} *</span>
          <input className="field" required value={f.patientName} onChange={(e) => set("patientName", e.target.value)} />
        </label>
        <label className="block">
          <span className="label">{t("কত ব্যাগ রক্ত লাগবে")} *</span>
          <input className="field" type="number" min={1} max={10} required value={f.units} onChange={(e) => set("units", e.target.value)} />
        </label>
      </div>

      <fieldset>
        <legend className="label">{t("রক্তের গ্রুপ")} *</legend>
        <div className="grid grid-cols-4 gap-2" role="radiogroup">
          {BLOOD_GROUPS.map((g) => (
            <button type="button" key={g} role="radio" aria-checked={f.bloodGroup === g} onClick={() => set("bloodGroup", g)}
              className={`rounded-lg border py-2.5 text-sm font-bold transition ${f.bloodGroup === g ? "border-brand bg-brand text-white" : "border-gray-300 bg-white text-gray-700 hover:border-brand hover:text-brand"}`}>
              {g}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3"><LocationSelect value={loc} onChange={setLoc} /></div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">{t("হাসপাতালের নাম")} *</span>
          <input className="field" required value={f.hospital} onChange={(e) => set("hospital", e.target.value)} />
        </label>
        <label className="block">
          <span className="label">{t("কবে রক্ত লাগবে")} *</span>
          <input className="field" type="date" required min={today} value={f.neededDate} onChange={(e) => set("neededDate", e.target.value)} />
        </label>
      </div>
      <label className="block">
        <span className="label">{t("অতিরিক্ত তথ্য (ঐচ্ছিক)")}</span>
        <textarea className="field" rows={2} maxLength={300} value={f.note} onChange={(e) => set("note", e.target.value)} />
      </label>

      {otpOn === true && (
        <PhoneOtp purpose="request" label={t("যোগাযোগের মোবাইল নম্বর")} onVerified={(phone, token) => setVer({ phone, token: token ?? "" })} onReset={() => setVer(null)} />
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

      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
          {msg.ok && <CheckCircle2 size={18} className="mt-0.5 shrink-0" />} {msg.text}
        </p>
      )}
      <button className="btn w-full sm:w-auto" disabled={busy || otpOn === null}>
        {busy && <Loader2 size={16} className="animate-spin" />} {t("অনুরোধ প্রকাশ করুন")}
      </button>
    </form>
  );
}
