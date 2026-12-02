"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Newspaper } from "lucide-react";
import { NewsCard } from "@/components/ui";
import { NEWS_PAGE, NewsItem } from "@/lib/utils";
import { useT } from "@/lib/i18n";

export default function NewsPage() {
  const { t } = useT();
  const [items, setItems] = useState<NewsItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (p: number) => {
    setBusy(true);
    try {
      const d = await (await fetch(`/api/news?limit=${NEWS_PAGE}&page=${p}`, { cache: "no-store" })).json();
      setItems((cur) => (p === 1 ? d.news ?? [] : [...(cur ?? []), ...(d.news ?? [])]));
      setTotal(d.total ?? 0);
      setPage(p);
    } catch {
      setItems((cur) => cur ?? []);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => { load(1); }, [load]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold text-gray-900"><Newspaper className="text-brand" /> {t("খবর")}</h1>
      <p className="mb-5 text-sm text-gray-500">{t("রক্তদান ও স্বাস্থ্য বিষয়ক সর্বশেষ খবর ও ঘোষণা।")}</p>
      {items === null ? (
        <div className="grid gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-red-50" />)}</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-red-200 p-8 text-center text-gray-500">{t("এখনো কোনো খবর প্রকাশিত হয়নি।")}</div>
      ) : (
        <>
          <div className="grid gap-3">{items.map((n) => <NewsCard key={n.id} n={n} />)}</div>
          {items.length < total && (
            <button onClick={() => load(page + 1)} disabled={busy} className="btn-outline mx-auto mt-6 flex">
              {busy && <Loader2 size={16} className="animate-spin" />} {t("আরও খবর")}
            </button>
          )}
        </>
      )}
    </div>
  );
}
