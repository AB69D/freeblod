"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { THANA_COORDS } from "@/data/thana-coords";
import type { MapArea } from "@/app/api/map/route";
import { useMapData } from "@/components/useMapData";
import { useT } from "@/lib/i18n";

// বাংলাদেশের সীমা (ডিগ্রি)। KX: এই অক্ষাংশে দ্রাঘিমার দূরত্ব ছোট হয়।
const W = 88.0, E = 92.72, S = 20.65, N = 26.68, KX = 0.916;
const RATIO = ((E - W) * KX) / (N - S);

type Spot = { x: number; y: number; weight: number; phase: number; area: MapArea };

/** লাল-গোলাপি আলোর ছাপ একবার এঁকে রাখা হয়, প্রতি ফ্রেমে শুধু বসানো হয় (দ্রুত)। */
function glowSprite() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,235,235,1)");
  grad.addColorStop(0.16, "rgba(255,70,95,0.95)");
  grad.addColorStop(0.45, "rgba(214,16,50,0.32)");
  grad.addColorStop(1, "rgba(200,16,46,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return c;
}

/** অন্ধকারে বিন্দু দিয়ে বাংলাদেশ; যে থানায় ডোনার বেশি, সেখানে আলো বেশি ও স্পন্দিত। */
export function LiveMapHero() {
  const { t, loc } = useT();
  const areas = useMapData();
  const canvas = useRef<HTMLCanvasElement>(null);
  const spots = useRef<Spot[]>([]);
  const [dots, setDots] = useState<[number, number][]>([]);
  const [tip, setTip] = useState<Spot | null>(null);

  useEffect(() => {
    fetch("/geo/bd-dots.json")
      .then((r) => r.json())
      .then(setDots)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const base = document.createElement("canvas");
    const sprite = glowSprite();
    let width = 0, height = 0, scale = 1, frame = 0, last = 0, visible = true;

    const layout = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = el.clientWidth;
      height = el.clientHeight;
      if (!width || !height) return;
      el.width = base.width = Math.round(width * dpr);
      el.height = base.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const h = Math.min(height - 16, (width - 16) / RATIO);
      const w = h * RATIO;
      const ox = (width - w) / 2, oy = (height - h) / 2;
      scale = h / 520;
      const px = (lng: number) => ox + ((lng - W) / (E - W)) * w;
      const py = (lat: number) => oy + ((N - lat) / (N - S)) * h;

      // স্থির বিন্দুগুলো আলাদা layer-এ একবারই
      const b = base.getContext("2d")!;
      b.setTransform(dpr, 0, 0, dpr, 0, 0);
      b.clearRect(0, 0, width, height);
      b.fillStyle = "rgba(137,170,230,0.42)";
      const r = Math.max(0.8, 1.5 * scale);
      for (const [lng, lat] of dots) {
        b.beginPath();
        b.arc(px(lng), py(lat), r, 0, Math.PI * 2);
        b.fill();
      }

      const max = Math.max(1, ...(areas ?? []).map((a) => a.total));
      spots.current = (areas ?? [])
        .filter((a) => THANA_COORDS[a.key])
        .sort((a, b) => a.total - b.total)
        .map((area, i) => {
          const [lat, lng] = THANA_COORDS[area.key];
          return { x: px(lng), y: py(lat), weight: Math.sqrt(area.total / max), phase: (i * 2.399) % (Math.PI * 2), area };
        });
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(base, 0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      const s = now / 1000;
      for (const p of spots.current) {
        const pulse = still ? 1 : 0.82 + 0.18 * Math.sin(s * (1.2 + p.weight * 1.6) + p.phase);
        const size = (14 + 46 * p.weight) * scale * pulse;
        ctx.globalAlpha = 0.55 + 0.45 * p.weight * pulse;
        ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
      }
      // সবচেয়ে বেশি ডোনারের থানাগুলো থেকে ঢেউ
      if (!still) {
        spots.current.slice(-6).forEach((p, i) => {
          const k = (s * 0.42 + i / 6) % 1;
          ctx.globalAlpha = (1 - k) * 0.55;
          ctx.strokeStyle = "#ff6b81";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4 + k * 38 * scale, 0, Math.PI * 2);
          ctx.stroke();
        });
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    // ~৩০ ফ্রেম/সেকেন্ড; স্ক্রিনের বাইরে বা ট্যাব লুকানো থাকলে থেমে থাকে (ব্যাটারি বাঁচে)
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < 33) return;
      last = now;
      draw(now);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      if (still) draw(0);
      else if (visible && !document.hidden) frame = requestAnimationFrame(loop);
    };
    const onVisibility = () => start();
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      start();
    });
    const ro = new ResizeObserver(() => {
      layout();
      draw(performance.now());
    });
    layout();
    draw(performance.now());
    io.observe(el);
    ro.observe(el);
    document.addEventListener("visibilitychange", onVisibility);
    start();
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [dots, areas]);

  function pick(e: React.PointerEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    let best: Spot | null = null, bd = 22;
    for (const p of spots.current) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) [best, bd] = [p, d];
    }
    setTip(best);
  }

  return (
    <div className="relative h-[430px] w-full md:h-[580px]" onPointerLeave={(e) => e.pointerType === "mouse" && setTip(null)}>
      <canvas
        ref={canvas}
        className={`absolute inset-0 h-full w-full ${tip ? "cursor-pointer" : ""}`}
        role="img"
        aria-label={t("বাংলাদেশের মানচিত্রে থানাভিত্তিক ডোনার। বিস্তারিত তালিকা ম্যাপ পেজে।")}
        onPointerMove={pick}
        onPointerDown={pick}
      />
      {tip && (
        <div className="absolute z-10 -translate-x-1/2 -translate-y-full pb-3" style={{ left: tip.x, top: tip.y }}>
          <Link
            href={`/dashboard?${new URLSearchParams({ tab: "search", division: tip.area.division, district: tip.area.district, upazila: tip.area.thana })}`}
            className="rise block whitespace-nowrap rounded-xl bg-white px-4 py-2 text-center text-gray-900 shadow-2xl [animation-duration:0.2s]"
          >
            <span className="block text-sm font-bold">{tip.area.thana}, {loc(tip.area.district)}</span>
            <span className="block text-xs text-brand">{t("{n} জন ডোনার", { n: tip.area.total })} →</span>
          </Link>
        </div>
      )}
    </div>
  );
}
