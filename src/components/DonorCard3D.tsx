"use client";

import { useState } from "react";
import { Droplet, ImageDown, RotateCw } from "lucide-react";
import { PosterModal } from "@/components/PosterModal";
import { drawDonorCard } from "@/lib/poster";
import { recipientsFor } from "@/lib/utils";
import { useT } from "@/lib/i18n";

type Props = { name: string; bloodGroup: string; upazila: string; district: string };

/** আঙুল/মাউস নাড়ালে হেলে, চাপ দিলে উল্টে যায় এমন ডোনার কার্ড। ছবি হিসেবে শেয়ার করা যায় (ফোন নম্বর ছাড়া)। */
export function DonorCard3D({ name, bloodGroup, upazila, district }: Props) {
  const { t, loc } = useT();
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [flipped, setFlipped] = useState(false);
  const [poster, setPoster] = useState(false);
  const area = `${upazila}, ${loc(district)}`;
  const helps = recipientsFor(bloodGroup).join("  ");

  function move(e: React.PointerEvent<HTMLButtonElement>) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const b = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - b.left) / b.width - 0.5;
    const py = (e.clientY - b.top) / b.height - 0.5;
    setTilt({ x: -py * 16, y: px * 20 });
  }

  const face = "absolute inset-0 flex flex-col justify-between overflow-hidden rounded-3xl p-5 text-left text-white shadow-2xl shadow-brand/40 [backface-visibility:hidden]";

  return (
    <section className="rounded-2xl border border-red-100 bg-gradient-to-br from-white to-brand-light p-5 shadow-sm">
      <h2 className="font-semibold text-gray-900">{t("আপনার ডোনার কার্ড")}</h2>
      <div className="mx-auto mt-4 w-full max-w-sm [perspective:1000px]">
        <button
          type="button"
          aria-label={t("কার্ড ঘুরিয়ে দেখুন")}
          aria-pressed={flipped}
          onClick={() => setFlipped((f) => !f)}
          onPointerMove={move}
          onPointerLeave={() => setTilt({ x: 0, y: 0 })}
          className="relative block aspect-[1.6] w-full transition-transform duration-300 ease-out [transform-style:preserve-3d]"
          style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y + (flipped ? 180 : 0)}deg)` }}
        >
          <span className={`${face} bg-gradient-to-br from-brand via-brand-dark to-[#3b0611]`}>
            <span className="card-shine pointer-events-none absolute inset-0" aria-hidden />
            <span className="flex items-start justify-between">
              <span>
                <span className="block text-xs tracking-widest text-red-100">FREE BLOOD BANK</span>
                <span className="block text-lg font-bold">{t("আমি রক্তদাতা")}</span>
              </span>
              <span className="grid h-16 w-16 place-items-center rounded-full bg-white text-2xl font-black text-brand">{bloodGroup}</span>
            </span>
            <span>
              <span className="block truncate text-2xl font-extrabold">{name}</span>
              <span className="block truncate text-sm text-red-100">{area}</span>
            </span>
          </span>
          <span className={`${face} items-center !justify-center bg-gradient-to-br from-navy to-navy-deep text-center [transform:rotateY(180deg)]`}>
            <Droplet size={34} className="text-brand" fill="currentColor" aria-hidden />
            <span className="mt-2 block text-sm text-blue-100">{t("যাদের রক্ত দিতে পারি")}</span>
            <span className="mt-1 block text-2xl font-extrabold">{helps}</span>
          </span>
        </button>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => setFlipped((f) => !f)} className="btn-outline"><RotateCw size={16} /> {t("ঘুরিয়ে দেখুন")}</button>
        <button type="button" onClick={() => setPoster(true)} className="btn"><ImageDown size={16} /> {t("ছবি বানিয়ে শেয়ার করুন")}</button>
      </div>
      {poster && (
        <PosterModal
          fileName="donor-card.png"
          onClose={() => setPoster(false)}
          make={() => drawDonorCard({ title: t("আমি রক্তদাতা"), name, bloodGroup, area, line: t("প্রয়োজনে পাশে আছি। আপনিও ডোনার হোন।"), site: window.location.host })}
        />
      )}
    </section>
  );
}
