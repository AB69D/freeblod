"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import DonorCard from "@/components/DonorCard";
import { useT } from "@/lib/i18n";
import type { PublicDonor } from "@/lib/utils";

type State = { bloodGroup?: string | null; division?: string; district?: string; upazila?: string; date?: string };
type Msg = { role: "user" | "ai"; text: string; donors?: PublicDonor[]; noResult?: boolean };

const EXAMPLES = ["উত্তরা A+ রক্ত লাগবে আজ", "মিরপুরে O- রক্ত দরকার কাল", "Sylhet B+ blood lagbe"];

export default function AiChat() {
  const { t } = useT();
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: "ai", text: "আসসালামু আলাইকুম! কোন গ্রুপের রক্ত, কোন এলাকায় আর কবে লাগবে — লিখে দিন। আমি এভেইলেবল ডোনারদের তালিকা বের করে দেব।" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [prev, setPrev] = useState<State>({});
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, busy]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    setMsgs((m) => [...m, { role: "user", text: message }]);
    setBusy(true);
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, prev }),
        signal: AbortSignal.timeout(25000),
      });
      const d = await r.json().catch(() => null);
      if (!d) throw new Error("সার্ভার সাড়া দিতে দেরি করছে, আবার চেষ্টা করুন।");
      if (!r.ok) throw new Error(d.error || "ত্রুটি");
      if (d.state) setPrev(d.state);
      setMsgs((m) => [...m, { role: "ai", text: String(d.reply ?? ""), donors: Array.isArray(d.donors) ? d.donors : [], noResult: Boolean(d.noResult) }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "ai", text: e instanceof Error && e.message ? e.message : "কিছু একটা সমস্যা হয়েছে, আবার চেষ্টা করুন।" }]);
    } finally {
      setBusy(false);
    }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); send(input); };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-9rem)] max-w-2xl flex-col px-3 pt-4 md:min-h-[70vh]">
      <div className="mb-3 flex items-center gap-2 rounded-xl bg-navy px-4 py-3 text-white">
        <Sparkles size={20} aria-hidden />
        <div>
          <h1 className="text-base font-bold leading-tight">{t("এআই সহায়ক")}</h1>
          <p className="text-xs text-blue-100">{t("এলাকা + রক্তের গ্রুপ লিখুন, এভেইলেবল ডোনার পেয়ে যান")}</p>
        </div>
      </div>

      <div className="flex-1 space-y-3 pb-3">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div className={`max-w-[92%] space-y-3 ${m.role === "user" ? "rounded-2xl rounded-br-sm bg-navy px-4 py-2.5 text-white" : "w-full"}`}>
              {m.role === "user" ? (
                <p className="text-sm">{m.text}</p>
              ) : (
                <>
                  <p className="rounded-2xl rounded-bl-sm bg-gray-100 px-4 py-2.5 text-sm text-gray-800">{m.text}</p>
                  {m.donors?.map((d) => <DonorCard key={d.id} d={d} />)}
                  {m.noResult && <Link href="/requests" className="btn w-full">{t("রক্তের অনুরোধ দিন")}</Link>}
                </>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-sm text-gray-500"><Loader2 size={16} className="animate-spin" /> {t("খুঁজছি…")}</div>
        )}
        {msgs.length === 1 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {EXAMPLES.map((x) => (
              <button key={x} type="button" onClick={() => send(x)} className="rounded-full border border-navy/30 bg-navy-light px-3 py-1.5 text-xs font-medium text-navy hover:bg-navy hover:text-white">{x}</button>
            ))}
          </div>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="sticky bottom-[4.25rem] z-30 -mx-3 flex gap-2 border-t border-gray-200 bg-white px-3 py-2 md:bottom-0">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={300}
          placeholder={t("যেমন: উত্তরা A+ রক্ত লাগবে আজ")}
          className="field flex-1"
          aria-label="Message"
        />
        <button type="submit" disabled={busy || !input.trim()} className="btn px-4" aria-label="Send"><Send size={18} /></button>
      </form>
    </div>
  );
}
