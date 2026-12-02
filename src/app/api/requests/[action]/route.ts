import { and, eq, sql, asc, desc, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { bloodRequests, requestResponses, requestEvents } from "@/db/schema";
import { getDonor, hit, clientIp } from "@/lib/auth";
import { addEvent } from "@/lib/server";
import { stepIndex, donorsFor, isEligible } from "@/lib/utils";
import { parsePhone } from "@/lib/validation";
import { NextRequest, NextResponse } from "next/server";
import { requesterAct, requesterView } from "@/lib/server";

export const dynamic = "force-dynamic";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Handler = (req: NextRequest) => Promise<Response> | Response;
type Ctx = { params: Promise<{ action: string }> };

// ───── /respond ────────────────────────────────────────
const h_respond = (() => {
  // লগইন করা ডোনার "আমি রক্ত দিতে পারব" জানায় → অনুরোধের progress "Donor Responded" হয়
  async function POST(req: NextRequest) {
    try {
      const me = await getDonor(req);
      if (!me || me.status === "rejected") return NextResponse.json({ error: "সাড়া দিতে ডোনার হিসেবে লগইন করুন।" }, { status: 401 });
      if ((await hit(`respond:${me.id}`, 30, 24 * 60 * 60 * 1000)) !== null) {
        return NextResponse.json({ error: "অনেকবার চেষ্টা হয়েছে।" }, { status: 429 });
      }
      const { id } = await req.json();
      const rid = Number(id);
      if (!Number.isInteger(rid)) return NextResponse.json({ error: "Invalid" }, { status: 400 });
      const [r] = await db.select().from(bloodRequests).where(eq(bloodRequests.id, rid));
      if (!r || r.status !== "open") return NextResponse.json({ error: "এই অনুরোধটি আর চালু নেই।" }, { status: 404 });
      if (!donorsFor(r.bloodGroup).includes(me.bloodGroup)) {
        return NextResponse.json({ error: "আপনার রক্তের গ্রুপ এই অনুরোধের সঙ্গে মিলছে না।" }, { status: 400 });
      }
      if (!me.available || me.hasInfectiousDisease || me.hasChronicDisease || !isEligible(me.lastDonationDate)) {
        return NextResponse.json({ error: "আপনি এখন রক্তদানের জন্য প্রস্তুত নন।" }, { status: 400 });
      }

      const ins = await db.insert(requestResponses).values({ requestId: rid, donorId: me.id }).onConflictDoNothing().returning({ id: requestResponses.id });
      if (ins.length) {
        const [{ c }] = await db.select({ c: sql<number>`count(*)::int` }).from(requestResponses).where(eq(requestResponses.requestId, rid));
        // শুধু সামনে এগোলে progress বদলাবে (verification আগে না হলেও সাড়া রেকর্ড হবে)
        if (stepIndex(r.progress) < stepIndex("donor_responded")) {
          await db.update(bloodRequests).set({ progress: "donor_responded", progressUpdatedAt: new Date() }).where(and(eq(bloodRequests.id, rid)));
        }
        await addEvent(rid, "donor_responded", `${c} জন ডোনার সাড়া দিয়েছেন`, "donor");
      }
      return NextResponse.json({ success: true });
    } catch (err) {
      console.error("Respond error:", err);
      return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
    }
  }
  return { POST };
})();

// ───── /track ────────────────────────────────────────
const h_track = (() => {
  // Requester Dashboard: tracking code + ফোন দিয়ে (বা লগইন করা ডোনারের নিজের ফোনের) অনুরোধের Live Status
  async function POST(req: NextRequest) {
    try {
      const body = await req.json().catch(() => ({}));
      const items: { code: string; phone: string }[] = (Array.isArray(body.items) ? body.items : [])
        .slice(0, 10)
        .map((x: { code?: unknown; phone?: unknown }) => {
          const p = parsePhone(x?.phone);
          return { code: String(x?.code ?? "").trim().toUpperCase().slice(0, 20), phone: p.ok ? p.phone : "" };
        })
        .filter((x: { code: string; phone: string }) => x.code && x.phone);

      const me = await getDonor(req);
      const conds = items.map((i) => and(eq(bloodRequests.trackingCode, i.code), eq(bloodRequests.contactPhone, i.phone)));
      // নিজের নম্বরের অনুরোধ আপনাআপনি দেখানো হয় শুধু নম্বরের মালিকানা যাচাই হলে বা অ্যাডমিন অনুমোদন দিলে
      if (me && (me.status === "approved" || me.phoneVerified)) conds.push(eq(bloodRequests.contactPhone, me.phone));
      if (!conds.length) return NextResponse.json({ requests: [], missing: [] });

      const rows = await db.select().from(bloodRequests).where(or(...conds)).orderBy(desc(bloodRequests.createdAt)).limit(30);

      const found = new Set(rows.map((r) => `${r.trackingCode}|${r.contactPhone}`));
      const missing = items.filter((i) => !found.has(`${i.code}|${i.phone}`)).map((i) => i.code);
      if (missing.length && (await hit(`track-miss:${clientIp(req)}`, 30, 60 * 60 * 1000)) !== null) {
        return NextResponse.json({ error: "অনেকবার চেষ্টা হয়েছে, পরে আবার চেষ্টা করুন।" }, { status: 429 });
      }

      const ids = rows.map((r) => r.id);
      const events = ids.length
        ? await db.select().from(requestEvents).where(inArray(requestEvents.requestId, ids)).orderBy(asc(requestEvents.createdAt), asc(requestEvents.id))
        : [];
      const counts = ids.length
        ? await db.select({ id: requestResponses.requestId, c: sql<number>`count(*)::int` }).from(requestResponses).where(inArray(requestResponses.requestId, ids)).groupBy(requestResponses.requestId)
        : [];
      const cmap = new Map(counts.map((c) => [c.id, c.c]));

      return NextResponse.json({
        requests: rows.map((r) => ({
          id: r.id,
          code: r.trackingCode,
          patientName: r.patientName,
          bloodGroup: r.bloodGroup,
          units: r.units,
          district: r.district,
          upazila: r.upazila,
          hospital: r.hospital,
          neededDate: r.neededDate,
          status: r.status,
          progress: r.progress,
          progressUpdatedAt: r.progressUpdatedAt,
          createdAt: r.createdAt,
          notifiedCount: r.notifiedCount,
          respondedCount: cmap.get(r.id) ?? 0,
          events: events.filter((e) => e.requestId === r.id).map((e) => ({ status: e.status, note: e.note, at: e.createdAt })),
        })),
        missing,
      });
    } catch (err) {
      console.error("Track error:", err);
      return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
    }
  }
  return { POST };
})();

// ───── /smart (requester: committed donors, secure chat, permitted contact) ─────
const h_smart = (() => {
  async function POST(req: NextRequest) {
    try {
      const b = await req.json().catch(() => ({}));
      const ip = clientIp(req);
      const r = b.op ? await requesterAct(b.code, b.phone, b, ip) : await requesterView(b.code, b.phone, ip);
      return NextResponse.json(r, { status: r.ok ? 200 : (r.status ?? 400) });
    } catch (e) {
      console.error("Requester smart error:", e);
      return NextResponse.json({ error: "সার্ভার ত্রুটি" }, { status: 500 });
    }
  }
  return { POST };
})();

const routes: Record<string, Partial<Record<Method, Handler>>> = {
  "respond": h_respond,
  "track": h_track,
  "smart": h_smart,
};

async function dispatch(method: Method, req: NextRequest, ctx: Ctx): Promise<Response> {
  const { action } = await ctx.params;
  const handler = routes[action]?.[method];
  if (!handler) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return handler(req);
}

export async function POST(req: NextRequest, ctx: Ctx) {
  return dispatch("POST", req, ctx);
}
