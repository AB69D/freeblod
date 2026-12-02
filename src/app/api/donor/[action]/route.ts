import { eq, and, desc, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { donors, bloodRequests } from "@/db/schema";
import { parseDonor, parseDonorFields } from "@/lib/validation";
import { setDonorCookie, verifyProof, clientIp, hit, isRegisterOtpRequired, verifyTurnstile, clearDonorCookie, getDonor, viewerCanSeePhones } from "@/lib/auth";
import { publicRequest, recipientsFor } from "@/lib/utils";
import { isValidLocation } from "@/data/locations";
import { NextRequest, NextResponse } from "next/server";
import { donorAct, donorInbox } from "@/lib/server";

export const dynamic = "force-dynamic";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Handler = (req: NextRequest) => Promise<Response> | Response;
type Ctx = { params: Promise<{ action: string }> };

// ───── /join ────────────────────────────────────────
const h_join = (() => {
  const err = (error: string, status: number) => NextResponse.json({ error }, { status });

  /**
   * Login + register ek-sathe: phone, nam, blood group, location diye ekbar-i.
   * Number notun hole donor hishebe add hoy, purono hole shudhu login hoy. Dui-ei session cookie set hoy.
   */
  async function POST(req: NextRequest) {
    try {
      if ((await hit(`join:${clientIp(req)}`, 20, 60 * 60 * 1000)) !== null) {
        return err("অনেকবার চেষ্টা হয়েছে, পরে আবার চেষ্টা করুন।", 429);
      }
      const body = await req.json().catch(() => ({}));
      // age/address pore profile theke deya jabe, tai relaxed
      const parsed = parseDonor(body ?? {}, true);
      if (!parsed.ok) return err(parsed.error, 400);
      if (body.consent !== true) return err("শর্তাবলী ও গোপনীয়তা নীতিতে সম্মতি দিন।", 400);

      const otpRequired = await isRegisterOtpRequired();
      if (otpRequired) {
        if (!verifyProof(body.otpToken, parsed.data.phone, "join")) return err("মোবাইল নম্বর OTP দিয়ে যাচাই করুন।", 400);
      } else if (!(await verifyTurnstile(body.turnstileToken, clientIp(req)))) {
        return err("বট যাচাই ব্যর্থ হয়েছে, আবার চেষ্টা করুন।", 400);
      }

      const [existing] = await db.select().from(donors).where(eq(donors.phone, parsed.data.phone));
      let id: number;
      let isNew = false;
      if (existing && !existing.deletedAt) {
        // Already a donor: just log in (existing profile is not overwritten)
        if (!otpRequired) {
          // OTP bondho thakle phone-er malik prove hoy na; onner account-e dhukte deya jabe na
          return err("এই নম্বরে আগেই নিবন্ধন করা আছে। OTP চালু থাকলে লগইন করা যাবে।", 409);
        }
        id = existing.id;
        if (!existing.phoneVerified) {
          await db.update(donors).set({ phoneVerified: true, updatedAt: new Date() }).where(eq(donors.id, id));
        }
      } else if (existing) {
        // মুছে ফেলা রেকর্ড: শুধু OTP-তে নম্বরের মালিক প্রমাণ হলে ফেরে, আর অ্যাডমিনের অনুমোদন আবার লাগে
        if (!otpRequired) return err("এই নম্বরে আগেই নিবন্ধন করা আছে। OTP চালু থাকলে লগইন করা যাবে।", 409);
        id = existing.id;
        isNew = true;
        const status = process.env.AUTO_APPROVE === "true" ? "approved" : "pending";
        await db
          .update(donors)
          .set({ ...parsed.data, status, phoneVerified: true, deletedAt: null, consentAt: new Date(), updatedAt: new Date() })
          .where(eq(donors.id, id));
      } else {
        isNew = true;
        const status = process.env.AUTO_APPROVE === "true" ? "approved" : "pending";
        const [created] = await db
          .insert(donors)
          .values({ ...parsed.data, phoneVerified: otpRequired, status, consentAt: new Date(), addedBy: "public" })
          .returning({ id: donors.id });
        id = created.id;
      }

      const res = NextResponse.json({ success: true, isNew });
      setDonorCookie(res, id);
      return res;
    } catch (e) {
      console.error("Donor join error:", e);
      return err("সার্ভার ত্রুটি, আবার চেষ্টা করুন।", 500);
    }
  }
  return { POST };
})();

// ───── /logout ────────────────────────────────────────
const h_logout = (() => {
  async function POST() {
    const res = NextResponse.json({ success: true });
    clearDonorCookie(res);
    return res;
  }
  return { POST };
})();

// ───── /me ────────────────────────────────────────
const h_me = (() => {
  const unauth = () => NextResponse.json({ loggedIn: false }, { status: 401 });

  async function GET(req: NextRequest) {
    const d = await getDonor(req);
    if (!d) return NextResponse.json({ loggedIn: false });

    const showPhone = await viewerCanSeePhones(req);
    let requests: (typeof bloodRequests.$inferSelect)[] = [];
    if (d.status !== "rejected") {
      requests = await db
        .select()
        .from(bloodRequests)
        .where(
          and(
            eq(bloodRequests.status, "open"),
            eq(bloodRequests.district, d.district),
            inArray(bloodRequests.bloodGroup, recipientsFor(d.bloodGroup)),
            sql`${bloodRequests.neededDate} >= CURRENT_DATE`
          )
        )
        .orderBy(desc(bloodRequests.createdAt))
        .limit(20);
    }
    return NextResponse.json({
      loggedIn: true,
      donor: {
        id: d.id,
        name: d.name,
        age: d.age,
        phone: d.phone,
        bloodGroup: d.bloodGroup,
        division: d.division,
        district: d.district,
        upazila: d.upazila,
        address: d.address,
        hasChronicDisease: d.hasChronicDisease,
        hasInfectiousDisease: d.hasInfectiousDisease,
        lastDonationDate: d.lastDonationDate,
        isSmoker: d.isSmoker,
        available: d.available,
        status: d.status,
      },
      requests: requests.map((r) => publicRequest(r, showPhone)),
    });
  }

  // Update own profile (phone cannot be changed) or just toggle availability
  async function PUT(req: NextRequest) {
    const d = await getDonor(req);
    if (!d) return unauth();
    try {
      const body = await req.json();
      const set: Partial<typeof donors.$inferInsert> = { updatedAt: new Date() };
      if (typeof body.available === "boolean") set.available = body.available;
      if ("area" in body) {
        // শুধু থানা ঠিক করা (পুরোনো ডাটায় বয়স/ঠিকানা না থাকলেও যেন করা যায়)
        const { division, district, upazila } = (body.area ?? {}) as Record<string, string>;
        if (!isValidLocation(division, district, upazila)) {
          return NextResponse.json({ error: "বিভাগ, জেলা ও উপজেলা সঠিকভাবে নির্বাচন করুন।" }, { status: 400 });
        }
        Object.assign(set, { division, district, upazila });
      }
      if ("name" in body) {
        const f = parseDonorFields(body);
        if (!f.ok) return NextResponse.json({ error: f.error }, { status: 400 });
        Object.assign(set, f.data);
      }
      await db.update(donors).set(set).where(eq(donors.id, d.id));
      return NextResponse.json({ success: true });
    } catch (err) {
      console.error("Donor update error:", err);
      return NextResponse.json({ error: "সার্ভার ত্রুটি" }, { status: 500 });
    }
  }

  // Delete own account permanently
  async function DELETE(req: NextRequest) {
    const d = await getDonor(req);
    if (!d) return unauth();
    await db.delete(donors).where(eq(donors.id, d.id));
    const res = NextResponse.json({ success: true });
    clearDonorCookie(res);
    return res;
  }
  return { GET, PUT, DELETE };
})();

// ───── /smart (inbox, commitment, secure chat, transport) ────────────
const h_smart = (() => {
  async function GET(req: NextRequest) {
    const d = await getDonor(req);
    if (!d) return NextResponse.json({ error: "লগইন করুন" }, { status: 401 });
    try {
      return NextResponse.json(await donorInbox(d));
    } catch (e) {
      console.error("Inbox error:", e);
      return NextResponse.json({ error: "সার্ভার ত্রুটি" }, { status: 500 });
    }
  }
  async function POST(req: NextRequest) {
    const d = await getDonor(req);
    if (!d || d.status === "rejected") return NextResponse.json({ error: "লগইন করুন" }, { status: 401 });
    try {
      const r = await donorAct(d, await req.json().catch(() => ({})));
      return NextResponse.json(r, { status: r.ok ? 200 : (r.status ?? 400) });
    } catch (e) {
      console.error("Donor smart error:", e);
      return NextResponse.json({ error: "সার্ভার ত্রুটি" }, { status: 500 });
    }
  }
  return { GET, POST };
})();

const routes: Record<string, Partial<Record<Method, Handler>>> = {
  "join": h_join,
  "logout": h_logout,
  "me": h_me,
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
export async function GET(req: NextRequest, ctx: Ctx) {
  return dispatch("GET", req, ctx);
}
export async function PUT(req: NextRequest, ctx: Ctx) {
  return dispatch("PUT", req, ctx);
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  return dispatch("DELETE", req, ctx);
}
