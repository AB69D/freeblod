"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Clock, Lock } from "lucide-react";
import { useT } from "@/lib/i18n";

let cache: { at: number; status: Promise<string> } | null = null;

/** লগইন করা ডোনার অনুমোদনের অপেক্ষায় আছেন কি না। অনেক কার্ড থাকলেও অনুরোধ একবারই যায়। */
export function useAwaitingApproval(enabled = true): boolean {
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    if (!cache || Date.now() - cache.at > 5000) {
      cache = {
        at: Date.now(),
        status: fetch("/api/donor/me")
          .then((r) => r.json())
          .then((d) => String(d.donor?.status ?? ""))
          .catch(() => ""),
      };
    }
    cache.status.then((s) => live && setPending(s === "pending"));
    return () => {
      live = false;
    };
  }, [enabled]);
  return pending;
}

/** আড়াল করা নম্বরের জায়গায় বোতাম: অচেনা দর্শক যুক্ত হতে পারেন, অপেক্ষায় থাকা ডোনার কারণ দেখেন। */
export function LockedPhone({ phone, className }: { phone: string; className: string }) {
  const { t } = useT();
  const pending = useAwaitingApproval();
  return pending ? (
    <Link href="/account" className={className}>
      <Clock size={15} /> {phone} · {t("অ্যাডমিন অনুমোদনের পর নম্বর দেখা যাবে")}
    </Link>
  ) : (
    <Link href="/login?tab=join" className={className}>
      <Lock size={15} /> {phone} · {t("নম্বর দেখতে ডোনার হিসেবে রেজিস্টার করুন")}
    </Link>
  );
}
