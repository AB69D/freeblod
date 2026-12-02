"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Ambulance as AmbIcon, Clock, Loader2, MapPin, Phone, Search } from "lucide-react";
import { Loc, LocationSelect } from "@/components/ui";
import { AMBULANCE_TYPES } from "@/lib/utils";

export type Amb = {
  id: number; providerName: string; driverName: string | null; phone: string; phone2: string | null; type: string;
  district: string; upazila: string; address: string | null; note: string | null; available24h: boolean;
};

// ───── Home page-এ হাইলাইট করা অ্যাম্বুলেন্স বক্স ─────
export function AmbulanceHighlight() {
  const [loc, setLoc] = useState<Loc>({ division: "", district: "", upazila: "" });
  const qs = new URLSearchParams();
  if (loc.division) qs.set("division", loc.division);
  if (loc.district) qs.set("district", loc.district);
  if (loc.upazila) qs.set("upazila", loc.upazila);
  return (
    <section className="mx-auto max-w-6xl px-4 pt-10">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-red-700 via-brand to-red-600 p-5 text-white shadow-lg ring-4 ring-red-200 md:p-8">
        <span className="absolute -right-6 -top-6 text-[9rem] opacity-10" aria-hidden>🚑</span>
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
          <div className="md:w-5/12">
            <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold text-brand"><span className="h-2 w-2 animate-pulse rounded-full bg-brand" /> জরুরি সেবা</span>
            <h2 className="flex items-center gap-2 text-2xl font-bold md:text-3xl"><AmbIcon size={30} aria-hidden /> অ্যাম্বুলেন্স খুঁজুন</h2>
            <p className="mt-1 text-sm text-red-100">জেলা বাছুন — জেলার সব অ্যাম্বুলেন্স দেখাবে। উপজেলা বাছলে শুধু ঐ উপজেলার।</p>
          </div>
          <div className="rounded-2xl bg-white p-3 text-gray-900 md:w-7/12">
            <div className="grid gap-2 sm:grid-cols-3"><LocationSelect value={loc} onChange={setLoc} allLabel="সব" /></div>
            <Link href={`/ambulance${qs.toString() ? `?${qs}` : ""}`} className="btn mt-3 w-full justify-center py-3 text-base"><Search size={18} /> অ্যাম্বুলেন্স দেখুন</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

// ───── /ambulance পেজের লিস্ট ─────
export function AmbulanceList({ initial }: { initial: Loc }) {
  const [loc, setLoc] = useState<Loc>(initial);
  const [rows, setRows] = useState<Amb[] | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async (l: Loc) => {
    setRows(null); setErr("");
    const qs = new URLSearchParams();
    if (l.division) qs.set("division", l.division);
    if (l.district) qs.set("district", l.district);
    if (l.upazila) qs.set("upazila", l.upazila);
    try {
      const r = await fetch(`/api/settings?r=ambulances&${qs}`, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setRows(d.ambulances);
    } catch (e) {
      setErr(e instanceof Error && e.message ? e.message : "লোড করা যায়নি");
      setRows([]);
    }
  }, []);
  useEffect(() => { load(initial); }, [load, initial]);

  const where = loc.upazila ? `${loc.upazila}, ${loc.district}` : loc.district || loc.division || "সারা বাংলাদেশ";
  return (
    <div className="space-y-5">
      <form className="grid gap-3 rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); load(loc); }}>
        <LocationSelect value={loc} onChange={setLoc} allLabel="সব" />
        <button className="btn self-end"><Search size={16} /> খুঁজুন</button>
      </form>
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {rows === null ? <div className="grid place-items-center py-12 text-gray-400"><Loader2 className="animate-spin" /></div> : (
        <>
          <p className="text-sm text-gray-600">{where} — <b>{rows.length}</b> টি অ্যাম্বুলেন্স পাওয়া গেছে</p>
          {rows.length === 0 && <p className="rounded-2xl border border-dashed border-red-200 p-8 text-center text-gray-500">এই এলাকায় এখনো কোনো অ্যাম্বুলেন্স যোগ করা হয়নি। জেলা পর্যায়ে খুঁজে দেখুন।</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {rows.map((a) => (
              <div key={a.id} className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-gray-900">{a.providerName}</h3>
                    {a.driverName && <p className="text-sm text-gray-500">চালক: {a.driverName}</p>}
                  </div>
                  <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-brand">{AMBULANCE_TYPES[a.type] ?? a.type}</span>
                </div>
                <p className="mt-1 flex items-center gap-1 text-sm text-gray-600"><MapPin size={14} aria-hidden /> {a.upazila}, {a.district}{a.address ? ` — ${a.address}` : ""}</p>
                {a.available24h && <p className="mt-1 flex items-center gap-1 text-xs font-medium text-green-700"><Clock size={13} aria-hidden /> ২৪ ঘণ্টা সেবা</p>}
                {a.note && <p className="mt-1 text-xs text-gray-500">{a.note}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={`tel:${a.phone}`} className="btn px-4 py-2 text-sm"><Phone size={15} /> {a.phone}</a>
                  {a.phone2 && <a href={`tel:${a.phone2}`} className="btn-outline px-4 py-2 text-sm"><Phone size={15} /> {a.phone2}</a>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ───── /ambulance পেজের ক্লায়েন্ট র‍্যাপার (URL থেকে জেলা/উপজেলা পড়ে) ─────
export function AmbulancePageClient() {
  const sp = useSearchParams();
  const initial = useMemo(() => ({ division: sp.get("division") ?? "", district: sp.get("district") ?? "", upazila: sp.get("upazila") ?? "" }), [sp]);
  return <AmbulanceList initial={initial} />;
}
