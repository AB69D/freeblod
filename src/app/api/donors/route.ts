import { NextRequest, NextResponse } from "next/server";
import { and, asc, count, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { donors } from "@/db/schema";
import { parseDonor } from "@/lib/validation";
import { setDonorCookie, toPublic, viewerCanSeePhones, verifyProof, clientIp, hit, isRegisterOtpRequired, verifyTurnstile } from "@/lib/auth";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 12;

// Public: search approved + available donors (phone numbers only for approved donors / admins)
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    // দীর্ঘমেয়াদি বা সংক্রামক রোগ জানানো ডোনার public search-এ আসেন না
    const conds = [
      isNull(donors.deletedAt), eq(donors.status, "approved"), eq(donors.available, true),
      eq(donors.hasChronicDisease, false), eq(donors.hasInfectiousDisease, false),
    ];
    const bg = sp.get("bloodGroup");
    const div = sp.get("division");
    const dist = sp.get("district");
    const up = sp.get("upazila");
    if (bg) conds.push(eq(donors.bloodGroup, bg));
    if (div) conds.push(eq(donors.division, div));
    if (dist) conds.push(eq(donors.district, dist));
    if (up) conds.push(eq(donors.upazila, up));
    if (sp.get("eligible") === "1") {
      conds.push(sql`(${donors.lastDonationDate} IS NULL OR ${donors.lastDonationDate} <= CURRENT_DATE - 90)`);
    }

    const sort = sp.get("sort");
    const order =
      sort === "name"
        ? asc(donors.name)
        : sort === "eligible"
          ? sql`${donors.lastDonationDate} ASC NULLS FIRST`
          : desc(donors.createdAt);

    const page = Math.max(1, Number(sp.get("page")) || 1);
    const where = and(...conds);
    const [{ value: total }] = await db.select({ value: count() }).from(donors).where(where);
    const rows = await db
      .select()
      .from(donors)
      .where(where)
      .orderBy(order)
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE);

    const showPhone = await viewerCanSeePhones(req);
    return NextResponse.json({
      donors: rows.map((r) => toPublic(r, showPhone)),
      total,
      page,
      pageSize: PAGE_SIZE,
      canSeePhone: showPhone,
    });
  } catch (err) {
    console.error("Donor search error:", err);
    return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
  }
}

// Public: register as donor (phone must be OTP-verified, consent required)
export async function POST(req: NextRequest) {
  try {
    if ((await hit(`register:${clientIp(req)}`, 10, 60 * 60 * 1000)) !== null) {
      return NextResponse.json({ error: "অনেকবার চেষ্টা হয়েছে, পরে আবার চেষ্টা করুন।" }, { status: 429 });
    }
    const body = await req.json();
    // quick=true: shudhu nam, phone, rokter group, location (boyos/thikana pore account-e dewa jabe)
    const parsed = parseDonor(body ?? {}, body?.quick === true);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const otpRequired = await isRegisterOtpRequired();
    if (otpRequired) {
      if (!verifyProof(body.otpToken, parsed.data.phone, "register")) {
        return NextResponse.json({ error: "মোবাইল নম্বর OTP দিয়ে যাচাই করুন।" }, { status: 400 });
      }
    } else if (!(await verifyTurnstile(body.turnstileToken, clientIp(req)))) {
      // OTP bondho thakle spam thekate bot check (Turnstile key thakle)
      return NextResponse.json({ error: "বট যাচাই ব্যর্থ হয়েছে, আবার চেষ্টা করুন।" }, { status: 400 });
    }
    if (body.consent !== true) {
      return NextResponse.json({ error: "শর্তাবলী ও গোপনীয়তা নীতিতে সম্মতি দিন।" }, { status: 400 });
    }

    const dup = await db.select({ id: donors.id }).from(donors).where(eq(donors.phone, parsed.data.phone));
    if (dup.length > 0) {
      return NextResponse.json({ error: "এই নম্বরে আগেই নিবন্ধন করা আছে। লগইন করুন।" }, { status: 409 });
    }

    const status = process.env.AUTO_APPROVE === "true" ? "approved" : "pending";
    const [created] = await db
      .insert(donors)
      .values({ ...parsed.data, phoneVerified: otpRequired, status, consentAt: new Date(), addedBy: "public" })
      .returning({ id: donors.id });

    const res = NextResponse.json({ success: true, status });
    setDonorCookie(res, created.id);
    return res;
  } catch (err) {
    console.error("Donor register error:", err);
    return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
  }
}
