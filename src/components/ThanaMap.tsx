"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import type { MapArea } from "@/app/api/map/route";
import { APPROX_THANA_POINTS } from "@/data/thana-points";
import { BLOOD_GROUPS } from "@/lib/utils";
import { useT } from "@/lib/i18n";

// Google Maps-এর type আলাদা প্যাকেজ ছাড়া ব্যবহার করা হচ্ছে
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type G = any;
type Point = { lat: number; lng: number };

const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
/** এক রঙের ধাপ, হালকা → গাঢ় (ডোনার যত বেশি, তত গাঢ়) */
const RAMP = ["#f29aa5", "#e4606f", "#c8102e", "#971023", "#640a17"];
/** এই zoom থেকে ক্লাস্টারে সংখ্যা দেখায়; দূর থেকে শুধু বিন্দু (নাহলে একটার ওপর আরেকটা পড়ে) */
const NUMBER_ZOOM = 9;

/** বর্তমান সর্বোচ্চ সংখ্যা অনুযায়ী রঙের ধাপ। সবচেয়ে বেশি যেটায়, সেটা সবসময় সবচেয়ে গাঢ়। */
function makeScale(max: number) {
  const lows = [...new Set([1, ...[0.15, 0.3, 0.5, 0.75].map((f) => Math.max(1, Math.ceil(max * f)))])].sort((a, b) => a - b);
  const bins = lows.map((from, i) => ({
    from,
    to: i + 1 < lows.length ? lows[i + 1] - 1 : Math.max(from, max),
    color: RAMP[RAMP.length - lows.length + i],
  }));
  const color = (n: number) => [...bins].reverse().find((b) => n >= b.from)?.color ?? bins[0].color;
  return { bins, color };
}

