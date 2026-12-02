"use client";

import { useEffect, useState } from "react";
import type { MapArea } from "@/app/api/map/route";

let cache: { at: number; data: Promise<MapArea[]> } | null = null;

function load(): Promise<MapArea[]> {
  if (!cache || Date.now() - cache.at > 60_000) {
    const data = fetch("/api/map").then(async (r) => {
      if (!r.ok) throw new Error("map data failed");
      return (await r.json()).areas as MapArea[];
    });
    data.catch(() => (cache = null));
    cache = { at: Date.now(), data };
  }
  return cache.data;
}

/** থানাভিত্তিক ডোনার সংখ্যা। হোমের কয়েকটি অংশ একই ডাটা নেয়, তাই অনুরোধ একবারই যায়। */
export function useMapData(): MapArea[] | null {
  const [areas, setAreas] = useState<MapArea[] | null>(null);
  useEffect(() => {
    let live = true;
    load()
      .then((a) => live && setAreas(a))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return areas;
}
