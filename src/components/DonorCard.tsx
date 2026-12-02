"use client";

import Link from "next/link";
import { MapPin, MessageCircle, MessageSquare, Phone } from "lucide-react";
import { formatDate, isEligible, nextEligibleDate, PublicDonor, waLink } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { LockedPhone, useAwaitingApproval } from "@/components/LockedPhone";

export default function DonorCard({ d }: { d: PublicDonor }) {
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
