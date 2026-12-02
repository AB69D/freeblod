"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, CheckCircle2, Clock, Loader2, MapPin, Send, ShieldCheck, Truck } from "lucide-react";

// ───── shared helpers ──────────────────────────────────────────────
async function call(url: string, method: "GET" | "POST", body?: unknown) {
  try {
    const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: { error: "নেটওয়ার্ক সমস্যা" } };
  }
}
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
export const routeLink = (from: string, to: string) => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from + ", Bangladesh")}&destination=${encodeURIComponent(to + ", Bangladesh")}&travelmode=driving`;
const card = "rounded-2xl border border-red-100 bg-white p-4 shadow-sm";
const STATUS: Record<string, [string, string]> = {
  notified: ["আপনার সাড়া দরকার", "bg-amber-50 text-amber-800"],
  committed: ["কমিটেড — নিশ্চিত করুন", "bg-blue-50 text-blue-700"],
  confirmed: ["নিশ্চিত", "bg-green-50 text-green-700"],
  completed: ["রক্তদান সম্পন্ন", "bg-green-100 text-green-800"],
  declined: ["বাতিল করেছেন", "bg-gray-100 text-gray-500"],
  expired: ["মেয়াদ শেষ", "bg-gray-100 text-gray-500"],
};
const TASK: Record<string, string> = { open: "খালি", claimed: "স্বেচ্ছাসেবক ঠিক হয়েছে", picked_up: "পিকআপ হয়েছে", delivered: "পৌঁছেছে", cancelled: "বাতিল" };

type Msg = { id: number; sender: string; body: string; at: string };
function Chat({ msgs, me, disabled, onSend }: { msgs: Msg[]; me: "donor" | "requester"; disabled?: boolean; onSend: (b: string) => Promise<void> }) {
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [msgs.length]);
  return (
    <div className="mt-2 rounded-xl bg-gray-50 p-2">
      <div className="max-h-40 space-y-1 overflow-y-auto px-1 text-sm">
        {msgs.length === 0 && <p className="py-2 text-center text-xs text-gray-400">ফোন নম্বর ছাড়াই এখানে নিরাপদে কথা বলুন</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`flex ${m.sender === me ? "justify-end" : "justify-start"}`}>
            <span className={`max-w-[80%] rounded-xl px-3 py-1.5 ${m.sender === me ? "bg-brand text-white" : "bg-white ring-1 ring-gray-200"}`}>{m.body}</span>
          </div>
        ))}
        <div ref={end} />
      </div>
      {disabled ? <p className="mt-2 text-center text-xs text-gray-500">অনুরোধ শেষ — যোগাযোগ বন্ধ</p> : (
        <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!v.trim()) return; setBusy(true); await onSend(v); setV(""); setBusy(false); }}>
          <input className="field flex-1 py-2" maxLength={500} placeholder="বার্তা লিখুন…" value={v} onChange={(e) => setV(e.target.value)} />
          <button className="btn px-3" disabled={busy} aria-label="Send"><Send size={16} /></button>
        </form>
      )}
    </div>
  );
}

// ───── Donor: inbox (notifications, commitment, contact permission, chat, transport) ─────
/* eslint-disable @typescript-eslint/no-explicit-any */
export function SmartInbox() {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [need, setNeed] = useState<Record<number, boolean>>({});
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    const r = await call("/api/donor/smart", "GET");
    if (r.ok) setD(r.data);
  }, []);
  useEffect(() => {
    load();
    const a = setInterval(load, 20000);
    const b = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [load]);

  async function act(body: Record<string, unknown>) {
    setBusy(true); setErr("");
    const r = await call("/api/donor/smart", "POST", body);
    if (!r.ok) setErr(r.data.error || "ব্যর্থ হয়েছে");
    await load();
    setBusy(false);
  }
  if (!d) return null;
  const live = d.offers.filter((o: any) => !o.closed && ["notified", "committed", "confirmed"].includes(o.status));
  const past = d.offers.filter((o: any) => !live.includes(o)).slice(0, 5);
  const hours = Array.from({ length: 24 }, (_, i) => i);

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 font-semibold text-gray-900"><BellRing size={18} className="text-brand" /> রক্তের ডাক ও নোটিফিকেশন</h2>
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {live.length === 0 && <p className="rounded-xl border border-dashed border-red-200 p-4 text-center text-sm text-gray-500">এই মুহূর্তে আপনার জন্য কোনো সরাসরি অনুরোধ নেই। উপযুক্ত অনুরোধ এলে এখানে জানানো হবে।</p>}
      {live.map((o: any) => {
        const left = o.commitUntil ? Math.max(0, Math.floor((new Date(o.commitUntil).getTime() - now) / 1000)) : 0;
        const [label, cls] = STATUS[o.status] ?? ["", ""];
        return (
          <div key={o.id} className={card}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-gray-900">{o.request.hospital}</p>
                <p className="flex items-center gap-1 text-sm text-gray-500"><MapPin size={14} /> {o.request.upazila}, {o.request.district} · {o.request.units} ব্যাগ · {o.request.neededDate}</p>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>
              </div>
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand font-bold text-white">{o.request.bloodGroup}</span>
            </div>

            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-brand">কেন আপনাকে বাছাই করা হয়েছে? (ম্যাচ স্কোর {o.score}/১০০)</summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-gray-600">{o.reasons.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul>
            </details>

            {o.status === "notified" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button disabled={busy} onClick={() => act({ op: "accept", offerId: o.id })} className="btn">হ্যাঁ, আমি দিতে পারব</button>
                <button disabled={busy} onClick={() => act({ op: "decline", offerId: o.id })} className="btn-outline">পারব না</button>
              </div>
            )}
            {o.status === "committed" && (
              <div className="mt-3 space-y-2">
                <p className="flex items-center gap-1 text-sm font-medium text-blue-700"><Clock size={14} /> নিশ্চিত করার সময় বাকি: {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} — না করলে অনুরোধ অন্যদের কাছে যাবে</p>
                <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={!!need[o.id]} onChange={(e) => setNeed({ ...need, [o.id]: e.target.checked })} /> যাতায়াতে স্বেচ্ছাসেবকের সাহায্য লাগবে</label>
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy || left === 0} onClick={() => act({ op: "confirm", offerId: o.id, needTransport: !!need[o.id] })} className="btn"><CheckCircle2 size={16} /> নিশ্চিত করছি, যাচ্ছি</button>
                  <button disabled={busy} onClick={() => act({ op: "decline", offerId: o.id })} className="btn-outline">কমিটমেন্ট বাতিল</button>
                </div>
              </div>
            )}
            {["committed", "confirmed"].includes(o.status) && (
              <div className="mt-3 border-t border-gray-100 pt-3">
                <label className="flex items-start gap-2 text-sm text-gray-700">
                  <input type="checkbox" className="mt-1" checked={o.contactAllowed} onChange={(e) => act({ op: "contact", offerId: o.id, allow: e.target.checked })} />
                  <span><ShieldCheck size={14} className="mr-1 inline text-green-700" />এই অনুরোধের জন্য রোগীর পক্ষকে আমার ফোন নম্বর দেখার অনুমতি দিন (অনুরোধ শেষ হলে স্বয়ংক্রিয়ভাবে বন্ধ)</span>
                </label>
                <Chat msgs={o.messages} me="donor" onSend={(body) => act({ op: "msg", offerId: o.id, body })} />
              </div>
            )}
          </div>
        );
      })}

      {past.length > 0 && (
        <details className="text-sm text-gray-500"><summary className="cursor-pointer">আগের অনুরোধ ({past.length})</summary>
          <ul className="mt-1 space-y-1">{past.map((o: any) => <li key={o.id}>{o.request.bloodGroup} · {o.request.hospital} — {(STATUS[o.status] ?? [o.status])[0]}</li>)}</ul>
        </details>
      )}

      <div className={card}>
        <h3 className="mb-1 text-sm font-semibold text-gray-900">নোটিফিকেশন বিরতির সময় (Quiet Hours)</h3>
        <p className="mb-2 text-xs text-gray-500">এই সময়ে আপনাকে নোটিফিকেশন পাঠানো হবে না। (বাংলাদেশ সময়)</p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select className="field w-28 py-2" value={d.prefs.quietFrom} onChange={(e) => act({ op: "prefs", quietFrom: Number(e.target.value), quietTo: d.prefs.quietTo })}>{hours.map((h) => <option key={h} value={h}>{h}:00</option>)}</select>
          থেকে
          <select className="field w-28 py-2" value={d.prefs.quietTo} onChange={(e) => act({ op: "prefs", quietFrom: d.prefs.quietFrom, quietTo: Number(e.target.value) })}>{hours.map((h) => <option key={h} value={h}>{h}:00</option>)}</select>
        </div>
      </div>

      <div className={card}>
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-gray-900"><Truck size={16} className="text-brand" /> স্বেচ্ছাসেবক ট্রান্সপোর্ট (আপনার জেলা)</h3>
        <p className="mb-2 text-xs text-gray-500">এটি পরিবহন সমন্বয় মাত্র — মেডিকেল কোল্ড-চেইন বা নিরাপদ সংরক্ষণের বিকল্প নয়।</p>
        {[...d.myTasks.map((t: any) => ({ ...t, mine: true })), ...d.openTasks].length === 0 && <p className="text-sm text-gray-400">এখন কোনো টাস্ক নেই।</p>}
        {[...d.myTasks.map((t: any) => ({ ...t, mine: true })), ...d.openTasks].map((t: any) => (
          <div key={t.id} className="mb-2 rounded-xl border border-gray-100 p-3 text-sm">
            <p>{t.fromText} → <b>{t.toText}</b></p>
            <p className="text-xs text-gray-500">{TASK[t.status]}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <a className="btn-outline px-3 py-1.5 text-xs" target="_blank" rel="noreferrer" href={routeLink(t.fromText, t.toText)}>রুট দেখুন</a>
              {t.status === "open" && <button disabled={busy} className="btn px-3 py-1.5 text-xs" onClick={() => act({ op: "claim", taskId: t.id })}>আমি করব</button>}
              {t.mine && t.status === "claimed" && <button disabled={busy} className="btn px-3 py-1.5 text-xs" onClick={() => act({ op: "task", taskId: t.id, status: "picked_up" })}>পিকআপ হয়েছে</button>}
              {t.mine && t.status === "picked_up" && <button disabled={busy} className="btn px-3 py-1.5 text-xs" onClick={() => act({ op: "task", taskId: t.id, status: "delivered" })}>পৌঁছে দিয়েছি</button>}
            </div>
          </div>
        ))}
      </div>

      <div className={card}>
        <h3 className="mb-1 text-sm font-semibold text-gray-900">আপনার তথ্য কে দেখেছে (অ্যাক্সেস লগ)</h3>
        {d.accessLog.length === 0 ? <p className="text-sm text-gray-400">এখনো কেউ আপনার ফোন নম্বর দেখেনি।</p> : (
          <ul className="space-y-1 text-sm text-gray-600">{d.accessLog.map((l: any, i: number) => <li key={i}>{fmt(l.at)} — {l.detail}</li>)}</ul>
        )}
      </div>
    </section>
  );
}

// ───── Requester: committed donors, secure chat, permitted contact, transport status ─────
export function RequesterSmart({ code }: { code: string }) {
  const [d, setD] = useState<any>(null);
  const [phone, setPhone] = useState("");
  const [shown, setShown] = useState<Record<number, string>>({});
  const [err, setErr] = useState("");

  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem("fbb_my_requests") || "[]");
      setPhone(list.find((x: any) => x.code === code)?.phone ?? "");
    } catch {}
  }, [code]);
  const load = useCallback(async () => {
    if (!phone) return;
    const r = await call("/api/requests/smart", "POST", { code, phone });
    if (r.ok) setD(r.data.data);
  }, [code, phone]);
  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  async function act(body: Record<string, unknown>) {
    setErr("");
    const r = await call("/api/requests/smart", "POST", { code, phone, ...body });
    if (!r.ok) setErr(r.data.error || "ব্যর্থ হয়েছে");
    await load();
    return r;
  }
  if (!d || (d.donors.length === 0 && d.tasks.length === 0)) return null;
  return (
    <div className="mt-4 border-t border-gray-100 pt-3">
      <p className="mb-2 text-sm font-semibold text-gray-900">সাড়া দেওয়া ডোনার ({d.donors.length}/{d.units} ব্যাগ) · {d.fulfilled} ব্যাগ সম্পন্ন</p>
      {err && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{err}</p>}
      {d.donors.map((x: any) => (
        <div key={x.offerId} className="mb-2 rounded-xl border border-gray-100 p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span><b>{x.label}</b> · {x.bloodGroup} · {x.area}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${(STATUS[x.status] ?? ["", ""])[1]}`}>{x.status === "committed" ? "কমিটেড" : (STATUS[x.status] ?? [x.status])[0]}</span>
          </div>
          {x.canReveal ? (
            shown[x.offerId] ? <a className="mt-1 inline-block font-semibold text-brand" href={`tel:${shown[x.offerId]}`}>{shown[x.offerId]}</a>
              : <button className="mt-1 text-xs text-brand underline" onClick={async () => { const r = await act({ op: "reveal", offerId: x.offerId }); if (r.ok && r.data.phone) setShown({ ...shown, [x.offerId]: r.data.phone }); }}>ডোনারের অনুমতিতে ফোন নম্বর দেখুন (লগ হবে)</button>
          ) : <p className="mt-1 text-xs text-gray-500">ডোনারের গোপনীয়তা রক্ষায় নম্বর লুকানো — নিচের চ্যাটে কথা বলুন।</p>}
          {["committed", "confirmed"].includes(x.status) && <Chat msgs={x.messages} me="requester" disabled={!d.open} onSend={async (body) => { await act({ op: "msg", offerId: x.offerId, body }); }} />}
        </div>
      ))}
      {d.tasks.map((t: any) => (
        <p key={t.id} className="flex flex-wrap items-center gap-2 text-xs text-gray-600"><Truck size={14} /> ট্রান্সপোর্ট: {TASK[t.status]} · <a className="text-brand underline" target="_blank" rel="noreferrer" href={routeLink(t.fromText, t.toText)}>রুট</a></p>
      ))}
    </div>
  );
}

