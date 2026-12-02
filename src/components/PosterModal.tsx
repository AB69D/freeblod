"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Loader2, Share2, X } from "lucide-react";
import { useT } from "@/lib/i18n";

/** বানানো ছবি দেখায়, ডাউনলোড ও (ফোনে) সরাসরি শেয়ার করা যায়। */
export function PosterModal({ make, fileName, onClose }: { make: () => Promise<HTMLCanvasElement>; fileName: string; onClose: () => void }) {
  const { t } = useT();
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    make()
      .then((canvas) => {
        if (!live) return;
        setUrl(canvas.toDataURL("image/png"));
        canvas.toBlob((b) => {
          if (live && b) setFile(new File([b], fileName, { type: "image/png" }));
        });
      })
      .catch(() => live && setError(true));
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      live = false;
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = overflow;
    };
    // একবারই আঁকা হয়
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canShare = Boolean(file && typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] }));

  // কার্ডের hover/animation-এর ভেতরে popup আটকে না যায়, তাই body-তে বসানো হয়
  return createPortal(
    <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/75 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="rise w-full max-w-sm rounded-2xl bg-white p-3 shadow-2xl [animation-duration:0.35s]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex justify-end">
          <button type="button" autoFocus onClick={onClose} aria-label={t("বন্ধ করুন")} className="rounded-full p-1.5 hover:bg-gray-100"><X size={20} /></button>
        </div>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={t("শেয়ার করার ছবি")} className="mx-auto max-h-[65vh] w-auto rounded-xl" />
        ) : (
          <div className="grid h-64 place-items-center text-gray-400">{error ? t("সমস্যা হয়েছে") : <Loader2 className="animate-spin" />}</div>
        )}
        {url && (
          <div className="mt-3 flex gap-2">
            <a href={url} download={fileName} className="btn flex-1"><Download size={16} /> {t("ডাউনলোড")}</a>
            {canShare && (
              <button type="button" className="btn-outline flex-1" onClick={() => navigator.share({ files: [file!] }).catch(() => {})}>
                <Share2 size={16} /> {t("শেয়ার")}
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
