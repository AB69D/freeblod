import { NextResponse } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { donors } from "@/db/schema";
import { isValidLocation } from "@/data/locations";

export const dynamic = "force-dynamic";

export type MapCount = { total: number; ready: number };
export type MapArea = MapCount & { key: string; division: string; district: string; thana: string; groups: Record<string, MapCount> };

/** Public: থানাভিত্তিক অনুমোদিত ডোনারের সংখ্যা। নাম/ফোন/ঠিকানা কিছুই যায় না, শুধু সংখ্যা। */
export async function GET() {
  try {
    const ready = sql`(${donors.available} = true AND ${donors.hasChronicDisease} = false AND ${donors.hasInfectiousDisease} = false AND (${donors.lastDonationDate} IS NULL OR ${donors.lastDonationDate} <= CURRENT_DATE - 90))`;
    const rows = await db
      .select({
        division: donors.division,
        district: donors.district,
        thana: donors.upazila,
        bg: donors.bloodGroup,
        total: sql<number>`count(*)::int`,
        ready: sql<number>`count(*) filter (where ${ready})::int`,
      })
      .from(donors)
      .where(and(isNull(donors.deletedAt), eq(donors.status, "approved"), eq(donors.hasChronicDisease, false), eq(donors.hasInfectiousDisease, false)))
      .groupBy(donors.division, donors.district, donors.upazila, donors.bloodGroup);

    const areas = new Map<string, MapArea>();
    let unassigned = 0;
    for (const r of rows) {
      if (!isValidLocation(r.division, r.district, r.thana)) {
        unassigned += r.total;
        continue;
      }
      const key = `${r.district}|${r.thana}`;
      const a = areas.get(key) ?? { key, division: r.division, district: r.district, thana: r.thana, total: 0, ready: 0, groups: {} };
      a.total += r.total;
      a.ready += r.ready;
      a.groups[r.bg] = { total: r.total, ready: r.ready };
      areas.set(key, a);
    }
    return NextResponse.json({ areas: [...areas.values()], unassigned });
  } catch (err) {
    console.error("Map counts error:", err);
    return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
  }
}