let mapsLoading: Promise<void> | null = null;
function loadMaps(lang: string): Promise<void> {
  const w = window as unknown as { google?: G; __fbbMapsReady?: () => void };
  if (w.google?.maps?.Map) return Promise.resolve();
  mapsLoading ??= new Promise<void>((resolve, reject) => {
    w.__fbbMapsReady = () => resolve();
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAPS_KEY)}&v=weekly&loading=async&callback=__fbbMapsReady&language=${lang}&region=BD`;
    s.async = true;
    s.onerror = () => {
      mapsLoading = null;
      s.remove();
      reject(new Error("maps load failed"));
    };
    document.head.appendChild(s);
  });
  return mapsLoading;
}

export function ThanaMap() {
  const { t, lang } = useT();
  const [areas, setAreas] = useState<MapArea[] | null>(null);
  const [unassigned, setUnassigned] = useState(0);
  const [error, setError] = useState("");
  const [bg, setBg] = useState("");
  const [readyOnly, setReadyOnly] = useState(false);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState("");
  const [hover, setHover] = useState("");
  const [mapError, setMapError] = useState(MAPS_KEY ? "" : "Google Maps API key সেট করা নেই। নিচের তালিকা ব্যবহার করুন।");
  const [mapReady, setMapReady] = useState(false);
  const [zoom, setZoom] = useState(7);
  const [points, setPoints] = useState<Record<string, Point>>(APPROX_THANA_POINTS);

  const box = useRef<HTMLDivElement>(null);
  const map = useRef<G>(null);

  useEffect(() => {
    fetch("/api/map")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setAreas(d.areas);
        setUnassigned(d.unassigned);
      })
      .catch((e) => setError(e instanceof Error && e.message ? e.message : "সমস্যা হয়েছে"));
  }, []);

  /** বাছাই করা গ্রুপ/ফিল্টার অনুযায়ী প্রতি থানার সংখ্যা, বেশি থেকে কম */
  const ranked = useMemo(() => {
    const field = readyOnly ? "ready" : "total";
    return (areas ?? [])
      .map((a) => ({ ...a, n: bg ? (a.groups[bg]?.[field] ?? 0) : a[field] }))
      .filter((a) => a.n > 0)
      .sort((a, b) => b.n - a.n || a.thana.localeCompare(b.thana));
  }, [areas, bg, readyOnly]);

  const scale = useMemo(() => makeScale(ranked[0]?.n ?? 1), [ranked]);
  const counts = useMemo(() => new Map(ranked.map((a) => [a.key, a.n])), [ranked]);

  // ── ম্যাপ ও থানার সীমানা (একবার) ──
  useEffect(() => {
    if (!MAPS_KEY || !box.current) return;
    let dead = false;
    const w = window as unknown as { gm_authFailure?: () => void };
    const failed = "ম্যাপ লোড করা যায়নি। নিচের তালিকা ব্যবহার করুন।";
    w.gm_authFailure = () => setMapError(failed);

    (async () => {
      try {
        const [geo] = await Promise.all([fetch("/geo/bd-thana.geojson").then((r) => r.json()), loadMaps(lang)]);
        if (dead || !box.current) return;
        const g = (window as unknown as { google: G }).google.maps;
        const m = new g.Map(box.current, {
          center: { lat: 23.75, lng: 90.35 },
          zoom: 7,
          minZoom: 6,
          mapTypeControl: false,
          streetViewControl: false,
          clickableIcons: false,
          gestureHandling: "cooperative",
        });
        m.data.addGeoJson(geo);
        m.data.addListener("click", (e: G) => e.feature.getProperty("key") && setSelected(e.feature.getProperty("key")));
        m.data.addListener("mouseover", (e: G) => setHover(e.feature.getProperty("key") ?? ""));
        m.data.addListener("mouseout", () => setHover(""));
        m.addListener("zoom_changed", () => setZoom(m.getZoom()));
        const found: Record<string, Point> = { ...APPROX_THANA_POINTS };
        for (const f of geo.features) {
          const p = f.properties;
          if (p.key) found[p.key] = { lat: p.lat, lng: p.lng };
        }
        setPoints(found);
        map.current = m;
        setMapReady(true);
      } catch (e) {
        console.error("Thana map error:", e);
        if (!dead) setMapError(failed);
      }
    })();
    return () => {
      dead = true;
    };
    // ভাষা বদলালে Google Maps আবার লোড করা যায় না, তাই একবারই
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── থানার রং ──
  useEffect(() => {
    if (!mapReady) return;
    map.current.data.setStyle((f: G) => {
      const key = f.getProperty("key");
      const n = key ? counts.get(key) : undefined;
      const on = Boolean(key) && (key === selected || key === hover);
      return {
        fillColor: n ? scale.color(n) : "#9ca3af",
        fillOpacity: n ? 0.65 : 0.04,
        strokeColor: on ? "#0f2a52" : "#6b7280",
        strokeWeight: on ? 2.5 : 0.5,
        strokeOpacity: on ? 1 : 0.6,
        zIndex: on ? 2 : 1,
        cursor: key ? "pointer" : "default",
      };
    });
  }, [mapReady, counts, scale, selected, hover]);

  // ── থানা ক্লাস্টার (বৃত্ত + সংখ্যা) ──
  const showNumbers = zoom >= NUMBER_ZOOM;
  useEffect(() => {
    if (!mapReady) return;
    const g = (window as unknown as { google: G }).google.maps;
    const layers: G[] = [];
    for (const a of ranked) {
      const p = points[a.key];
      if (!p) continue;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "map-bubble";
      el.style.animationDelay = `${Math.min(layers.length * 8, 500)}ms`;
      const size = showNumbers ? Math.round(28 + 20 * Math.sqrt(a.n / ranked[0].n)) : 12;
      el.style.cssText += `;position:absolute;transform:translate(-50%,-50%);width:${size}px;height:${size}px;border-radius:9999px;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);cursor:pointer;padding:0;font:700 12px/1 system-ui;background:${scale.color(a.n)};color:${RAMP.indexOf(scale.color(a.n)) === 0 ? "#3b0710" : "#fff"};z-index:${a.n}`;
      el.textContent = showNumbers ? String(a.n) : "";
      el.title = `${a.thana}, ${a.district}: ${a.n}`;
      el.setAttribute("aria-label", el.title);
      el.addEventListener("click", () => setSelected(a.key));
      const layer = new g.OverlayView();
      layer.onAdd = () => {
        layer.getPanes().overlayMouseTarget.appendChild(el);
        g.OverlayView.preventMapHitsFrom(el);
      };
      layer.draw = () => {
        const px = layer.getProjection().fromLatLngToDivPixel(new g.LatLng(p.lat, p.lng));
        el.style.left = `${px.x}px`;
        el.style.top = `${px.y}px`;
      };
      layer.onRemove = () => el.remove();
      layer.setMap(map.current);
      layers.push(layer);
    }
    return () => layers.forEach((l) => l.setMap(null));
  }, [mapReady, ranked, scale, points, showNumbers]);

  function focus(key: string) {
    setSelected(key);
    const p = points[key];
    if (mapReady && p) {
      map.current.panTo(p);
      if (map.current.getZoom() < 11) map.current.setZoom(11);
    }
  }

  const s = q.trim().toLowerCase();
  const list = s ? ranked.filter((a) => `${a.thana} ${a.district}`.toLowerCase().includes(s)) : ranked;
  const picked = areas?.find((a) => a.key === selected);
  const hovered = hover ? hover.split("|") : null;
  const totalShown = ranked.reduce((n, a) => n + a.n, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-100 bg-white p-3 shadow-sm">
        <select className="field w-40" aria-label={t("রক্তের গ্রুপ")} value={bg} onChange={(e) => setBg(e.target.value)}>
          <option value="">{t("সব গ্রুপ")}</option>
          {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" className="h-4 w-4 accent-brand" checked={readyOnly} onChange={(e) => setReadyOnly(e.target.checked)} />
          {t("শুধু এখন প্রস্তুত")}
        </label>
        <p className="ml-auto text-sm font-semibold text-gray-900" role="status">
          {t("{n} জন ডোনার", { n: totalShown })} · {t("{n} টি থানা", { n: ranked.length })}
        </p>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{t(error)}</p>}
      {mapError && <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t(mapError)}</p>}

      <div className="grid gap-3 lg:grid-cols-[1fr_340px]">
        <div className={mapError ? "hidden" : "min-w-0"}>
          <div className="relative">
            <div ref={box} className="h-[60vh] w-full overflow-hidden rounded-xl border border-red-100 bg-gray-100 lg:h-[70vh]" />
            {hovered && (
              <p className="pointer-events-none absolute left-2 top-2 rounded-lg bg-white/95 px-3 py-1.5 text-sm shadow">
                <b>{hovered[1]}</b>, {hovered[0]}: {t("{n} জন ডোনার", { n: counts.get(hover) ?? 0 })}
              </p>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
            <span className="font-semibold">{t("থানা অনুযায়ী ডোনার")}:</span>
            {ranked.length > 0 && scale.bins.map((b) => (
              <span key={b.color} className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm" style={{ background: b.color }} />
                {b.from === b.to ? b.from : `${b.from}–${b.to}`}
              </span>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-gray-400">
            Boundaries: <a href="https://www.geoboundaries.org" className="underline" target="_blank" rel="noreferrer">geoBoundaries</a> (BBS / OCHA ROAP), CC BY 3.0 IGO
          </p>
        </div>

        <aside className="flex min-w-0 flex-col gap-3 lg:max-h-[75vh]">
          {picked && (
            <section className="shrink-0 rounded-xl border-2 border-brand bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold text-gray-900">{picked.thana}</h2>
                  <p className="text-xs text-gray-500">{picked.district}, {picked.division}</p>
                </div>
                <button type="button" onClick={() => setSelected("")} aria-label={t("বন্ধ করুন")} className="rounded p-1 hover:bg-gray-100"><X size={18} /></button>
              </div>
              <p className="my-2 text-sm text-gray-700">
                {t("মোট ডোনার")}: <b>{picked.total}</b> · {t("এখন রক্ত দিতে প্রস্তুত")}: <b>{picked.ready}</b>
              </p>
              <ul className="grid grid-cols-4 gap-1.5 text-center">
                {BLOOD_GROUPS.map((g) => (
                  <li key={g} className={`rounded-lg border px-1 py-1 ${bg === g ? "border-brand bg-brand-light" : "border-gray-200"}`}>
                    <span className="block text-xs font-bold text-brand">{g}</span>
                    <span className="text-sm text-gray-900">{picked.groups[g]?.[readyOnly ? "ready" : "total"] ?? 0}</span>
                  </li>
                ))}
              </ul>
              <Link
                className="btn mt-3 w-full"
                href={`/dashboard?${new URLSearchParams({ tab: "search", division: picked.division, district: picked.district, upazila: picked.thana, ...(bg && { bg }) })}`}
              >
                <Search size={16} /> {t("এই থানার ডোনার দেখুন")}
              </Link>
            </section>
          )}

          <input className="field shrink-0" aria-label={t("থানা বা জেলা খুঁজুন (ইংরেজিতে)")} placeholder={t("থানা বা জেলা খুঁজুন (ইংরেজিতে)")} value={q} onChange={(e) => setQ(e.target.value)} />
          {!areas && !error ? (
            <Loader2 className="mx-auto animate-spin text-gray-400" />
          ) : list.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">{t("কোনো ডোনার পাওয়া যায়নি।")}</p>
          ) : (
            <ol className="min-h-48 flex-1 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-red-100 bg-white">
              {list.map((a) => (
                <li key={a.key}>
                  <button type="button" onClick={() => focus(a.key)} aria-pressed={selected === a.key}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-brand-light ${selected === a.key ? "bg-brand-light" : ""}`}>
                    <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: scale.color(a.n) }} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-900">{a.thana}</span>
                      <span className="block truncate text-xs text-gray-500">{a.district}</span>
                    </span>
                    <span className="text-sm font-bold tabular-nums text-gray-900">{a.n}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {unassigned > 0 && <p className="shrink-0 text-xs text-amber-800">{t("{n} জন ডোনারের থানা এখনো ঠিক করা হয়নি, তাই ম্যাপে নেই।", { n: unassigned })}</p>}
        </aside>
      </div>
    </div>
  );
}