// ───── Impact dashboard (public + admin) ───────────────────────────
function Bars({ title, rows }: { title: string; rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className={card}>
      <h3 className="mb-3 text-sm font-semibold text-gray-800">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-gray-400">এখনো তথ্য নেই</p> : (
        <ul className="space-y-2">{rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2 text-sm">
            <span className="w-24 shrink-0 truncate text-gray-600">{r.label}</span>
            <span className="h-4 flex-1 overflow-hidden rounded bg-red-50"><span className="block h-full rounded bg-brand" style={{ width: `${(r.value / max) * 100}%` }} /></span>
            <span className="w-8 shrink-0 text-right font-semibold">{r.value}</span>
          </li>
        ))}</ul>
      )}
    </div>
  );
}

export function ImpactView({ admin }: { admin?: boolean }) {
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    call(admin ? "/api/admin/smart?op=impact" : "/api/settings?r=impact", "GET").then((r) => r.ok && setD(r.data));
  }, [admin]);
  if (!d) return <div className="grid place-items-center py-16 text-gray-400"><Loader2 className="animate-spin" /></div>;
  const stat = (v: string | number, l: string) => <div className={`${card} text-center`}><div className="text-3xl font-bold text-brand">{v}</div><div className="text-xs text-gray-500">{l}</div></div>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stat(d.verifiedDonations, "মোট ভেরিফাইড রক্তদান (ব্যাগ)")}
        {stat(`${d.successfulRequests}/${d.totalRequests}`, "সফল অনুরোধ")}
        {stat(d.avgFulfillmentHours === null ? "—" : `${d.avgFulfillmentHours.toFixed(1)} ঘণ্টা`, "গড় পূরণের সময়")}
        {stat(d.activeDonors, "অনুমোদিত ডোনার")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Bars title="জেলাভিত্তিক সফল অনুরোধ" rows={d.districts.map((x: any) => ({ label: x.district, value: x.c }))} />
        <Bars title="মাসভিত্তিক রক্তদান (ব্যাগ)" rows={d.trend.map((x: any) => ({ label: x.m, value: x.units }))} />
      </div>
      <Bars title="কোন গ্রুপে ঘাটতি বেশি (পূর্বাভাস/চলমান চাহিদা − প্রস্তুত ডোনারের সম্ভাব্য সাড়া)" rows={d.shortage.filter((x: any) => x.gap > 0).map((x: any) => ({ label: x.bloodGroup, value: x.gap }))} />
    </div>
  );
}
