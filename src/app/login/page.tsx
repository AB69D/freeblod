"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PhoneOtp } from "@/components/ui";
import { QuickJoin } from "@/components/Donors";
import { useT } from "@/lib/i18n";

function LoginInner() {
  const { t } = useT();
  const router = useRouter();
  const join = useSearchParams().get("tab") === "join";
  const tab = (active: boolean) =>
    `flex-1 rounded-lg px-3 py-2.5 text-center text-sm font-semibold transition ${active ? "bg-brand text-white shadow" : "text-gray-600 hover:bg-brand-light hover:text-brand"}`;
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-2xl border border-red-100 bg-white p-6 shadow-sm">
        <div className="mb-5 flex gap-2 rounded-xl bg-red-50 p-1.5">
          <Link href="/login?tab=join" replace className={tab(join)}>{t("নতুন ডোনার হোন")}</Link>
          <Link href="/login" replace className={tab(!join)}>{t("ডোনার লগইন")}</Link>
        </div>
        {join ? (
          <>
            <h1 className="text-xl font-bold text-gray-900">{t("ডোনার হিসেবে যুক্ত হোন")}</h1>
            <p className="mb-5 mt-1 text-sm text-gray-500">{t("নাম, মোবাইল, রক্তের গ্রুপ ও এলাকা দিন। অ্যাডমিন অনুমোদনের পর ফোন নম্বর, কল, WhatsApp ও SMS পাবেন।")}</p>
            <QuickJoin />
            <p className="mt-5 text-sm text-gray-600">
              {t("আগেই নিবন্ধন করেছেন?")}{" "}
              <Link href="/login" replace className="font-semibold text-brand underline">{t("লগইন")}</Link>
            </p>
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold text-gray-900">{t("ডোনার লগইন")}</h1>
            <p className="mb-5 mt-1 text-sm text-gray-500">{t("আপনার রেজিস্টার করা মোবাইল নম্বরে OTP পাঠানো হবে।")}</p>
            <PhoneOtp purpose="login" onVerified={() => { window.location.href = "/account"; }} />
            <p className="mt-5 text-sm text-gray-600">
              {t("এখনো ডোনার নন?")}{" "}
              <Link href="/login?tab=join" replace className="font-semibold text-brand underline">{t("ডোনার হোন")}</Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-gray-500">...</div>}>
      <LoginInner />
    </Suspense>
  );
}
