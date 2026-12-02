"use client";

import { useEffect } from "react";
import { recoverFromStale } from "@/components/Shell";
import { useT } from "@/lib/i18n";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useT();
  useEffect(() => {
    // পুরোনো ক্যাশ/নতুন ডিপ্লয় মিসম্যাচ হলে নিজে থেকে ঠিক করে নেয়
    recoverFromStale();
  }, [error]);
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="mb-2 text-2xl font-bold text-gray-900">{t("কিছু একটা সমস্যা হয়েছে")}</h1>
      <p className="mb-6 text-gray-500">{t("অনুগ্রহ করে আবার চেষ্টা করুন।")}</p>
      <div className="flex justify-center gap-3">
        <button onClick={reset} className="btn">{t("আবার চেষ্টা করুন")}</button>
        <button onClick={() => recoverFromStale(true)} className="btn-outline">Reload</button>
      </div>
    </div>
  );
}
