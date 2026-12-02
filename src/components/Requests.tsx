"use client";

import Link from "next/link";
import { useState, useCallback, useEffect, useRef } from "react";
import { BadgeCheck, CalendarDays, HandHeart, ImageDown, Hospital, Lock, MapPin, MessageCircle, Phone, CheckCircle2, Circle, Copy, Loader2, Plus, RefreshCw, XCircle, AlertTriangle } from "lucide-react";
import { stepIndex, BloodRequest, formatDate, waLink, PROGRESS_LABEL, PROGRESS_STEPS, Progress } from "@/lib/utils";
import { ShareButton } from "@/components/ui";
import { PosterModal } from "@/components/PosterModal";
import { drawRequestPoster } from "@/lib/poster";
import { useT } from "@/lib/i18n";
import { LockedPhone } from "@/components/LockedPhone";

// ───── RequestCard.tsx ─────────────────────────────────────────────
export function RequestCard({ r }: { r: BloodRequest }) {
  const { t, loc } = useT();
  const shareText = t("🩸 {bg} রক্ত লাগবে ({u} ব্যাগ) — {h}, {up}, {d}। তারিখ: {date}।", {
    bg: r.bloodGroup, u: r.units, h: r.hospital, up: r.upazila, d: loc(r.district), date: formatDate(r.neededDate),
  });
  const [responded, setResponded] = useState(Boolean(r.alreadyResponded));
  const [extra, setExtra] = useState(0);
  const [err, setErr] = useState("");
  const [poster, setPoster] = useState(false);
  const verified = r.progress ? stepIndex(r.progress) >= stepIndex("verified") : false;
  async function respond() {
    setErr("");
    try {
      const res = await fetch("/api/requests/respond", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setErr(t(String(d.error || "কিছু একটা সমস্যা হয়েছে।")));
      setResponded(true);
      setExtra(1);
    } catch {
      setErr(t("নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন।"));
    }
  }
  const respondedCount = (r.respondedCount ?? 0) + extra;
  return (
    <div className="rounded-xl border border-red-100 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-gray-900">{r.patientName}</h3>
          <p className="mt-1 flex items-center gap-1 text-sm text-gray-600">
            <Hospital size={14} className="shrink-0" /> {r.hospital}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-gray-500">
            <MapPin size={14} className="shrink-0" /> {r.upazila}, {loc(r.district)}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-gray-500">
            <CalendarDays size={14} className="shrink-0" /> {formatDate(r.neededDate)} · {t("{n} ব্যাগ", { n: r.units })}
          </p>
        </div>
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-base font-bold text-white">{r.bloodGroup}</span>
      </div>
      {(verified || respondedCount > 0) && (
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          {verified && <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 font-medium text-green-700"><BadgeCheck size={13} /> {t("যাচাইকৃত")}</span>}
          {respondedCount > 0 && <span className="rounded-full bg-red-50 px-2 py-0.5 font-medium text-brand">{t("{n} জন ডোনার সাড়া দিয়েছেন", { n: respondedCount })}</span>}
        </div>
      )}
      {r.note && <p className="mt-2 rounded-lg bg-gray-50 p-2 text-sm text-gray-600">{r.note}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {r.phoneHidden ? (
          <LockedPhone phone={r.contactPhone} className="btn-outline flex-1 px-3 py-2 text-xs" />
        ) : (
          <>
            <a href={`tel:${r.contactPhone}`} className="btn flex-1 px-3 py-2 text-xs">
              <Phone size={14} /> {r.contactPhone}
            </a>
            <a href={waLink(r.contactPhone)} target="_blank" rel="noopener noreferrer" className="btn-outline border-green-600 px-3 py-2 text-xs text-green-700 hover:bg-green-50" aria-label="WhatsApp">
              <MessageCircle size={14} />
            </a>
          </>
        )}
        <ShareButton text={shareText} />
        <button type="button" onClick={() => setPoster(true)} className="btn-outline px-3 py-2 text-xs">
          <ImageDown size={14} /> {t("পোস্টার")}
        </button>
      </div>
      {poster && (
        <PosterModal
          fileName={`blood-request-${r.id}.png`}
          onClose={() => setPoster(false)}
          make={() => drawRequestPoster({
            title: t("জরুরি রক্ত প্রয়োজন"), bloodGroup: r.bloodGroup, units: t("{n} ব্যাগ", { n: r.units }), hospital: r.hospital,
            area: `${r.upazila}, ${loc(r.district)}`, date: `${t("তারিখ")}: ${formatDate(r.neededDate)}`,
            call: t("যোগাযোগ করতে ভিজিট করুন"), site: `${window.location.host}/requests`,
          })}
        />
      )}
      {r.canRespond && (
        <button onClick={respond} disabled={responded} className="btn mt-2 w-full justify-center py-2 text-sm disabled:opacity-70">
          <HandHeart size={16} /> {responded ? t("আপনি সাড়া দিয়েছেন ✓") : t("আমি রক্ত দিতে পারব")}
        </button>
      )}
      {err && <p role="alert" className="mt-2 text-xs text-red-700">{err}</p>}
    </div>
  );
}

// ───── RequestTracker.tsx ──────────────────────────────────────────
type Ev = { status: string; note: string | null; at: string };
type Tracked = {
  id: number;
  code: string;
  patientName: string;
  bloodGroup: string;
  units: number;
  district: string;
  upazila: string;
  hospital: string;
  neededDate: string;
  status: string;
  progress: Progress;
  progressUpdatedAt: string;
  createdAt: string;
  notifiedCount: number;
  respondedCount: number;
  events: Ev[];
};
type Saved = { code: string; phone: string };

const KEY = "fbb_my_requests";
export function saveMyRequest(item: Saved) {
  try {
    const list: Saved[] = JSON.parse(localStorage.getItem(KEY) || "[]");
    const next = [item, ...list.filter((x) => x.code !== item.code)].slice(0, 10);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
}
function readSaved(): Saved[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

const POLL_MS = 20000;

/** Requester Dashboard — প্রতিটি অনুরোধের Live Status + টাইমলাইন (২০ সেকেন্ড পরপর নিজে আপডেট হয়) */
export function RequestTracker() {
  const { t, loc } = useT();
  const [rows, setRows] = useState<Tracked[] | null>(null);
  const [err, setErr] = useState("");
  const [updated, setUpdated] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [addMsg, setAddMsg] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(
    async (extra?: Saved) => {
      setBusy(true);
      try {
        const items = extra ? [extra, ...readSaved().filter((x) => x.code !== extra.code)] : readSaved();
        const res = await fetch("/api/requests/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
          cache: "no-store",
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErr(t(String(d.error || "কিছু একটা সমস্যা হয়েছে।")));
          setRows((r) => r ?? []);
          return { ok: false, missing: [] as string[] };
        }
        setErr("");
        setRows(d.requests ?? []);
        setUpdated(new Date());
        return { ok: true, missing: (d.missing ?? []) as string[] };
      } catch {
        setErr(t("নেটওয়ার্ক সমস্যা — আবার চেষ্টা করা হচ্ছে…"));
        setRows((r) => r ?? []);
        return { ok: false, missing: [] as string[] };
      } finally {
        setBusy(false);
      }
    },
    [t]
  );

  useEffect(() => {
    load();
    timer.current = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setAddMsg("");
    const item = { code: code.trim().toUpperCase(), phone: phone.trim() };
    const r = await load(item);
    if (r.ok && !r.missing.includes(item.code)) {
      saveMyRequest(item);
      setCode("");
      setPhone("");
    } else if (r.ok) setAddMsg(t("কোড বা ফোন নম্বর মেলেনি।"));
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-gray-600">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
          </span>
          {t("লাইভ স্ট্যাটাস")}
          {updated && <span className="text-xs text-gray-400">· {updated.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>}
        </p>
        <button onClick={() => load()} className="btn-outline px-3 py-1.5 text-xs" disabled={busy}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} {t("রিফ্রেশ")}
        </button>
      </div>

      {err && <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{err}</p>}

      <form onSubmit={add} className="grid gap-3 rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:grid-cols-[1fr_1fr_auto]">
        <label className="block">
          <span className="label">{t("ট্র্যাকিং কোড")}</span>
          <input className="field uppercase" placeholder="FBB-XXXXXX" required value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">{t("যোগাযোগের মোবাইল নম্বর")}</span>
          <input className="field" inputMode="tel" placeholder="01XXXXXXXXX" required value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <button className="btn self-end" disabled={busy}><Plus size={16} /> {t("অনুরোধ যোগ করুন")}</button>
        {addMsg && <p className="text-sm text-red-700 sm:col-span-3">{addMsg}</p>}
      </form>

      {rows === null ? (
        <div className="h-40 animate-pulse rounded-xl bg-red-50" />
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-red-200 p-8 text-center text-sm text-gray-500">
          {t("এই ডিভাইসে কোনো অনুরোধ নেই। অনুরোধ করার পর পাওয়া ট্র্যাকিং কোড ও ফোন নম্বর দিয়ে এখানে যোগ করুন।")}
        </div>
      ) : (
        rows.map((r) => <Card key={r.id} r={r} t={t} loc={loc} />)
      )}
    </div>
  );
}

import { RequesterSmart } from "@/components/SmartInbox";

function Card({ r, t, loc }: { r: Tracked; t: (s: string, v?: Record<string, string | number>) => string; loc: (s: string) => string }) {
  const rejected = r.progress === "rejected";
  const cur = stepIndex(r.progress);
  const evFor = (s: string) => [...r.events].reverse().find((e) => e.status === s);
  const fmt = (d?: string) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
  const [copied, setCopied] = useState(false);

  return (
    <div className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-gray-900">{r.patientName}</h3>
          <p className="mt-1 flex items-center gap-1 text-sm text-gray-600"><Hospital size={14} className="shrink-0" /> {r.hospital}</p>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-gray-500"><MapPin size={14} className="shrink-0" /> {r.upazila}, {loc(r.district)} · {formatDate(r.neededDate)} · {t("{n} ব্যাগ", { n: r.units })}</p>
        </div>
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-base font-bold text-white">{r.bloodGroup}</span>
      </div>

      <button
        type="button"
        onClick={() => { navigator.clipboard?.writeText(r.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}
        className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold tracking-wider text-brand"
      >
        <Copy size={13} /> {r.code} {copied && <span className="font-normal text-green-700">✓</span>}
      </button>

      {rejected ? (
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <XCircle size={18} className="mt-0.5 shrink-0" />
          <span>{t(PROGRESS_LABEL.rejected)}{evFor("rejected")?.note ? ` — ${evFor("rejected")!.note}` : ""}</span>
        </p>
      ) : (
        <ol className="mt-4 space-y-0">
          {PROGRESS_STEPS.map((s, i) => {
            const done = i < cur || (i === cur && s === "donation_completed");
            const active = i === cur && !done;
            const ev = evFor(s);
            const extra =
              s === "donors_notified" && r.notifiedCount > 0 && i <= cur ? t("{n} জন মিলে যাওয়া ডোনার", { n: r.notifiedCount })
              : s === "donor_responded" && r.respondedCount > 0 ? t("{n} জন ডোনার সাড়া দিয়েছেন", { n: r.respondedCount })
              : ev?.note && i <= cur ? ev.note : "";
            return (
              <li key={s} className="flex gap-3">
                <div className="flex flex-col items-center">
                  {done ? <CheckCircle2 size={22} className="shrink-0 text-green-600" />
                    : active ? <span className="relative grid h-[22px] w-[22px] shrink-0 place-items-center"><span className="absolute h-full w-full animate-ping rounded-full bg-brand/40" /><span className="h-3.5 w-3.5 rounded-full bg-brand" /></span>
                    : <Circle size={22} className="shrink-0 text-gray-300" />}
                  {i < PROGRESS_STEPS.length - 1 && <span className={`my-0.5 w-0.5 flex-1 min-h-[18px] ${i < cur ? "bg-green-500" : "bg-gray-200"}`} />}
                </div>
                <div className="pb-3">
                  <p className={`text-sm font-medium ${done || active ? "text-gray-900" : "text-gray-400"}`}>{t(PROGRESS_LABEL[s])}</p>
                  {(done || active) && (ev || active) && <p className="text-xs text-gray-500">{fmt(ev?.at ?? r.progressUpdatedAt)}{extra ? ` · ${extra}` : ""}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {!rejected && <RequesterSmart code={r.code} />}
    </div>
  );
}

// ───── AreaShortage.tsx ────────────────────────────────────────────
type A = { district: string; bloodGroup: string; level: "critical" | "warning"; need: number; donors: number };

/** ইউজার ড্যাশবোর্ড: কোন জেলায় কোন গ্রুপের ডোনার সংকট (শুধু সংখ্যা, কোনো ব্যক্তিগত তথ্য নয়) */
export function AreaShortage({ district }: { district?: string }) {
  const { t, loc } = useT();
  const [alerts, setAlerts] = useState<A[] | null>(null);
  useEffect(() => {
    const qs = district ? `&district=${encodeURIComponent(district)}` : "";
    fetch(`/api/settings?r=shortage${qs}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setAlerts(d.alerts ?? []))
      .catch(() => setAlerts([]));
  }, [district]);
  if (!alerts || alerts.length === 0) return null;
  return (
    <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-900"><AlertTriangle size={16} /> {t("রক্তের ঘাটতি সতর্কতা")}</p>
      <div className="flex flex-wrap gap-2">
        {alerts.map((a, i) => (
          <span key={i} className={`rounded-full px-3 py-1 text-xs font-medium ${a.level === "critical" ? "bg-brand text-white" : "bg-white text-amber-800 ring-1 ring-amber-300"}`}>
            {loc(a.district)} · <b>{a.bloodGroup}</b> · {t("{n} জন ডোনার", { n: a.donors })}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-amber-800/80">{t("আপনি এই গ্রুপের যোগ্য ডোনার হলে নিবন্ধন করে সাহায্য করুন।")}</p>
    </div>
  );
}

