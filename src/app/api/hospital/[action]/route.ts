import { or, eq, and, ilike, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { hospitals, donors } from "@/db/schema";
import { parseHospital } from "@/lib/validation";
import { setHospitalCookie, verifyProof, clientIp, hit, isRegisterOtpRequired, verifyTurnstile, logActivity, getHospital, clearHospitalCookie } from "@/lib/auth";
import { BLOOD_GROUPS, isEligible, nextEligibleDate } from "@/lib/utils";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Handler = (req: NextRequest) => Promise<Response> | Response;
type Ctx = { params: Promise<{ action: string }> };

// ───── /register ────────────────────────────────────────
const h_register = (() => {
  const err = (error: string, status = 400) => NextResponse.json({ error }, { status });

  // হাসপাতাল নিবন্ধন → status = pending (অ্যাডমিন অনুমোদনের আগে কোনো ডোনারের তথ্য দেখা যাবে না)
  async function POST(req: NextRequest) {
    try {
      const ip = clientIp(req);
      if ((await hit(`hospital-reg-ip:${ip}`, 5, 24 * 60 * 60 * 1000)) !== null) return err("অনেকবার চেষ্টা হয়েছে, পরে আবার চেষ্টা করুন।", 429);
      const body = await req.json().catch(() => ({}));
      const parsed = parseHospital(body ?? {});
      if (!parsed.ok) return err(parsed.error);
      const d = parsed.data;
      if (body.consent !== true) return err("শর্তে সম্মতি দিন।");

      const otpOn = await isRegisterOtpRequired();
      if (otpOn) {
        if (!verifyProof(body.otpToken, d.phone, "hospital_register")) return err("মোবাইল নম্বর OTP দিয়ে যাচাই করুন।");
      } else if (!(await verifyTurnstile(body.turnstileToken, ip))) {
        return err("বট যাচাই ব্যর্থ হয়েছে, আবার চেষ্টা করুন।");
      }

      const dup = await db
        .select({ phone: hospitals.phone, dghsId: hospitals.dghsId, licenseNo: hospitals.licenseNo })
        .from(hospitals)
        .where(or(eq(hospitals.phone, d.phone), eq(hospitals.dghsId, d.dghsId), eq(hospitals.licenseNo, d.licenseNo)))
        .limit(1);
      if (dup[0]) {
        if (dup[0].phone === d.phone) return err("এই নম্বরে আগেই হাসপাতাল নিবন্ধিত আছে। লগইন করুন।", 409);
        if (dup[0].dghsId === d.dghsId) return err("এই DGHS Facility ID দিয়ে আগেই নিবন্ধন হয়েছে।", 409);
        return err("এই লাইসেন্স নম্বর দিয়ে আগেই নিবন্ধন হয়েছে।", 409);
      }

      const [row] = await db
        .insert(hospitals)
        .values({ ...d, phoneVerified: otpOn, status: "pending", consentAt: new Date() })
        .returning({ id: hospitals.id });
      await logActivity(`hospital:${d.phone}`, "hospital_register", String(row.id), d.name);

      const res = NextResponse.json({ success: true });
      setHospitalCookie(res, row.id);
      return res;
    } catch (e) {
      console.error("Hospital register error:", e);
      return err("সার্ভার ত্রুটি, আবার চেষ্টা করুন।", 500);
    }
  }
  return { POST };
})();

// ───── /me ────────────────────────────────────────
const h_me = (() => {
  async function GET(req: NextRequest) {
    const h = await getHospital(req);
    if (!h) return NextResponse.json({ loggedIn: false });
    return NextResponse.json({
      loggedIn: true,
      hospital: {
        id: h.id, name: h.name, dghsId: h.dghsId, licenseNo: h.licenseNo, address: h.address,
        division: h.division, district: h.district, upazila: h.upazila, phone: h.phone,
        status: h.status, reviewNote: h.reviewNote, createdAt: h.createdAt,
      },
    });
  }
  return { GET };
})();

// ───── /logout ────────────────────────────────────────
const h_logout = (() => {
  async function POST() {
    const res = NextResponse.json({ success: true });
    clearHospitalCookie(res);
    return res;
  }
  return { POST };
})();

// ───── /donors ────────────────────────────────────────
const h_donors = (() => {
  const PAGE = 20;

  // অনুমোদিত হাসপাতাল শুধু নিজের জেলার ডোনার দেখবে। জেলা সবসময় সার্ভারে হাসপাতালের রেকর্ড থেকে আসে, রিকোয়েস্ট থেকে নয়।
  async function GET(req: NextRequest) {
    const h = await getHospital(req);
    if (!h) return NextResponse.json({ error: "লগইন করুন।" }, { status: 401 });
    if (h.status !== "approved") return NextResponse.json({ error: "আপনার হাসপাতাল এখনো অনুমোদিত নয়।", status: h.status }, { status: 403 });

    try {
      const sp = req.nextUrl.searchParams;
      const bg = sp.get("bg") || "";
      const upazila = sp.get("upazila") || "";
      const q = (sp.get("q") || "").trim().slice(0, 60);
      const readyOnly = sp.get("ready") !== "0";
      const page = Math.max(1, Number(sp.get("page")) || 1);

      const readySql = sql`(${donors.available} = true AND ${donors.hasChronicDisease} = false AND ${donors.hasInfectiousDisease} = false AND (${donors.lastDonationDate} IS NULL OR ${donors.lastDonationDate} <= CURRENT_DATE - 90))`;
      const base = and(isNull(donors.deletedAt), eq(donors.status, "approved"), eq(donors.district, h.district));

      const conds = [base];
      if ((BLOOD_GROUPS as readonly string[]).includes(bg)) conds.push(eq(donors.bloodGroup, bg));
      if (upazila) conds.push(eq(donors.upazila, upazila));
      if (readyOnly) conds.push(readySql);
      if (q) {
        const like = `%${q.replace(/[%_\\]/g, "")}%`;
        conds.push(or(ilike(donors.name, like), ilike(donors.phone, like), ilike(donors.address, like))!);
      }

      const [rows, [{ total }], statRows] = await Promise.all([
        db
          .select()
          .from(donors)
          .where(and(...conds))
          .orderBy(sql`case when ${readySql} then 0 else 1 end`, donors.upazila, donors.name)
          .limit(PAGE)
          .offset((page - 1) * PAGE),
        db.select({ total: sql<number>`count(*)::int` }).from(donors).where(and(...conds)),
        db
          .select({ bg: donors.bloodGroup, total: sql<number>`count(*)::int`, ready: sql<number>`count(*) filter (where ${readySql})::int` })
          .from(donors)
          .where(base)
          .groupBy(donors.bloodGroup),
      ]);

      const byGroup: Record<string, { total: number; ready: number }> = {};
      for (const g of BLOOD_GROUPS) byGroup[g] = { total: 0, ready: 0 };
      for (const s of statRows) if (byGroup[s.bg]) byGroup[s.bg] = { total: s.total, ready: s.ready };

      return NextResponse.json({
        district: h.district,
        donors: rows.map((d) => ({
          id: d.id,
          name: d.name,
          age: d.age,
          phone: d.phone,
          bloodGroup: d.bloodGroup,
          upazila: d.upazila,
          address: d.address,
          lastDonationDate: d.lastDonationDate,
          nextEligible: nextEligibleDate(d.lastDonationDate),
          isSmoker: d.isSmoker,
          ready: d.available && !d.hasChronicDisease && !d.hasInfectiousDisease && isEligible(d.lastDonationDate),
          paused: !d.available,
        })),
        total,
        pageSize: PAGE,
        stats: { total: statRows.reduce((n, s) => n + s.total, 0), ready: statRows.reduce((n, s) => n + s.ready, 0), byGroup },
      });
    } catch (e) {
      console.error("Hospital donors error:", e);
      return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
    }
  }
  return { GET };
})();

const routes: Record<string, Partial<Record<Method, Handler>>> = {
  "register": h_register,
  "me": h_me,
  "logout": h_logout,
  "donors": h_donors,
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
export async function GET(req: NextRequest, ctx: Ctx) {
  return dispatch("GET", req, ctx);
}
