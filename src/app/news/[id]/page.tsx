"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { ShareButton } from "@/components/ui";
import { useNewsDate } from "@/components/ui";
import type { NewsItem } from "@/lib/utils";
import { useT } from "@/lib/i18n";

export default function NewsDetail() {
  const { t } = useT();
  const fmt = useNewsDate();
  const { id } = useParams<{ id: string }>();
  const [item, setItem] = useState<NewsItem | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  useEffect(() => {
    fetch(`/api/news/${id}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) return setState("missing");
        const d = await r.json();
        setItem(d.item);
        setState("ok");
        document.title = `${d.item.title} — Free Blood Bank`;
      })
      .catch(() => setState("missing"));
  }, [id]);

  return (
    <article className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/news" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"><ArrowLeft size={16} /> {t("সব খবর")}</Link>
      {state === "loading" && <div className="h-64 animate-pulse rounded-xl bg-red-50" />}
      {state === "missing" && <p className="rounded-xl border border-dashed border-red-200 p-8 text-center text-gray-500">{t("খবরটি পাওয়া যায়নি।")}</p>}
      {state === "ok" && item && (
        <>
          <h1 className="text-2xl font-bold leading-snug text-gray-900 md:text-3xl">{item.title}</h1>
          <p className="mt-2 text-sm text-gray-400">{fmt(item.publishedAt)}</p>
          {item.hasImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/news/${item.id}/image?v=${new Date(item.updatedAt).getTime()}`} alt={item.title} className="mt-5 max-h-[420px] w-full rounded-2xl object-cover" />
          )}
          <div className="mt-5 whitespace-pre-line break-words text-base leading-relaxed text-gray-800">{item.body}</div>
          <div className="mt-6"><ShareButton text={item.title} path={`/news/${item.id}`} /></div>
        </>
      )}
    </article>
  );
}
