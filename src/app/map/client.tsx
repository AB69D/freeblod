"use client";

import { ThanaMap } from "@/components/ThanaMap";
import { useT } from "@/lib/i18n";

export function MapPageClient() {
  const { t } = useT();
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 pb-24 md:pb-6">
      <h1 className="mb-1 text-2xl font-bold text-gray-900">🗺️ {t("থানাভিত্তিক ডোনার ম্যাপ")}</h1>
      <p className="mb-4 text-sm text-gray-500">{t("যে থানায় ডোনার যত বেশি, রং তত গাঢ়। থানায় ক্লিক করলে বিস্তারিত দেখবেন।")}</p>
      <ThanaMap />
    </div>
  );
}
