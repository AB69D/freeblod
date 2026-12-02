import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { donors } from "@/db/schema";
import { clientIp, hit, toPublic, viewerCanSeePhones } from "@/lib/auth";
import { BLOOD_GROUPS, donorsFor } from "@/lib/utils";
import { THANA_COORDS } from "@/data/thana-coords";

export const dynamic = "force-dynamic";
const LIMIT = 12;

/** দুই বিন্দুর সরলরেখায় দূরত্ব (কিমি)। */
function km([a, b]: [number, number], [c, d]: [number, number]) {
  const r = Math.PI / 180;
  const h = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * জরুরি খোঁজ: বাছাই করা থানার সবচেয়ে কাছের, এখনই রক্ত দিতে পারেন এমন ডোনার।
 * বাদ: অনুমোদনহীন, বিরতিতে থাকা, ৯০ দিন পেরোয়নি, দীর্ঘমেয়াদি বা সংক্রামক রোগ।
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const bg = sp.get("bloodGroup") ?? "";
    const origin = THANA_COORDS[`${sp.get("district")}|${sp.get("upazila")}`];
    if (!(BLOOD_GROUPS as readonly string[]).includes(bg) || !origin) {
      return NextResponse.json({ error: "রক্তের গ্রুপ ও থানা বাছুন।" }, { status: 400 });
    }
    if ((await hit(`sos:${clientIp(req)}`, 60, 60 * 60 * 1000)) !== null) {
      return NextResponse.json({ error: "অনেকবার চেষ্টা হয়েছে, কিছুক্ষণ পরে আবার চেষ্টা করুন।" }, { status: 429 });
    }

    const ready = [
      isNull(donors.deletedAt),
      eq(donors.status, "approved"),
      eq(donors.available, true),
      eq(donors.hasChronicDisease, false),
      eq(donors.hasInfectiousDisease, false),
      inArray(donors.bloodGroup, donorsFor(bg)),
      sql`(${donors.lastDonationDate} IS NULL OR ${donors.lastDonationDate} <= CURRENT_DATE - 90)`,
    ];

    // আগে কোন থানায় কতজন, তারপর শুধু কাছের থানাগুলোর ডোনার আনা হয়
    const counts = await db
      .select({ district: donors.district, upazila: donors.upazila, n: sql<number>`count(*)::int` })
      .from(donors)
      .where(and(...ready))
      .groupBy(donors.district, donors.upazila);
    const near = counts
      .flatMap((c) => {
        const at = THANA_COORDS[`${c.district}|${c.upazila}`];
        return at ? [{ ...c, at, km: km(origin, at) }] : [];
      })
      .sort((a, b) => a.km - b.km);

    const picked: typeof near = [];
    for (let i = 0, total = 0; i < near.length && total < LIMIT; i++) {
      picked.push(near[i]);
      total += near[i].n;
    }
    if (!picked.length) return NextResponse.json({ origin, donors: [] });

    const rows = await db
      .select()
      .from(donors)
      .where(and(...ready, or(...picked.map((p) => and(eq(donors.district, p.district), eq(donors.upazila, p.upazila))))));
    const where = new Map(picked.map((p) => [`${p.district}|${p.upazila}`, p]));
    const show = await viewerCanSeePhones(req);
    const list = rows
      .map((r) => ({ r, p: where.get(`${r.district}|${r.upazila}`)! }))
      // কাছের আগে; একই দূরত্বে হুবহু একই গ্রুপ আগে
      .sort((a, b) => a.p.km - b.p.km || Number(b.r.bloodGroup === bg) - Number(a.r.bloodGroup === bg) || a.r.id - b.r.id)
      .slice(0, LIMIT)
      .map(({ r, p }) => ({ ...toPublic(r, show), km: Math.round(p.km), at: p.at }));

    return NextResponse.json({ origin, donors: list });
  } catch (err) {
    console.error("SOS search error:", err);
    return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
  }
}
