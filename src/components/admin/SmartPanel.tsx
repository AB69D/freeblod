"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "./api";
import { BLOOD_GROUPS } from "@/lib/utils";
import { LOCATIONS } from "@/data/locations";
import { ImpactView, routeLink } from "@/components/SmartInbox";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Tab = "match" | "trust" | "sim" | "resil" | "outcome" | "transport" | "impact";
const TABS: [Tab, string][] = [["match", "স্মার্ট ম্যাচিং"], ["trust", "ট্রাস্ট স্কোর"], ["sim", "ইমার্জেন্সি সিমুলেটর"], ["resil", "নেটওয়ার্ক ও রিক্রুটমেন্ট"], ["outcome", "আউটকাম ইন্টেলিজেন্স"], ["transport", "ট্রান্সপোর্ট"], ["impact", "ইমপ্যাক্ট"]];
const card = "rounded-2xl border border-red-100 bg-white p-4 shadow-sm";
const trustCls = (s: number | null) => (s === null ? "bg-gray-100 text-gray-500" : s >= 70 ? "bg-green-50 text-green-700" : s >= 50 ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700");
const Trust = ({ id, s }: { id: number; s: number | null }) => <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${trustCls(s)}`}>#{id} · {s === null ? "—" : `${s}/100`}</span>;
const OFFER_BN: Record<string, string> = { notified: "নোটিফাই", committed: "কমিটেড", confirmed: "নিশ্চিত", completed: "সম্পন্ন", declined: "না", expired: "মেয়াদোত্তীর্ণ" };
const SKIP_BN: Record<string, string> = { existing: "ইতিমধ্যে অফার আছে", busy: "অন্য অনুরোধে কমিটেড", quiet: "Quiet hours", limit: "নোটিফিকেশন লিমিট (burnout এড়াতে)" };

export default function SmartPanel({ onAddDonor }: { onAddDonor?: (hint: string) => void }) {
  const [tab, setTab] = useState<Tab>("match");
  return (
    <div className="space-y-4">
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-white p-1 ring-1 ring-red-100">
        {TABS.map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${tab === id ? "bg-brand text-white" : "text-gray-600 hover:bg-brand-light"}`}>{label}</button>
        ))}
      </div>
      {tab === "match" && <Match />}
      {tab === "trust" && <TrustQueue />}
      {tab === "sim" && <Simulator />}
      {tab === "resil" && <Resilience onAddDonor={onAddDonor} />}
      {tab === "outcome" && <Outcomes />}
      {tab === "transport" && <Transport />}
      {tab === "impact" && <ImpactView admin />}
    </div>
  );
}

function useLoad(url: string) {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const r = await api(url);
    if (r.ok) { setD(r.data); setErr(""); } else setErr(r.data.error || "ব্যর্থ হয়েছে");
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return { d, err, load };
}
const Spin = () => <Loader2 className="mx-auto my-8 animate-spin text-gray-400" />;
const Err = ({ e }: { e: string }) => (e ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{e}</p> : null);

