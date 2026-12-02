"use client";

import { useState } from "react";
import { Loader2, LogOut, MapPin } from "lucide-react";
import { LocationSelect, Loc } from "@/components/ui";
import { useT } from "@/lib/i18n";

/** লগইন করা ডোনারের থানা ঠিক না থাকলে অ্যাকাউন্টে ঢোকার আগে এটি পূরণ করতে হয়। */
export function ThanaGate({ initial, onSaved, onLogout }: { initial: Loc; onSaved: () => void; onLogout: () => void }) {
  const { t } = useT();
  const [loc, setLoc] = useState<Loc>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/donor/me", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ area: loc }) });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setError(t(d.error || "সমস্যা হয়েছে"));
        return;
      }
      onSaved();
    } catch {
      setError(t("সমস্যা হয়েছে"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <form onSubmit={save} className="space-y-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-6">
        <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900">
          <MapPin size={22} className="text-brand" /> {t("আপনার থানা নির্বাচন করুন")}
        </h1>
        <p className="text-sm text-gray-700">{t("চালিয়ে যেতে আপনার সঠিক থানা / উপজেলা দিতে হবে। এটি ছাড়া ম্যাপ ও এলাকাভিত্তিক খোঁজে আপনাকে পাওয়া যাবে না।")}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <LocationSelect value={loc} onChange={setLoc} />
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />} {t("থানা সংরক্ষণ করুন")}
          </button>
          <button type="button" onClick={onLogout} className="btn-outline">
            <LogOut size={16} /> {t("লগআউট")}
          </button>
        </div>
      </form>
    </div>
  );
}
