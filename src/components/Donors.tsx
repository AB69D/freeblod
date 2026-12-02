"use client";

import Link from "next/link";
import { Lock, MapPin, MessageCircle, MessageSquare, Phone, CheckCircle2, Loader2, ChevronLeft, ChevronRight, LockKeyhole, MapPinned, Search } from "lucide-react";
import { formatDate, isEligible, nextEligibleDate, PublicDonor, waLink, BLOOD_GROUPS } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { LockedPhone, useAwaitingApproval } from "@/components/LockedPhone";
import { useEffect, useState, useCallback } from "react";
import { LocationSelect, Loc, PhoneOtp, Turnstile } from "@/components/ui";
import { useRouter } from "next/navigation";

// ───── DonorCard.tsx ───────────────────────────────────────────────
export function DonorCard({ d }: { d: PublicDonor }) {
  const { t, loc } = useT();
  const pending = useAwaitingApproval(d.phoneHidden);
  const ok = isEligible(d.lastDonationDate);
  const next = nextEligibleDate(d.lastDonationDate);
  const badge = "rounded-full px-2.5 py-1 font-medium";
  const btn = "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition";
  return (
    <div className="lift rounded-xl border border-red-100 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-gray-900">{d.name}</h3>
          <p className="mt-0.5 flex items-start gap-1 text-sm text-gray-500">
            <MapPin size={14} className="mt-0.5 shrink-0" />
            {d.address ? `${d.address}, ` : ""}{d.upazila}, {loc(d.district)}, {loc(d.division)}
          </p>
        </div>
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-base font-bold text-white">{d.bloodGroup}</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <span className={`${badge} ${ok ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}>
          {ok ? t("রক্ত দিতে পারবেন") : t("৩ মাস পূর্ণ হয়নি")}
        </span>
        {d.age && <span className={`${badge} bg-gray-100 text-gray-600`}>{t("বয়স")}: {d.age}</span>}
        <span className={`${badge} bg-gray-100 text-gray-600`}>{d.isSmoker ? t("ধূমপায়ী") : t("ধূমপায়ী নন")}</span>
      </div>

      <p className="mt-2 text-xs text-gray-500">
        {d.lastDonationDate ? t("শেষ রক্তদান: {d}", { d: formatDate(d.lastDonationDate) }) : t("আগে কখনো রক্ত দেননি")}
        {next && <> · {t("পরবর্তী রক্তদান: {d}", { d: formatDate(next) })}</>}
      </p>

      {d.phoneHidden ? (
        <div className="mt-3">
          <LockedPhone phone={d.phone} className="btn w-full" />
          <p className={`mt-1.5 text-center text-xs text-gray-500 ${pending ? "hidden" : ""}`}>
            {t("আগে রেজিস্টার করেছেন?")}{" "}
            <Link href="/login" className="font-semibold text-brand underline">{t("লগইন")}</Link>
          </p>
        </div>
      ) : (
        <div className="mt-3">
          <p className="mb-2 text-sm font-medium text-gray-800">{d.phone}</p>
          <div className="flex gap-2">
            <a href={`tel:${d.phone}`} className={`${btn} bg-brand text-white hover:bg-brand-dark`}>
              <Phone size={15} /> {t("কল")}
            </a>
            <a href={waLink(d.phone)} target="_blank" rel="noopener noreferrer" className={`${btn} border border-green-600 text-green-700 hover:bg-green-50`}>
              <MessageCircle size={15} /> WhatsApp
            </a>
            <a href={`sms:${d.phone}`} className={`${btn} border border-gray-300 text-gray-700 hover:bg-gray-50`}>
              <MessageSquare size={15} /> SMS
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

// ───── DonorForm.tsx ───────────────────────────────────────────────
export type DonorFormInitial = {
  id?: number;
  name: string;
  age: number | null;
  phone: string;
  bloodGroup: string;
  division: string;
  district: string;
  upazila: string;
  address?: string | null;
  lastDonationDate: string | null;
  isSmoker: boolean;
  hasChronicDisease?: boolean;
  hasInfectiousDisease?: boolean;
};

type Mode = "register" | "admin-add" | "admin-edit" | "profile";

export function DonorForm({
  mode,
  initial,
  onSuccess,
}: {
  mode: Mode;
  initial?: DonorFormInitial;
  onSuccess?: () => void;
}) {
  const { t } = useT();
  const [f, setF] = useState({
    name: initial?.name ?? "",
    age: initial?.age ? String(initial.age) : "",
    phone: initial?.phone ?? "",
    bloodGroup: initial?.bloodGroup ?? "",
    lastDate: initial?.lastDonationDate ?? "",
    never: initial ? !initial.lastDonationDate : false,
    smoker: initial ? (initial.isSmoker ? "yes" : "no") : "",
    address: initial?.address ?? "",
    chronic: initial?.hasChronicDisease ?? false,
    infectious: initial?.hasInfectiousDisease ?? false,
    consent: false,
  });
  const [loc, setLoc] = useState<Loc>({
    division: initial?.division ?? "",
    district: initial?.district ?? "",
    upazila: initial?.upazila ?? "",
  });
  const [verified, setVerified] = useState<{ phone: string; token: string } | null>(null);
  const [otpOn, setOtpOn] = useState<boolean | null>(mode === "register" ? null : true);
  const [tsToken, setTsToken] = useState("");
  const [tsReset, setTsReset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (mode !== "register") return;
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setOtpOn(d.registerOtp !== false))
      .catch(() => setOtpOn(true));
  }, [mode]);

  const set = (k: keyof typeof f, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  const fail = (text: string) => setMsg({ ok: false, text: t(text) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!f.age) return fail("বয়স দিন (বাধ্যতামূলক)।");
    if (!f.bloodGroup) return fail("রক্তের গ্রুপ নির্বাচন করুন।");
    if (f.address.trim().length < 3) return fail("এলাকার নাম ও বিস্তারিত ঠিকানা লিখুন।");
    if (!f.never && !f.lastDate) return fail("শেষ রক্তদানের তারিখ দিন, অথবা “আগে কখনো রক্ত দেইনি” চিহ্নিত করুন।");
    if (!f.smoker) return fail("ধূমপান করেন কিনা তা নির্বাচন করুন।");
    if (mode === "register") {
      if (otpOn === null) return;
      if (otpOn && !verified) return fail("মোবাইল নম্বর OTP দিয়ে যাচাই করুন।");
      if (!f.consent) return fail("শর্তাবলী ও গোপনীয়তা নীতিতে সম্মতি দিন।");
    }

    const payload: Record<string, unknown> = {
      name: f.name,
      age: f.age,
      phone: mode === "register" && otpOn ? verified?.phone : f.phone,
      bloodGroup: f.bloodGroup,
      ...loc,
      lastDonationDate: f.never ? null : f.lastDate,
      isSmoker: f.smoker === "yes",
      address: f.address,
      hasChronicDisease: f.chronic,
      hasInfectiousDisease: f.infectious,
    };
    let url = "/api/donors";
    let method = "POST";
    if (mode === "register") {
      if (otpOn) payload.otpToken = verified?.token;
      else payload.turnstileToken = tsToken;
      payload.consent = true;
    } else if (mode === "admin-add") url = "/api/admin/donors";
    else if (mode === "admin-edit") {
      url = "/api/admin/donors";
      method = "PATCH";
      payload.id = initial?.id;
      payload.action = "update";
    } else {
      url = "/api/donor/me";
      method = "PUT";
    }

    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setMsg({ ok: false, text: t(String(data.error || "কিছু একটা সমস্যা হয়েছে।")) });
      setMsg({ ok: true, text: t(mode === "register" ? "নিবন্ধন সম্পন্ন হয়েছে। ধন্যবাদ!" : "সফলভাবে সংরক্ষণ করা হয়েছে।") });
      if (mode === "admin-add") {
        setF({ name: "", age: "", phone: "", bloodGroup: "", lastDate: "", never: false, smoker: "", address: "", chronic: false, infectious: false, consent: false });
        setLoc({ division: "", district: "", upazila: "" });
      }
      onSuccess?.();
    } catch {
      fail("নেটওয়ার্ক সমস্যা, আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
      if (mode === "register" && otpOn === false) setTsReset((n) => n + 1);
    }
  }

  const submitLabel =
    mode === "register" ? t("ডোনার হিসেবে নিবন্ধন করুন") : mode === "admin-add" ? t("ডোনার যোগ করুন") : t("সংরক্ষণ করুন");

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">{t("পূর্ণ নাম")} *</span>
          <input className="field" required autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} />
        </label>
        <label className="block">
          <span className="label">{t("বয়স")} *</span>
          <input className="field" required type="number" min={18} max={65} value={f.age} onChange={(e) => set("age", e.target.value)} />
        </label>
      </div>

      {mode === "register" && otpOn === false && (
        <>
          <label className="block max-w-sm">
            <span className="label">{t("মোবাইল নম্বর")} *</span>
            <input className="field" required inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
          </label>
          <Turnstile onToken={setTsToken} resetSignal={tsReset} />
        </>
      )}
      {mode === "register" && otpOn === true && (
        <PhoneOtp
          purpose="register"
          onVerified={(phone, token) => setVerified({ phone, token: token ?? "" })}
          onReset={() => setVerified(null)}
        />
      )}
      {(mode === "admin-add" || mode === "admin-edit") && (
        <label className="block max-w-sm">
          <span className="label">{t("মোবাইল নম্বর")} *</span>
          <input className="field" required inputMode="tel" placeholder="01XXXXXXXXX" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
        </label>
      )}
      {mode === "profile" && (
        <div>
          <span className="label">{t("মোবাইল নম্বর")}</span>
          <p className="field bg-gray-50 text-gray-500">{f.phone}</p>
        </div>
      )}

      <fieldset>
        <legend className="label">{t("রক্তের গ্রুপ")} *</legend>
        <div className="grid grid-cols-4 gap-2" role="radiogroup">
          {BLOOD_GROUPS.map((g) => (
            <button
              type="button"
              key={g}
              role="radio"
              aria-checked={f.bloodGroup === g}
              onClick={() => set("bloodGroup", g)}
              className={`rounded-lg border py-2.5 text-sm font-bold transition ${
                f.bloodGroup === g ? "border-brand bg-brand text-white" : "border-gray-300 bg-white text-gray-700 hover:border-brand hover:text-brand"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <LocationSelect value={loc} onChange={setLoc} />
      </div>

      <label className="block">
        <span className="label">{t("এলাকার নাম ও বিস্তারিত ঠিকানা")} *</span>
        <textarea
          className="field min-h-[80px]"
          required
          maxLength={250}
          placeholder={t("যেমন: মিরপুর ১০, রোড ৫, বাড়ি ১২")}
          value={f.address}
          onChange={(e) => set("address", e.target.value)}
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block">
            <span className="label">{t("শেষ রক্তদানের তারিখ")} *</span>
            <input className="field" type="date" max={today} disabled={f.never} value={f.lastDate} onChange={(e) => set("lastDate", e.target.value)} />
          </label>
          <label className="mt-2 flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" className="h-4 w-4 accent-brand" checked={f.never} onChange={(e) => set("never", e.target.checked)} />
            {t("আগে কখনো রক্ত দেইনি")}
          </label>
        </div>
        <fieldset>
          <legend className="label">{t("ধূমপান করেন?")} *</legend>
          <div className="flex gap-3">
            {(
              [
                ["yes", "হ্যাঁ"],
                ["no", "না"],
              ] as const
            ).map(([v, txt]) => (
              <label
                key={v}
                className={`flex flex-1 cursor-pointer items-center justify-center rounded-lg border py-2.5 text-sm font-medium transition focus-within:ring-2 focus-within:ring-brand/40 ${
                  f.smoker === v ? "border-brand bg-brand-light text-brand" : "border-gray-300 text-gray-700"
                }`}
              >
                <input type="radio" name="smoker" className="sr-only" checked={f.smoker === v} onChange={() => set("smoker", v)} />
                {t(txt)}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <fieldset>
        <legend className="label">{t("স্বাস্থ্য তথ্য (থাকলে টিক দিন)")}</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-700">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-brand" checked={f.chronic} onChange={(e) => set("chronic", e.target.checked)} />
            {t("হৃদ্‌রোগ / কিডনি / লিভারের সমস্যা আছে")}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-brand" checked={f.infectious} onChange={(e) => set("infectious", e.target.checked)} />
            {t("HIV / Hepatitis / অন্যান্য সংক্রমণ রোগ আছে")}
          </label>
        </div>
      </fieldset>

      {mode === "register" && (
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand" checked={f.consent} onChange={(e) => set("consent", e.target.checked)} />
          <span>
            {t("আমি")}{" "}
            <Link href="/terms" className="text-brand underline" target="_blank">
              {t("শর্তাবলী")}
            </Link>{" "}
            {t("ও")}{" "}
            <Link href="/privacy" className="text-brand underline" target="_blank">
              {t("গোপনীয়তা নীতি")}
            </Link>{" "}
            {t("পড়েছি এবং সম্মত আছি।")}
          </span>
        </label>
      )}

      {msg && (
        <p
          role={msg.ok ? "status" : "alert"}
          className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}
        >
          {msg.ok && <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
          {msg.text}
        </p>
      )}

      <button type="submit" className="btn w-full sm:w-auto" disabled={busy}>
        {busy && <Loader2 size={16} className="animate-spin" />}
        {submitLabel}
      </button>
    </form>
  );
}

// ───── JoinForm.tsx ────────────────────────────────────────────────
/**
 * Login + register ek form-e: nam, phone (OTP), blood group, location.
 * Notun number hole donor hishebe add hoy; purono hole login hoy.
 */
export function JoinForm({ redirectTo = "/dashboard?tab=search" }: { redirectTo?: string }) {
  const { t } = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [loc, setLoc] = useState<Loc>({ division: "", district: "", upazila: "" });
  const [consent, setConsent] = useState(false);
  const [verified, setVerified] = useState<{ phone: string; token: string } | null>(null);
  const [otpOn, setOtpOn] = useState<boolean | null>(null);
  const [tsToken, setTsToken] = useState("");
  const [tsReset, setTsReset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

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
    if (name.trim().length < 2) return setMsg(t("সঠিক নাম দিন।"));
    if (otpOn && !verified) return setMsg(t("মোবাইল নম্বর OTP দিয়ে যাচাই করুন।"));
    if (!bloodGroup) return setMsg(t("রক্তের গ্রুপ নির্বাচন করুন।"));
    if (!loc.division || !loc.district || !loc.upazila) return setMsg(t("বিভাগ, জেলা ও উপজেলা সঠিকভাবে নির্বাচন করুন।"));
    if (!consent) return setMsg(t("শর্তাবলী ও গোপনীয়তা নীতিতে সম্মতি দিন।"));

    setBusy(true);
    try {
      const res = await fetch("/api/donor/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone: otpOn ? verified?.phone : phone,
          bloodGroup,
          ...loc,
          consent: true,
          ...(otpOn ? { otpToken: verified?.token } : { turnstileToken: tsToken }),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setMsg(t(String(data.error || "কিছু একটা সমস্যা হয়েছে।")));
      router.push(redirectTo);
      router.refresh();
    } catch {
      setMsg(t("নেটওয়ার্ক সমস্যা, আবার চেষ্টা করুন।"));
    } finally {
      setBusy(false);
      if (otpOn === false) setTsReset((n) => n + 1);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="block">
        <span className="label">{t("পূর্ণ নাম")} *</span>
        <input className="field" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </label>

      {otpOn === false && (
        <>
          <label className="block">
            <span className="label">{t("মোবাইল নম্বর")} *</span>
            <input className="field" required inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <Turnstile onToken={setTsToken} resetSignal={tsReset} />
        </>
      )}
      {otpOn === true && (
        <PhoneOtp purpose="join" onVerified={(p, token) => setVerified({ phone: p, token: token ?? "" })} onReset={() => setVerified(null)} />
      )}

      <fieldset>
        <legend className="label">{t("রক্তের গ্রুপ")} *</legend>
        <div className="grid grid-cols-4 gap-2" role="radiogroup">
          {BLOOD_GROUPS.map((g) => (
            <button
              type="button"
              key={g}
              role="radio"
              aria-checked={bloodGroup === g}
              onClick={() => setBloodGroup(g)}
              className={`rounded-lg border py-2.5 text-sm font-bold transition ${
                bloodGroup === g ? "border-brand bg-brand text-white" : "border-gray-300 bg-white text-gray-700 hover:border-brand hover:text-brand"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <LocationSelect value={loc} onChange={setLoc} />
      </div>

      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          {t("আমি")}{" "}
          <Link href="/terms" className="text-brand underline" target="_blank">{t("শর্তাবলী")}</Link> {t("ও")}{" "}
          <Link href="/privacy" className="text-brand underline" target="_blank">{t("গোপনীয়তা নীতি")}</Link>{" "}
          {t("পড়েছি এবং সম্মত আছি।")}
        </span>
      </label>

      {msg && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {msg}
        </p>
      )}

      <button type="submit" className="btn w-full" disabled={busy || otpOn === null}>
        {busy && <Loader2 size={16} className="animate-spin" />}
        {t("লগইন / ডোনার হিসেবে যুক্ত হোন")}
      </button>
    </form>
  );
}

// ───── QuickJoin.tsx ───────────────────────────────────────────────
/**
 * Dropto "donor hoye jan" form: nam + phone + rokter group + location diye shathe shathe donor account toiri
 * ebong login hoye jay. Tarpor phone number / call / WhatsApp / SMS dekha jay.
 */
export function QuickJoin() {
  const { t } = useT();
  const [name, setName] = useState("");
  const [bg, setBg] = useState("");
  const [loc, setLoc] = useState<Loc>({ division: "", district: "", upazila: "" });
  const [consent, setConsent] = useState(false);
  const [otpOn, setOtpOn] = useState<boolean | null>(null);
  const [verified, setVerified] = useState<{ phone: string; token: string } | null>(null);
  const [phone, setPhone] = useState("");
  const [tsToken, setTsToken] = useState("");
  const [tsReset, setTsReset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setOtpOn(d.registerOtp !== false))
      .catch(() => setOtpOn(true));
  }, []);

  const fail = (text: string) => setMsg({ ok: false, text: t(text) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (otpOn === null) return;
    if (!bg) return fail("রক্তের গ্রুপ নির্বাচন করুন।");
    if (otpOn && !verified) return fail("মোবাইল নম্বর OTP দিয়ে যাচাই করুন।");
    if (!consent) return fail("শর্তাবলী ও গোপনীয়তা নীতিতে সম্মতি দিন।");
    const payload: Record<string, unknown> = {
      quick: true,
      name,
      bloodGroup: bg,
      ...loc,
      phone: otpOn ? verified?.phone : phone,
      consent: true,
      ...(otpOn ? { otpToken: verified?.token } : { turnstileToken: tsToken }),
    };
    setBusy(true);
    try {
      const res = await fetch("/api/donors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return fail(String(data.error || "কিছু একটা সমস্যা হয়েছে।"));
      setMsg({ ok: true, text: t(data.status === "approved" ? "আপনি এখন ডোনার! ফোন নম্বর দেখা যাবে।" : "আপনি যুক্ত হয়েছেন! অ্যাডমিন অনুমোদনের পর ফোন নম্বর দেখা যাবে।") });
      // full reload: header/session state notun kore load hobe
      setTimeout(() => (window.location.href = "/dashboard?tab=search"), 1000);
    } catch {
      fail("নেটওয়ার্ক সমস্যা, আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
      if (otpOn === false) setTsReset((n) => n + 1);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="label">{t("পূর্ণ নাম")} *</span>
        <input className="field" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </label>

      {otpOn === true && <PhoneOtp purpose="register" onVerified={(p, tk) => setVerified({ phone: p, token: tk ?? "" })} onReset={() => setVerified(null)} />}
      {otpOn === false && (
        <>
          <label className="block">
            <span className="label">{t("মোবাইল নম্বর")} *</span>
            <input className="field" required inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <Turnstile onToken={setTsToken} resetSignal={tsReset} />
        </>
      )}

      <fieldset>
        <legend className="label">{t("রক্তের গ্রুপ")} *</legend>
        <div className="grid grid-cols-4 gap-2" role="radiogroup">
          {BLOOD_GROUPS.map((g) => (
            <button type="button" key={g} role="radio" aria-checked={bg === g} onClick={() => setBg(g)}
              className={`rounded-lg border py-2.5 text-sm font-bold transition ${bg === g ? "border-brand bg-brand text-white" : "border-gray-300 bg-white text-gray-700 hover:border-brand hover:text-brand"}`}>
              {g}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3"><LocationSelect value={loc} onChange={setLoc} /></div>

      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          {t("আমি")}{" "}
          <Link href="/terms" className="text-brand underline" target="_blank">{t("শর্তাবলী")}</Link>{" "}
          {t("ও")}{" "}
          <Link href="/privacy" className="text-brand underline" target="_blank">{t("গোপনীয়তা নীতি")}</Link>{" "}
          {t("পড়েছি এবং সম্মত আছি।")}
        </span>
      </label>

      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
          {msg.ok && <CheckCircle2 size={18} className="mt-0.5 shrink-0" />} {msg.text}
        </p>
      )}
      <button className="btn w-full" disabled={busy || otpOn === null}>
        {busy && <Loader2 size={16} className="animate-spin" />} {t("ডোনার হিসেবে যুক্ত হোন")}
      </button>
      <p className="text-xs text-gray-500">{t("বয়স, ঠিকানা ও শেষ রক্তদানের তারিখ পরে ‘আমার অ্যাকাউন্ট’ থেকে যোগ করতে পারবেন।")}</p>
    </form>
  );
}

// ───── SearchPanel.tsx ─────────────────────────────────────────────
type Result = { donors: PublicDonor[]; total: number; page: number; pageSize: number; canSeePhone: boolean };
type Me = { bloodGroup: string; division: string; district: string; upazila: string } | null;

export function SearchPanel({ initialBg = "", initialLoc }: { initialBg?: string; initialLoc?: Loc }) {
  const { t } = useT();
  const [bg, setBg] = useState(initialBg);
  const [loc, setLoc] = useState<Loc>(initialLoc ?? { division: "", district: "", upazila: "" });
  const [eligible, setEligible] = useState(false);
  const [sort, setSort] = useState("newest");
  const [res, setRes] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [me, setMe] = useState<Me>(null);
  const awaiting = useAwaitingApproval();

  const run = useCallback(
    async (page = 1, over?: { bg?: string; loc?: Loc }) => {
      setLoading(true);
      setError("");
      const b = over?.bg ?? bg;
      const l = over?.loc ?? loc;
      const qs = new URLSearchParams({ page: String(page), sort });
      if (b) qs.set("bloodGroup", b);
      if (l.division) qs.set("division", l.division);
      if (l.district) qs.set("district", l.district);
      if (l.upazila) qs.set("upazila", l.upazila);
      if (eligible) qs.set("eligible", "1");
      try {
        const r = await fetch(`/api/donors?${qs}`);
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "সমস্যা হয়েছে");
        setRes(data as Result);
      } catch (e) {
        setError(t(e instanceof Error ? e.message : "সমস্যা হয়েছে"));
      } finally {
        setLoading(false);
      }
    },
    [bg, loc, eligible, sort, t]
  );

  useEffect(() => {
    fetch("/api/donor/me")
      .then((r) => r.json())
      .then((d) => d.loggedIn && setMe(d.donor))
      .catch(() => {});
    if (initialBg || initialLoc?.district) run(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalPages = res ? Math.max(1, Math.ceil(res.total / res.pageSize)) : 1;

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(1);
        }}
        className="space-y-4 rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-6"
      >
        <fieldset>
          <legend className="label">{t("রক্তের গ্রুপ")}</legend>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {BLOOD_GROUPS.map((g) => (
              <button
                type="button"
                key={g}
                aria-pressed={bg === g}
                onClick={() => setBg(bg === g ? "" : g)}
                className={`rounded-lg border py-2.5 text-sm font-bold transition ${
                  bg === g ? "border-brand bg-brand text-white" : "border-gray-300 bg-white text-gray-700 hover:border-brand hover:text-brand"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <LocationSelect value={loc} onChange={setLoc} allLabel={t("সব")} />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" className="h-4 w-4 accent-brand" checked={eligible} onChange={(e) => setEligible(e.target.checked)} />
            {t("শুধু এখন রক্ত দিতে পারবেন এমন ডোনার")}
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 sm:ml-auto">
            {t("সাজান")}
            <select className="field w-auto py-1.5" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="newest">{t("নতুন আগে")}</option>
              <option value="eligible">{t("যারা বেশি দিন আগে দিয়েছেন")}</option>
              <option value="name">{t("নাম (A-Z)")}</option>
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="submit" className="btn" disabled={loading}>
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            {t("ডোনার খুঁজুন")}
          </button>
          {me && (
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                const l = { division: me.division, district: me.district, upazila: me.upazila };
                setLoc(l);
                run(1, { loc: l });
              }}
            >
              <MapPinned size={16} /> {t("আমার এলাকা")}
            </button>
          )}
        </div>
      </form>

      <div className="mt-6" aria-live="polite">
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        {loading && !res && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-xl bg-red-50" />
            ))}
          </div>
        )}

        {res && !error && (
          <>
            {!res.canSeePhone && awaiting && (
              <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{t("আপনার প্রোফাইল অনুমোদনের অপেক্ষায়। অ্যাডমিন অনুমোদন দিলে ফোন নম্বর দেখতে পারবেন।")}</p>
            )}
            {!res.canSeePhone && !awaiting && (
              <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <LockKeyhole size={18} className="mt-0.5 shrink-0" />
                <p>
                  {t("ডোনারের ফোন নম্বর দেখতে হলে ডোনার হিসেবে রেজিস্টার করে লগইন করতে হবে।")}{" "}
                  <Link href="/login?tab=join" className="font-semibold underline">
                    {t("ডোনার হোন")}
                  </Link>{" "}
                  /{" "}
                  <Link href="/login" className="font-semibold underline">
                    {t("লগইন")}
                  </Link>
                </p>
              </div>
            )}
            <p className="mb-3 text-sm text-gray-600">{t("{n} জন ডোনার পাওয়া গেছে", { n: res.total })}</p>
            {res.donors.length === 0 ? (
              <div className="rounded-xl border border-dashed border-red-200 p-8 text-center text-gray-500">
                {t("এই ফিল্টারে কোনো ডোনার পাওয়া যায়নি। জেলা বা উপজেলা “সব” করে আবার খুঁজুন।")}
              </div>
            ) : (
              <div className={`stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${loading ? "opacity-60" : ""}`}>
                {res.donors.map((d) => (
                  <DonorCard key={d.id} d={d} />
                ))}
              </div>
            )}
            {totalPages > 1 && (
              <div className="mt-6 flex items-center justify-center gap-3 text-sm">
                <button className="btn-outline px-3 py-2" disabled={res.page <= 1 || loading} onClick={() => run(res.page - 1)} aria-label={t("আগের পাতা")}>
                  <ChevronLeft size={16} />
                </button>
                <span>
                  {res.page} / {totalPages}
                </span>
                <button className="btn-outline px-3 py-2" disabled={res.page >= totalPages || loading} onClick={() => run(res.page + 1)} aria-label={t("পরের পাতা")}>
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
