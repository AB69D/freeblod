"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { LocationSelect, Loc } from "@/components/ui";
import { api } from "@/components/admin/api";
import { Donor } from "@/lib/utils";

function Row({ d, onSaved }: { d: Donor; onSaved: () => void }) {
  const [loc, setLoc] = useState<Loc>({ division: d.division, district: d.district, upazila: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await api("/api/admin/donors", "PATCH", { id: d.id, action: "set_area", ...loc });
    setBusy(false);
    if (!r.ok) return setError(r.data.error || "ব্যর্থ হয়েছে");
    onSaved();
  }

  return (
    <li className="rounded-xl border border-gray-200 p-3">
      <p className="text-sm font-semibold text-gray-900">
        {d.name} <span className="text-brand">{d.bloodGroup}</span> · <a href={`tel:${d.phone}`} className="underline">{d.phone}</a>
      </p>
      <p className="mb-2 text-xs text-gray-500">
        এখন লেখা আছে: <b>{d.upazila || "(ফাঁকা)"}</b>, {d.district}
        {d.address ? ` · ঠিকানা: ${d.address}` : ""}
      </p>
      <form onSubmit={save} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <LocationSelect value={loc} onChange={setLoc} />
        <button className="btn" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} সংরক্ষণ
        </button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </li>
  );
}

/** যেসব ডোনারের থানা তালিকার সঙ্গে মেলে না, সেগুলো অ্যাডমিন এখান থেকে ঠিক করবেন। */
export default function ThanaFixPanel({ rows, onSaved }: { rows: Donor[]; onSaved: () => void }) {
  if (!rows.length) return <p className="py-8 text-center text-sm text-gray-500">সব ডোনারের থানা ঠিক আছে।</p>;
  return (
    <>
      <p className="mb-3 text-sm text-gray-600">
        {rows.length} জন ডোনারের থানা ঠিক নেই, তাই তারা থানাভিত্তিক খোঁজ ও ম্যাপে আসছেন না। ফোন করে জেনে সঠিক থানা দিন।
      </p>
      <ul className="space-y-3">
        {rows.map((d) => <Row key={d.id} d={d} onSaved={onSaved} />)}
      </ul>
    </>
  );
}
