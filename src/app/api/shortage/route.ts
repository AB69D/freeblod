import { NextRequest, NextResponse } from "next/server";
import { computeShortage } from "@/lib/server";

export const dynamic = "force-dynamic";

// Public (শুধু সংখ্যা, কোনো ডোনার/ফোন তথ্য নয়): কোন জেলায় কোন গ্রুপের ডোনার সংকট
export async function GET(req: NextRequest) {
  try {
    const district = req.nextUrl.searchParams.get("district") || undefined;
    const r = await computeShortage({ by: "district", district });
    return NextResponse.json({
      alerts: r.alerts.slice(0, 8).map((a) => ({ district: a.district, bloodGroup: a.bloodGroup, level: a.level, need: a.need, donors: a.compatible })),
    });
  } catch (err) {
    console.error("Public shortage error:", err);
    return NextResponse.json({ alerts: [] });
  }
}
