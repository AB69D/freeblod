import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { bloodRequests, requestResponses } from "@/db/schema";
import { getDonor, viewerCanSeePhones, verifyProof, clientIp, hit, sendSms, isRequestOtpRequired, verifyTurnstile } from "@/lib/auth";
import { addEvent, matchingDonorPhones, newTrackingCode } from "@/lib/server";
import { onRequestCreated } from "@/lib/server";
import { parseRequest } from "@/lib/validation";
import { donorsFor, isEligible, publicRequest } from "@/lib/utils";

export const dynamic = "force-dynamic";

// Public: open blood requests (contact phone only for approved donors / admins)
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const conds = [eq(bloodRequests.status, "open"), sql`${bloodRequests.neededDate} >= CURRENT_DATE`];
    const bg = sp.get("bloodGroup");
    const dist = sp.get("district");
    const up = sp.get("upazila");
    if (bg) conds.push(eq(bloodRequests.bloodGroup, bg));
    if (dist) conds.push(eq(bloodRequests.district, dist));
    if (up) conds.push(eq(bloodRequests.upazila, up));

    const rows = await db
      .select()
      .from(bloodRequests)
      .where(and(...conds))
      .orderBy(bloodRequests.neededDate, desc(bloodRequests.createdAt))
      .limit(60);
    const show = await viewerCanSeePhones(req);
    const me = await getDonor(req);
    const ids = rows.map((r) => r.id);
    const counts = ids.length
      ? await db
          .select({ id: requestResponses.requestId, c: sql<number>`count(*)::int` })
          .from(requestResponses)
          .where(inArray(requestResponses.requestId, ids))
          .groupBy(requestResponses.requestId)
      : [];
    const cmap = new Map(counts.map((c) => [c.id, c.c]));
    const mine = me && ids.length
      ? new Set(
          (await db.select({ id: requestResponses.requestId }).from(requestResponses).where(and(eq(requestResponses.donorId, me.id), inArray(requestResponses.requestId, ids)))).map((x) => x.id)
        )
      : new Set<number>();
    const meOk = Boolean(me && me.status !== "rejected" && me.available && !me.hasInfectiousDisease && !me.hasChronicDisease && isEligible(me.lastDonationDate));
    return NextResponse.json({
      requests: rows.map((r) => ({
        ...publicRequest(r, show),
        respondedCount: cmap.get(r.id) ?? 0,
        canRespond: meOk && donorsFor(r.bloodGroup).includes(me!.bloodGroup) && r.progress !== "rejected",
        alreadyResponded: mine.has(r.id),
      })),
      canSeePhone: show,
      isDonor: Boolean(me),
    });
  } catch (err) {
    console.error("Requests list error:", err);
    return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
  }
}

// Public: post a blood request (contact phone OTP-verified, unless admin turned request OTP off)
export async function POST(req: NextRequest) {
  try {
    if ((await hit(`request-ip:${clientIp(req)}`, 10, 24 * 60 * 60 * 1000)) !== null) {
      return NextResponse.json({ error: "অনেকবার চেষ্টা হয়েছে, পরে আবার চেষ্টা করুন।" }, { status: 429 });
    }
    const body = await req.json();
    const parsed = parseRequest(body ?? {});
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const d = parsed.data;
    const otpOn = await isRequestOtpRequired();
    if (otpOn) {
      if (!verifyProof(body.otpToken, d.contactPhone, "request")) {
        return NextResponse.json({ error: "মোবাইল নম্বর OTP দিয়ে যাচাই করুন।" }, { status: 400 });
      }
    } else if (!(await verifyTurnstile(body.turnstileToken, clientIp(req)))) {
      // OTP bondho thakle spam thekate bot check (Turnstile key thakle)
      return NextResponse.json({ error: "বট যাচাই ব্যর্থ হয়েছে, আবার চেষ্টা করুন।" }, { status: 400 });
    }
    if ((await hit(`request-phone:${d.contactPhone}`, 3, 24 * 60 * 60 * 1000)) !== null) {
      return NextResponse.json({ error: "এই নম্বর থেকে আজ আর অনুরোধ করা যাবে না।" }, { status: 429 });
    }

    // ট্র্যাকিং কোড (ইউনিক) সহ সেভ; শুরুতে Submitted → Verification Pending
    let trackingCode = newTrackingCode();
    let row: { id: number } | undefined;
    for (let i = 0; i < 5 && !row; i++) {
      try {
        [row] = await db
          .insert(bloodRequests)
          .values({ ...d, trackingCode, progress: "verification_pending", otpVerified: otpOn })
          .returning({ id: bloodRequests.id });
      } catch (e) {
        if (i === 4) throw e;
        trackingCode = newTrackingCode(); // কোড কলিশন হলে নতুন কোড
      }
    }
    const requestId = row!.id;
    await addEvent(requestId, "submitted", "অনুরোধ জমা হয়েছে");
    await addEvent(requestId, "verification_pending", "অ্যাডমিন যাচাই করবেন");

    await onRequestCreated(requestId); // Trust Score + (চালু থাকলে) অটো স্মার্ট ডিসপ্যাচ

    // Optional: SMS matching donors in the same district (max 20)
    if (process.env.NOTIFY_DONORS_SMS === "true") {
      const matches = await matchingDonorPhones(d.bloodGroup, d.district);
      const site = process.env.NEXT_PUBLIC_SITE_URL || "";
      const msg = `জরুরি: ${d.bloodGroup} রক্ত লাগবে - ${d.hospital}, ${d.upazila}। বিস্তারিত: ${site}/requests`;
      await Promise.allSettled(matches.map((m) => sendSms(m.phone, msg)));
      if (matches.length) await db.update(bloodRequests).set({ notifiedCount: matches.length }).where(eq(bloodRequests.id, requestId));
    }

    return NextResponse.json({ success: true, trackingCode, contactPhone: d.contactPhone });
  } catch (err) {
    console.error("Request create error:", err);
    return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
  }
}
