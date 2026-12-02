"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, Loader2, LogOut, Trash2 } from "lucide-react";
import { DonorForm, DonorFormInitial } from "@/components/Donors";
import { ThanaGate } from "@/components/ThanaGate";
import { DonorCard3D } from "@/components/DonorCard3D";
import { isValidLocation } from "@/data/locations";
import { RequestCard } from "@/components/Requests";
import { SmartInbox } from "@/components/SmartInbox";
import { BloodRequest, formatDate, nextEligibleDate } from "@/lib/utils";
import { useT } from "@/lib/i18n";

type Me = DonorFormInitial & { available: boolean; status: "pending" | "approved" | "rejected" };

export default function AccountPage() {
  const { t } = useT();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const r = await fetch("/api/donor/me");
    const d = await r.json();
    if (!d.loggedIn) return router.replace("/login");
    setMe(d.donor);
    setRequests(d.requests ?? []);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle() {
    if (!me) return;
    await fetch("/api/donor/me", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ available: !me.available }) });
    setMe({ ...me, available: !me.available });
  }

  async function logout() {
    await fetch("/api/donor/logout", { method: "POST" });
    window.location.href = "/";
  }

  async function remove() {
    if (!confirm(t("আপনার অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলবেন? এটি ফেরানো যাবে না।"))) return;
    await fetch("/api/donor/me", { method: "DELETE" });
    window.location.href = "/";
  }

  if (loading || !me) {
    return <div className="grid place-items-center py-24 text-gray-500"><Loader2 className="animate-spin" /></div>;
  }

  // থানা বাধ্যতামূলক: ঠিক না থাকলে আগে সেটাই দিতে হবে
  if (!isValidLocation(me.division, me.district, me.upazila)) {
    return <ThanaGate initial={{ division: me.division, district: me.district, upazila: "" }} onSaved={load} onLogout={logout} />;
  }

  const next = nextEligibleDate(me.lastDonationDate);
  const banner =
    me.status === "approved"
      ? { cls: "border-green-200 bg-green-50 text-green-800", icon: CheckCircle2, text: "আপনার প্রোফাইল অনুমোদিত। আপনি এখন ডোনারদের ফোন নম্বর দেখতে পারবেন।" }
      : me.status === "pending"
        ? { cls: "border-amber-200 bg-amber-50 text-amber-800", icon: Clock, text: "আপনি ডোনার হিসেবে যুক্ত হয়েছেন। অ্যাডমিন অনুমোদন দিলে ফোন নম্বর দেখতে পারবেন এবং সার্চ রেজাল্টে আপনার প্রোফাইল আসবে।" }
        : { cls: "border-red-200 bg-red-50 text-red-800", icon: AlertTriangle, text: "আপনার প্রোফাইল অনুমোদিত হয়নি। প্রয়োজনে অ্যাডমিনের সঙ্গে যোগাযোগ করুন।" };
  const Icon = banner.icon;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">{t("আমার অ্যাকাউন্ট")}</h1>
        <button onClick={logout} className="btn-outline px-3 py-2"><LogOut size={16} /> {t("লগআউট")}</button>
      </div>

      <p className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${banner.cls}`} role="status">
        <Icon size={18} className="mt-0.5 shrink-0" /> {t(banner.text)}
      </p>

      {me.status !== "rejected" && <DonorCard3D name={me.name ?? ""} bloodGroup={me.bloodGroup ?? ""} upazila={me.upazila ?? ""} district={me.district ?? ""} />}

      <section className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold text-gray-900">{t("এখন রক্ত দিতে পারবেন?")}</h2>
            <p className="text-sm text-gray-500">
              {me.hasChronicDisease || me.hasInfectiousDisease ? t("স্বাস্থ্য তথ্যের কারণে আপনি পাবলিক সার্চ ও ম্যাপে দেখা যাচ্ছেন না।") : me.available ? t("আপনি সার্চ রেজাল্টে দেখা যাচ্ছেন।") : t("আপনি সাময়িকভাবে সার্চ থেকে লুকানো আছেন।")}
            </p>
          </div>
          <button
            role="switch"
            aria-checked={me.available}
            aria-label={t("প্রাপ্যতা")}
            onClick={toggle}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${me.available ? "bg-brand" : "bg-gray-300"}`}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${me.available ? "left-[22px]" : "left-0.5"}`} />
          </button>
        </div>
        <p className={`mt-3 text-sm text-gray-600 ${me.hasChronicDisease || me.hasInfectiousDisease ? "hidden" : ""}`}>
          {next ? t("পরবর্তী রক্তদানের উপযুক্ত তারিখ: {d}", { d: formatDate(next) }) : t("আপনি এখন রক্ত দিতে পারবেন (শেষ রক্তদানের পর ৩ মাস পূর্ণ)।")}
        </p>
      </section>

      {me.status !== "rejected" && <SmartInbox />}

      {me.status !== "rejected" && (
        <section>
          <h2 className="mb-3 font-semibold text-gray-900">{t("আপনার এলাকার রক্তের অনুরোধ")}</h2>
          {requests.length === 0 ? (
            <p className="rounded-xl border border-dashed border-red-200 p-6 text-center text-sm text-gray-500">
              {t("এই মুহূর্তে আপনার জেলায় আপনার গ্রুপের জন্য কোনো অনুরোধ নেই।")}
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {requests.map((r) => <RequestCard key={r.id} r={r} />)}
            </div>
          )}
          <Link href="/requests" className="mt-3 inline-block text-sm text-brand underline">{t("সব অনুরোধ দেখুন")}</Link>
        </section>
      )}

      <section className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="mb-4 font-semibold text-brand">{t("প্রোফাইল সম্পাদনা")}</h2>
        <DonorForm mode="profile" initial={me} onSuccess={load} />
      </section>

      <section className="rounded-2xl border border-red-200 bg-red-50/40 p-4">
        <button onClick={remove} className="inline-flex items-center gap-2 text-sm font-semibold text-red-700 hover:underline">
          <Trash2 size={16} /> {t("আমার অ্যাকাউন্ট মুছে ফেলুন")}
        </button>
      </section>
    </div>
  );
}
