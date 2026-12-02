"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { api } from "./api";
import { Loc, LocationSelect } from "@/components/ui";
import { AMBULANCE_TYPES } from "@/lib/utils";

type Row = {
  id: number; providerName: string; driverName: string | null; phone: string; phone2: string | null; type: string;
  division: string; district: string; upazila: string; address: string | null; note: string | null; available24h: boolean; active: boolean;
};
const EMPTY = { providerName: "", driverName: "", phone: "", phone2: "", type: "normal", address: "", note: "", available24h: true, active: true };
const card = "rounded-2xl border border-red-100 bg-white p-4 shadow-sm";

export default function AmbulancePanel() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [fl, setFl] = useState<Loc>({ division: "", district: "", upazila: "" });
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const r = await api("/api/admin/ambulances");
    if (r.ok) setRows(r.data.ambulances); else setMsg(r.data.error || "লোড করা যায়নি");
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (rows ?? []).filter((a) => {
    if (fl.division && a.division !== fl.division) return false;
    if (fl.district && a.district !== fl.district) return false;
    if (fl.upazila && a.upazila !== fl.upazila) return false;
    const s = q.trim().toLowerCase();
    return !s || [a.providerName, a.driverName ?? "", a.phone, a.phone2 ?? "", a.address ?? ""].some((v) => v.toLowerCase().includes(s));
  }), [rows, q, fl]);

  async function toggle(a: Row) {
    await api("/api/admin/ambulances", "PATCH", { id: a.id, active: !a.active });
    load();
  }
  async function del(a: Row) {
    if (!confirm(`"${a.providerName}" মুছে ফেলবেন? এটি ফেরানো যাবে না।`)) return;
    const r = await api(`/api/admin/ambulances?id=${a.id}`, "DELETE");
    if (!r.ok) setMsg(r.data.error || "ব্যর্থ হয়েছে");
    load();
  }

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-col gap-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search size={16} className="absolute left-3 top-3 text-gray-400" aria-hidden />
            <input className="field pl-9" placeholder="নাম, ফোন বা ঠিকানা দিয়ে খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <button className="btn" onClick={() => setEdit("new")}><Plus size={16} /> নতুন অ্যাম্বুলেন্স</button>
        </div>
        <div className="grid gap-2 sm:grid-cols-3"><LocationSelect value={fl} onChange={setFl} allLabel="সব" /></div>
      </div>
      {msg && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}

      <div className={card}>
        {rows === null ? <Loader2 className="mx-auto animate-spin text-gray-400" /> : shown.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">{rows.length === 0 ? "এখনো কোনো অ্যাম্বুলেন্স যোগ করা হয়নি।" : "ফিল্টারে কিছু মেলেনি।"}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-gray-200 text-xs text-gray-500"><tr><th className="py-2">নাম / চালক</th><th>ফোন</th><th>ধরন</th><th>এলাকা</th><th>অবস্থা</th><th className="text-right">অ্যাকশন</th></tr></thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id} className="border-b border-gray-100 last:border-0">
                    <td className="py-2 pr-2"><b>{a.providerName}</b>{a.driverName && <div className="text-xs text-gray-500">{a.driverName}</div>}</td>
                    <td className="pr-2">{a.phone}{a.phone2 && <div className="text-xs text-gray-500">{a.phone2}</div>}</td>
                    <td className="pr-2">{AMBULANCE_TYPES[a.type] ?? a.type}{a.available24h && <div className="text-xs text-green-700">২৪ ঘণ্টা</div>}</td>
                    <td className="pr-2">{a.upazila}<div className="text-xs text-gray-500">{a.district}</div></td>
                    <td className="pr-2"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.active ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-500"}`}>{a.active ? "দৃশ্যমান" : "লুকানো"}</span></td>
                    <td className="whitespace-nowrap text-right">
                      <button title={a.active ? "লুকান" : "দেখান"} className="rounded p-1.5 text-gray-600 hover:bg-gray-100" onClick={() => toggle(a)}>{a.active ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                      <button title="এডিট" className="rounded p-1.5 text-blue-600 hover:bg-blue-50" onClick={() => setEdit(a)}><Pencil size={16} /></button>
                      <button title="ডিলিট" className="rounded p-1.5 text-red-600 hover:bg-red-50" onClick={() => del(a)}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {edit && <AmbulanceForm row={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function AmbulanceForm({ row, onClose, onSaved }: { row: Row | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ ...EMPTY, ...(row ? { providerName: row.providerName, driverName: row.driverName ?? "", phone: row.phone, phone2: row.phone2 ?? "", type: row.type, address: row.address ?? "", note: row.note ?? "", available24h: row.available24h, active: row.active } : {}) });
  const [loc, setLoc] = useState<Loc>({ division: row?.division ?? "", district: row?.district ?? "", upazila: row?.upazila ?? "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const body = { ...f, ...loc };
    const r = row ? await api("/api/admin/ambulances", "PATCH", { id: row.id, ...body }) : await api("/api/admin/ambulances", "POST", body);
    setBusy(false);
    if (r.ok) onSaved(); else setErr(r.data.error || "ব্যর্থ হয়েছে");
  }
  const set = (k: string, v: string | boolean) => setF({ ...f, [k]: v });
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="my-8 w-full max-w-2xl space-y-4 rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand">{row ? "অ্যাম্বুলেন্স এডিট" : "নতুন অ্যাম্বুলেন্স"}</h2>
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-1 text-sm text-gray-500 hover:bg-gray-100">বন্ধ করুন</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="label">অ্যাম্বুলেন্স / প্রতিষ্ঠানের নাম *</span><input className="field" required maxLength={80} value={f.providerName} onChange={(e) => set("providerName", e.target.value)} /></label>
          <label className="block"><span className="label">চালকের নাম</span><input className="field" maxLength={60} value={f.driverName} onChange={(e) => set("driverName", e.target.value)} /></label>
          <label className="block"><span className="label">মোবাইল নম্বর *</span><input className="field" required inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="01XXXXXXXXX" /></label>
          <label className="block"><span className="label">দ্বিতীয় নম্বর</span><input className="field" inputMode="tel" value={f.phone2} onChange={(e) => set("phone2", e.target.value)} /></label>
          <label className="block"><span className="label">ধরন</span><select className="field" value={f.type} onChange={(e) => set("type", e.target.value)}>{Object.entries(AMBULANCE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <div className="hidden sm:block" />
          <LocationSelect value={loc} onChange={setLoc} />
        </div>
        <label className="block"><span className="label">ঠিকানা / স্ট্যান্ড</span><input className="field" maxLength={200} value={f.address} onChange={(e) => set("address", e.target.value)} /></label>
        <label className="block"><span className="label">নোট</span><input className="field" maxLength={300} value={f.note} onChange={(e) => set("note", e.target.value)} placeholder="যেমন: ভাড়া আলোচনা সাপেক্ষে" /></label>
        <div className="flex flex-wrap gap-5 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.available24h} onChange={(e) => set("available24h", e.target.checked)} /> ২৪ ঘণ্টা সেবা</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> সাইটে দৃশ্যমান</label>
        </div>
        {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <button className="btn w-full" disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />} {row ? "আপডেট করুন" : "যোগ করুন"}</button>
      </form>
    </div>
  );
}