// ───── ম্যাচিং + কমিটমেন্ট + ডিসপ্যাচ ───────────────────────────────
function Match() {
  const { d, err: e0, load } = useLoad("/api/admin/smart?op=list");
  const [sel, setSel] = useState<number | null>(null);
  const [rank, setRank] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const open = useCallback(async (id: number) => {
    setSel(id); setRank(null);
    const r = await api(`/api/admin/smart?op=rank&id=${id}`);
    if (r.ok) setRank(r.data);
  }, []);
  async function post(body: any) {
    setBusy(true); setMsg("");
    const r = await api("/api/admin/smart", "POST", body);
    if (!r.ok) setMsg(r.data.error || "ব্যর্থ হয়েছে");
    else if (body.op === "dispatch") { const s = Object.entries(r.data.skipped ?? {}).map(([k, v]) => `${SKIP_BN[k] ?? k}: ${v}`).join(", "); setMsg(`${r.data.created} জন ডোনারকে জানানো হয়েছে${s ? ` · বাদ: ${s}` : ""}`); }
    await load();
    if (sel) await open(sel);
    setBusy(false);
  }
  if (!d) return e0 ? <Err e={e0} /> : <Spin />;
  const reqs = d.requests.filter((r: any) => r.status === "open");
  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-center gap-4 text-sm`}>
        <label className="flex items-center gap-2"><input type="checkbox" checked={d.settings.autoDispatch} onChange={async (e) => { await api("/api/admin/smart", "POST", { op: "settings", autoDispatch: e.target.checked }); load(); }} /> বিশ্বস্ত অনুরোধ (ট্রাস্ট ≥৭০) আসামাত্র অটো-নোটিফাই</label>
        <label className="flex items-center gap-2">কমিটমেন্ট নিশ্চিত করার সময় (মিনিট)
          <input type="number" min={10} max={240} className="field w-20 py-1" defaultValue={d.settings.commitMinutes} onBlur={async (e) => { await api("/api/admin/smart", "POST", { op: "settings", commitMinutes: Number(e.target.value) }); load(); }} />
        </label>
      </div>
      <Err e={msg && !msg.includes("জানানো হয়েছে") ? msg : ""} />
      {msg.includes("জানানো হয়েছে") && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{msg}</p>}
      <div className={card}>
        <h2 className="mb-2 font-semibold text-brand">চলমান অনুরোধ</h2>
        {reqs.length === 0 ? <p className="text-sm text-gray-500">কোনো চলমান অনুরোধ নেই।</p> : reqs.map((r: any) => (
          <button key={r.id} onClick={() => open(r.id)} className={`mb-2 flex w-full flex-wrap items-center gap-2 rounded-xl border p-3 text-left text-sm ${sel === r.id ? "border-brand bg-red-50" : "border-gray-100"}`}>
            <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{r.bloodGroup}</span>
            <b>{r.patientName}</b> <span className="text-gray-500">{r.hospital}, {r.upazila}, {r.district} · {r.units} ব্যাগ</span>
            <Trust id={r.id} s={r.trustScore} />
            {r.reviewStatus === "review" && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">রিভিউ দরকার</span>}
            <span className="ml-auto text-xs text-gray-500">{Object.entries(r.offers).map(([k, v]) => `${OFFER_BN[k] ?? k} ${v}`).join(" · ") || "অফার নেই"}</span>
          </button>
        ))}
      </div>

      {sel && !rank && <Spin />}
      {rank && (
        <div className={`${card} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-brand">{rank.request.patientName} · {rank.request.bloodGroup} × {rank.request.units}</h2>
              <p className="text-xs text-gray-500">বাকি দরকার {rank.remaining} ব্যাগ · যোগ্য পুল {rank.poolSize} জন · নোটিফাই গুণক ×{rank.poolMultiplier} (ইতিহাস থেকে শেখা)</p>
            </div>
            <button disabled={busy || rank.remaining === 0} onClick={() => post({ op: "dispatch", id: rank.request.id })} className="btn">{busy && <Loader2 size={16} className="animate-spin" />} সেরা ডোনারদের নোটিফাই করুন</button>
          </div>

          {rank.offers.length > 0 && (
            <div className="overflow-x-auto">
              <h3 className="mb-1 text-sm font-semibold">অফার ও কমিটমেন্ট</h3>
              <table className="w-full min-w-[560px] text-left text-sm">
                <tbody>{rank.offers.map((o: any) => (
                  <tr key={o.id} className="border-b border-gray-100 last:border-0">
                    <td className="py-1.5 pr-2 font-medium">{o.name} <span className="text-xs text-gray-400">({o.bloodGroup}, {o.upazila})</span></td>
                    <td className="pr-2">{o.score}</td>
                    <td className="pr-2"><span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs">{OFFER_BN[o.status]}</span></td>
                    <td className="pr-2 text-xs text-gray-500">{o.phone}</td>
                    <td className="space-x-1 text-right">
                      {["committed", "confirmed"].includes(o.status) && <button disabled={busy} className="rounded bg-green-600 px-2 py-1 text-xs text-white" onClick={() => post({ op: "complete", offerId: o.id })}>রক্ত দিয়েছেন ✓</button>}
                      {["committed", "confirmed"].includes(o.status) && <button disabled={busy} className="rounded border border-gray-300 px-2 py-1 text-xs" onClick={() => post({ op: "task_create", id: rank.request.id, offerId: o.id })}>ট্রান্সপোর্ট টাস্ক</button>}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}

          <div>
            <h3 className="mb-1 text-sm font-semibold">র‍্যাংকিং — কেন এই ডোনার? (Explainable AI)</h3>
            <p className="mb-2 text-xs text-gray-500">দূরত্ব = প্রশাসনিক এলাকার নৈকট্য (উপজেলা → জেলা → বিভাগ); GPS নয়।</p>
            {rank.candidates.length === 0 ? <p className="text-sm text-gray-500">এই বিভাগে যোগ্য ডোনার নেই — রিক্রুটমেন্ট ট্যাব দেখুন।</p> : rank.candidates.map((c: any, i: number) => (
              <details key={c.donorId} className="mb-1 rounded-lg border border-gray-100 px-3 py-2 text-sm">
                <summary className="cursor-pointer">
                  <b>#{i + 1} {c.name}</b> <span className="text-gray-500">({c.bloodGroup}, {c.upazila}, {c.district})</span> — <b className="text-brand">{c.score}</b>/100
                  {c.skip && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800">{SKIP_BN[c.skip]}</span>}
                </summary>
                <ul className="mt-1 list-disc pl-5 text-gray-600">{c.reasons.map((x: string, j: number) => <li key={j}>{x}</li>)}</ul>
              </details>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ───── ট্রাস্ট / ভুয়া অনুরোধ রিভিউ ─────────────────────────────────
function TrustQueue() {
  const { d, err, load } = useLoad("/api/admin/smart?op=list");
  const [all, setAll] = useState(false);
  async function act(id: number, action: string) {
    if (action === "reject" && !confirm("এই অনুরোধ ভুয়া/সন্দেহজনক হিসেবে বাতিল করবেন?")) return;
    await api("/api/admin/smart", "POST", { op: "trust", id, action });
    load();
  }
  if (!d) return err ? <Err e={err} /> : <Spin />;
  const rows = [...d.requests].filter((r: any) => all || r.reviewStatus === "review").sort((a: any, b: any) => (a.trustScore ?? 101) - (b.trustScore ?? 101));
  return (
    <div className={card}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-brand">Blood Request Trust Score</h2>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> সব অনুরোধ</label>
      </div>
      <p className="mb-3 text-xs text-gray-500">৫০-এর নিচে অথবা ডুপ্লিকেট ধরা পড়লে অনুরোধ “রিভিউ দরকার” হয় এবং অ্যাডমিন যাচাই না করা পর্যন্ত অটো-নোটিফাই হয় না।</p>
      {rows.length === 0 && <p className="py-6 text-center text-sm text-green-700">রিভিউয়ের জন্য কোনো সন্দেহজনক অনুরোধ নেই ✓</p>}
      {rows.map((r: any) => (
        <div key={r.id} className="mb-2 rounded-xl border border-gray-100 p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Trust id={r.id} s={r.trustScore} /> <b>{r.patientName}</b> <span className="text-gray-500">{r.bloodGroup} × {r.units} · {r.hospital}, {r.district}</span>
            <span className="ml-auto space-x-1">
              <button className="rounded border px-2 py-1 text-xs" onClick={() => act(r.id, "recompute")}>পুনঃগণনা</button>
              {r.status === "open" && r.reviewStatus !== "cleared" && <button className="rounded bg-green-600 px-2 py-1 text-xs text-white" onClick={() => act(r.id, "clear")}>বিশ্বস্ত</button>}
              {r.status === "open" && <button className="rounded bg-brand px-2 py-1 text-xs text-white" onClick={() => act(r.id, "reject")}>ভুয়া — বাতিল</button>}
            </span>
          </div>
          <ul className="mt-1 list-disc pl-5 text-xs text-gray-600">{r.flags.map((f: string, i: number) => <li key={i}>{f}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}

// ───── ইমার্জেন্সি সিমুলেটর ──────────────────────────────────────────
function Simulator() {
  const [f, setF] = useState({ division: "", district: "", bloodGroup: "O+", requests: 50, units: 1 });
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const divs = LOCATIONS;
  const dists = divs.find((x) => x.name === f.division)?.districts ?? [];
  async function run() {
    setBusy(true); setErr("");
    const r = await api("/api/admin/smart", "POST", { op: "simulate", ...f });
    if (r.ok) setRes(r.data); else { setErr(r.data.error || "ব্যর্থ"); setRes(null); }
    setBusy(false);
  }
  return (
    <div className="space-y-4">
      <div className={`${card} grid gap-3 sm:grid-cols-5`}>
        <label><span className="label">বিভাগ</span><select className="field" value={f.division} onChange={(e) => setF({ ...f, division: e.target.value, district: "" })}><option value="">—</option>{divs.map((x) => <option key={x.name}>{x.name}</option>)}</select></label>
        <label><span className="label">জেলা (ঐচ্ছিক)</span><select className="field" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })}><option value="">পুরো বিভাগ</option>{dists.map((x) => <option key={x.name}>{x.name}</option>)}</select></label>
        <label><span className="label">ব্লাড গ্রুপ</span><select className="field" value={f.bloodGroup} onChange={(e) => setF({ ...f, bloodGroup: e.target.value })}>{BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}</select></label>
        <label><span className="label">হঠাৎ কতটি অনুরোধ</span><input type="number" min={1} max={500} className="field" value={f.requests} onChange={(e) => setF({ ...f, requests: Number(e.target.value) })} /></label>
        <label><span className="label">প্রতিটিতে ব্যাগ</span><input type="number" min={1} max={10} className="field" value={f.units} onChange={(e) => setF({ ...f, units: Number(e.target.value) })} /></label>
        <button className="btn sm:col-span-5" disabled={busy} onClick={run}>{busy && <Loader2 size={16} className="animate-spin" />} সিমুলেশন চালান</button>
      </div>
      <Err e={err} />
      {res && (
        <div className={`${card} space-y-4`}>
          <h2 className="font-semibold text-brand">{res.scenario.area}: {res.scenario.requests} টি {res.scenario.bloodGroup} অনুরোধ ({res.scenario.totalUnits} ব্যাগ)</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-center">
            {[[res.activeDonors, "প্রস্তুত ডোনার (সব গ্রুপ)"], [res.readyCompatible, "এই গ্রুপে প্রস্তুত (সামঞ্জস্যপূর্ণ)"], [res.expectedResponders, "সম্ভাব্য সাড়া"], [`${res.fulfilled.mean}/${res.scenario.requests}`, "পূরণ হওয়ার সম্ভাবনা (গড়)"]].map(([v, l], i) => (
              <div key={i} className="rounded-xl bg-red-50 p-3"><div className="text-2xl font-bold text-brand">{v}</div><div className="text-xs text-gray-600">{l}</div></div>
            ))}
          </div>
          <p className="text-sm">ভালো-মন্দ পরিসীমা: <b>{res.fulfilled.p10}–{res.fulfilled.p90}</b> টি অনুরোধ পূরণ (৮০% আস্থা) · সবগুলো পূরণের সম্ভাবনা <b>{Math.round(res.fulfilled.probAll * 100)}%</b> · অতিরিক্ত <b>{res.donorsToContact}</b> জন ডোনারের সঙ্গে যোগাযোগ দরকার</p>
          <div>
            <h3 className="mb-1 text-sm font-semibold">কোন এলাকায় ঘাটতি হতে পারে</h3>
            {res.perArea.map((a: any) => (
              <div key={a.area} className="flex items-center gap-2 border-b border-gray-100 py-1 text-sm">
                <span className="w-32 truncate">{a.area}</span><span className="text-xs text-gray-500">চাহিদা {a.demand} · সম্ভাব্য সাড়া {a.expected} ({a.readyDonors} জন)</span>
                <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${a.shortage > 0 ? "bg-brand text-white" : "bg-green-50 text-green-700"}`}>{a.shortage > 0 ? `ঘাটতি ~${a.shortage}` : "ঠিক আছে"}</span>
              </div>
            ))}
          </div>
          <div>
            <h3 className="mb-1 text-sm font-semibold">ডোনার mobilization — কোথা থেকে আনা যায়</h3>
            {res.mobilize.length === 0 ? <p className="text-sm text-gray-500">একই বিভাগে উদ্বৃত্ত ডোনার পাওয়া যায়নি।</p> : res.mobilize.map((m: any) => <p key={m.district} className="text-sm">{m.district}: {m.readyDonors} জন প্রস্তুত, নিজেদের চাহিদা মিটিয়ে ~{m.spareUnits} ব্যাগ দেওয়া সম্ভব</p>)}
          </div>
          <p className="text-xs text-gray-400">{res.note}</p>
        </div>
      )}
    </div>
  );
}

// ───── নেটওয়ার্ক রেজিলিয়েন্স + ডিমান্ড ভিত্তিক ডোনার যোগ ──────────────
function Resilience({ onAddDonor }: { onAddDonor?: (hint: string) => void }) {
  const { d, err } = useLoad("/api/admin/smart?op=resilience");
  if (!d) return err ? <Err e={err} /> : <Spin />;
  return (
    <div className="space-y-4">
      <div className={card}>
        <h2 className="mb-1 font-semibold text-brand">সবচেয়ে দুর্বল ডোনার নেটওয়ার্ক (জেলা)</h2>
        <p className="mb-2 text-xs text-gray-500">{d.note}</p>
        {d.weakest.map((x: any) => (
          <div key={x.district} className="mb-2 rounded-xl border border-gray-100 p-3 text-sm">
            <div className="flex items-center gap-2"><b>{x.district}</b><span className="text-xs text-gray-500">{x.division} · {x.ready}/{x.total} প্রস্তুত</span>
              <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-bold ${x.score >= 60 ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700"}`}>রেজিলিয়েন্স {x.score}/100</span></div>
            <p className="mt-1 text-xs text-gray-600">দুর্বল গ্রুপ: {x.weak.slice(0, 5).map((w: any) => `${w.bloodGroup} (আছে ${w.own}, দরকার ${w.target}, বিভাগের বিকল্প ${w.backup})`).join(" · ")}</p>
          </div>
        ))}
      </div>
      <div className={card}>
        <h2 className="mb-2 font-semibold text-brand">নতুন ডোনার রিক্রুটমেন্ট অগ্রাধিকার (চাহিদা পূর্বাভাস ভিত্তিক)</h2>
        {d.recruit.map((r: any, i: number) => (
          <div key={i} className="flex items-center gap-2 border-b border-gray-100 py-1.5 text-sm">
            <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{r.bloodGroup}</span> {r.district}
            <span className="text-xs text-gray-500">আছে {r.own} · লক্ষ্য {r.target} · পূর্বাভাসিত চাহিদা {r.predicted}</span>
            {onAddDonor && <button className="btn-outline ml-auto px-2 py-1 text-xs" onClick={() => onAddDonor(`${r.district} (${r.division}) — ${r.bloodGroup} গ্রুপের ডোনার দরকার`)}>এখানে ডোনার যোগ করুন</button>}
          </div>
        ))}
      </div>
      <div className={card}>
        <h2 className="mb-2 font-semibold text-brand">গ্রুপ অনুযায়ী মোট প্রস্তুত ডোনার (কম থেকে বেশি)</h2>
        <div className="flex flex-wrap gap-2">{d.groupTotals.map((g: any) => <span key={g.bloodGroup} className="rounded-full bg-red-50 px-3 py-1 text-sm"><b>{g.bloodGroup}</b>: {g.ready}</span>)}</div>
      </div>
    </div>
  );
}

// ───── আউটকাম ইন্টেলিজেন্স ───────────────────────────────────────────
const REASONS: [string, string][] = [["no_donor", "ডোনার পাওয়া যায়নি"], ["no_show", "ডোনার আসেননি"], ["late", "দেরি হয়ে গেছে"], ["elsewhere", "অন্য উৎস থেকে ব্যবস্থা"], ["cancelled", "অনুরোধ বাতিল"], ["other", "অন্য"]];
function Outcomes() {
  const { d, err, load } = useLoad("/api/admin/smart?op=outcomes");
  const [f, setF] = useState<Record<number, { outcome: string; reason: string; units: number }>>({});
  async function save(id: number) {
    const v = f[id] ?? { outcome: "fulfilled", reason: "", units: 0 };
    await api("/api/admin/smart", "POST", { op: "outcome", id, ...v });
    load();
  }
  if (!d) return err ? <Err e={err} /> : <Spin />;
  const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 text-center">
        <div className={card}><div className="text-2xl font-bold text-brand">{d.overall.n}</div><div className="text-xs text-gray-500">ফলাফল জানা অনুরোধ</div></div>
        <div className={card}><div className="text-2xl font-bold text-brand">{pct(d.overall.rate)}</div><div className="text-xs text-gray-500">সফলতার হার</div></div>
        <div className={card}><div className="text-2xl font-bold text-brand">{d.overall.hours === null ? "—" : `${d.overall.hours.toFixed(1)} ঘণ্টা`}</div><div className="text-xs text-gray-500">গড় পূরণের সময়</div></div>
      </div>
      {d.insights.length > 0 && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><b>শেখা বিশ্লেষণ:</b><ul className="mt-1 list-disc pl-5">{d.insights.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={card}><h3 className="mb-2 text-sm font-semibold">গ্রুপ অনুযায়ী</h3>{d.groups.map((g: any) => <p key={g.key} className="text-sm">{g.key}: {pct(g.rate)} সফল ({g.n}টি){g.hours !== null && ` · গড় ${g.hours.toFixed(1)} ঘণ্টা`}</p>)}{d.groups.length === 0 && <p className="text-sm text-gray-400">তথ্য নেই</p>}</div>
        <div className={card}><h3 className="mb-2 text-sm font-semibold">যেসব জেলায় বেশি অপূর্ণ</h3>{d.districts.map((g: any) => <p key={g.key} className="text-sm">{g.key}: {pct(g.rate)} সফল ({g.n}টি)</p>)}{d.reasons.length > 0 && <><h3 className="mb-1 mt-3 text-sm font-semibold">অপূর্ণ থাকার কারণ</h3>{d.reasons.map((r: any) => <p key={r.reason} className="text-sm">{REASONS.find((x) => x[0] === r.reason)?.[1] ?? r.reason}: {r.n}</p>)}</>}</div>
      </div>
      <div className={card}>
        <h3 className="mb-2 text-sm font-semibold">ফলাফল জানানো বাকি (বন্ধ হওয়া অনুরোধ)</h3>
        {d.pending.length === 0 && <p className="text-sm text-gray-400">সব ফলাফল রেকর্ড করা আছে ✓</p>}
        {d.pending.map((p: any) => {
          const v = f[p.id] ?? { outcome: "fulfilled", reason: "", units: p.units };
          return (
            <div key={p.id} className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-gray-100 p-2 text-sm">
              <b>{p.bloodGroup}</b> {p.patientName} <span className="text-xs text-gray-500">{p.hospital}, {p.district}</span>
              <select className="field ml-auto w-36 py-1" value={v.outcome} onChange={(e) => setF({ ...f, [p.id]: { ...v, outcome: e.target.value } })}><option value="fulfilled">রক্ত পাওয়া গেছে</option><option value="partial">আংশিক</option><option value="unfulfilled">পাওয়া যায়নি</option></select>
              {v.outcome !== "fulfilled" && <select className="field w-40 py-1" value={v.reason} onChange={(e) => setF({ ...f, [p.id]: { ...v, reason: e.target.value } })}><option value="">কারণ</option>{REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
              <input type="number" min={0} max={p.units} className="field w-16 py-1" value={v.units} onChange={(e) => setF({ ...f, [p.id]: { ...v, units: Number(e.target.value) } })} aria-label="ব্যাগ" />
              <button className="btn px-3 py-1 text-xs" onClick={() => save(p.id)}>সেভ</button>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-gray-400">{d.note}</p>
    </div>
  );
}

// ───── ট্রান্সপোর্ট ──────────────────────────────────────────────────
function Transport() {
  const { d, err, load } = useLoad("/api/admin/smart?op=transport");
  if (!d) return err ? <Err e={err} /> : <Spin />;
  const BN: Record<string, string> = { open: "খালি", claimed: "স্বেচ্ছাসেবক ঠিক", picked_up: "পিকআপ হয়েছে", delivered: "পৌঁছেছে", cancelled: "বাতিল" };
  return (
    <div className={card}>
      <h2 className="mb-1 font-semibold text-brand">Emergency Transport Coordination</h2>
      <p className="mb-3 text-xs text-gray-500">টাস্ক তৈরি হয় ম্যাচিং ট্যাবে কমিটেড/নিশ্চিত ডোনারের পাশের বোতাম থেকে, অথবা ডোনার নিজে “যাতায়াতে সাহায্য লাগবে” দিলে। এটি পরিবহন সমন্বয় — কোল্ড-চেইনের বিকল্প নয়।</p>
      {d.tasks.length === 0 && <p className="text-sm text-gray-400">কোনো টাস্ক নেই।</p>}
      {d.tasks.map((t: any) => (
        <div key={t.id} className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-gray-100 p-3 text-sm">
          <b>{t.bloodGroup}</b> {t.patient}: {t.fromText} → {t.toText}
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs">{BN[t.status]}</span>
          {t.volunteer && <span className="text-xs text-gray-500">স্বেচ্ছাসেবক: {t.volunteer} ({t.volunteerPhone})</span>}
          <a className="ml-auto text-xs text-brand underline" target="_blank" rel="noreferrer" href={routeLink(t.fromText, t.toText)}>রুট</a>
          {["open", "claimed", "picked_up"].includes(t.status) && <button className="rounded border px-2 py-1 text-xs" onClick={async () => { await api("/api/admin/smart", "POST", { op: "task_cancel", taskId: t.id }); load(); }}>বাতিল</button>}
        </div>
      ))}
    </div>
  );
}
