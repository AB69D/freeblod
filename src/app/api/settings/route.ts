import { and, asc, desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { ambulances } from "@/db/schema";
import { getHeroImage, getHeroVersion, isPhoneLockOn, isRegisterOtpRequired, isRequestOtpRequired } from "@/lib/auth";
import { computeShortage, impact } from "@/lib/server";
import { clean } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Public GET endpoint (কোনো ব্যক্তিগত তথ্য নয়).
 *   /api/settings                      → ফর্ম সেটিংস (OTP/phone lock)
 *   /api/settings?r=shortage           → জেলাভিত্তিক ডোনার সংকট (সংখ্যা)
 *   /api/settings?r=impact             → সামাজিক প্রভাব ড্যাশবোর্ডের সংখ্যা
 *   /api/settings?r=ambulances&district=&upazila=  → অ্যাম্বুলেন্স তালিকা
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const r = sp.get("r");
  try {
    if (r === "shortage") {
      try {
        const rep = await computeShortage({ by: "district", district: sp.get("district") || undefined });
        return NextResponse.json({ alerts: rep.alerts.slice(0, 8).map((a) => ({ district: a.district, bloodGroup: a.bloodGroup, level: a.level, need: a.need, donors: a.compatible })) });
      } catch (err) {
        console.error("Public shortage error:", err);
        return NextResponse.json({ alerts: [] });
      }
    }
    if (r === "impact") return NextResponse.json(await impact());
    if (r === "hero") {
      const h = await getHeroImage();
      const m = h ? /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(h.data) : null;
      if (!m) return new NextResponse(null, { status: 404 });
      return new NextResponse(new Uint8Array(Buffer.from(m[2], "base64")), {
        headers: { "Content-Type": m[1], "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400", "X-Content-Type-Options": "nosniff" },
      });
    }
    if (r === "hero-info") return NextResponse.json({ version: await getHeroVersion() });
    if (r === "ambulances") {
      // উপজেলা দিলে শুধু ঐ উপজেলার, না দিলে জেলার সব
      const division = clean(sp.get("division"), 40), district = clean(sp.get("district"), 40), upazila = clean(sp.get("upazila"), 60);
      const conds = [eq(ambulances.active, true)];
      if (division) conds.push(eq(ambulances.division, division));
      if (district) conds.push(eq(ambulances.district, district));
      if (upazila) conds.push(eq(ambulances.upazila, upazila));
      const rows = await db
        .select({
          id: ambulances.id, providerName: ambulances.providerName, driverName: ambulances.driverName, phone: ambulances.phone, phone2: ambulances.phone2,
          type: ambulances.type, district: ambulances.district, upazila: ambulances.upazila, address: ambulances.address, note: ambulances.note, available24h: ambulances.available24h,
        })
        .from(ambulances).where(and(...conds)).orderBy(desc(ambulances.available24h), asc(ambulances.upazila), asc(ambulances.providerName)).limit(200);
      return NextResponse.json({ ambulances: rows });
    }
    const [registerOtp, phoneLock, requestOtp] = await Promise.all([isRegisterOtpRequired(), isPhoneLockOn(), isRequestOtpRequired()]);
    return NextResponse.json({ registerOtp, phoneLock, requestOtp });
  } catch (e) {
    console.error("Public settings error:", e);
    return NextResponse.json({ error: "সার্ভার ত্রুটি" }, { status: 500 });
  }
}
