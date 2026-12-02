"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Radio, Search, UserPlus } from "lucide-react";
import { SearchPanel, DonorForm } from "@/components/Donors";
import { RequestTracker, AreaShortage } from "@/components/Requests";
import { useT } from "@/lib/i18n";

function Dashboard() {
  const { t } = useT();
  const router = useRouter();
  const sp = useSearchParams();
  const tab = sp.get("tab") === "register" ? "register" : sp.get("tab") === "requests" ? "requests" : "search";
  const bg = sp.get("bg") ?? "";
  // ম্যাপ থেকে এলে থানা আগে থেকেই বাছা থাকবে
  const loc = { division: sp.get("division") ?? "", district: sp.get("district") ?? "", upazila: sp.get("upazila") ?? "" };

  const tabCls = (active: boolean) =>
    `flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-3 text-xs font-semibold transition sm:gap-2 sm:px-4 sm:text-sm ${
      active ? "bg-brand text-white shadow" : "text-gray-600 hover:bg-brand-light hover:text-brand"
    }`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold text-gray-900">{t("ড্যাশবোর্ড")}</h1>
      <p className="mb-5 text-sm text-gray-500">{t("রক্তদাতা খুঁজুন অথবা নিজে ডোনার হিসেবে যুক্ত হোন।")}</p>

      <div className="mb-6 flex gap-2 rounded-xl bg-red-50 p-1.5">
        <Link href="/dashboard?tab=search" className={tabCls(tab === "search")}>
          <Search size={16} /> {t("রক্ত খুঁজুন")}
        </Link>
        <Link href="/dashboard?tab=register" className={tabCls(tab === "register")}>
          <UserPlus size={16} /> {t("ডোনার রেজিস্টার")}
        </Link>
        <Link href="/dashboard?tab=requests" className={tabCls(tab === "requests")}>
          <Radio size={16} /> {t("আমার অনুরোধ")}
        </Link>
      </div>

      {tab === "search" ? (
        <>
          <AreaShortage />
          <SearchPanel key={`${bg}|${loc.district}|${loc.upazila}`} initialBg={bg} initialLoc={loc} />
        </>
      ) : tab === "requests" ? (
        <RequestTracker />
      ) : (
        <div className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="mb-1 text-lg font-semibold text-brand">{t("ডোনার হিসেবে নিবন্ধন করুন")}</h2>
          <p className="mb-4 text-sm text-gray-500">
            {t("নিবন্ধিত ও অনুমোদিত ডোনাররা অন্য ডোনারদের ফোন নম্বর দেখতে পারবেন।")}{" "}
            <Link href="/login" className="text-brand underline">{t("আগেই নিবন্ধন করেছেন? লগইন করুন")}</Link>
          </p>
          <DonorForm mode="register" onSuccess={() => setTimeout(() => router.push("/account"), 1200)} />
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-gray-500">...</div>}>
      <Dashboard />
    </Suspense>
  );
}
