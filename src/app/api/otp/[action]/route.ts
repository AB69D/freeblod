import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { donors, hospitals } from "@/db/schema";
import { createOtp, otpCooldown, OTP_PURPOSES, OtpPurpose, isDevSms, sendSms, clientIp, hit, verifyTurnstile, checkOtp, signProof, setDonorCookie, setHospitalCookie } from "@/lib/auth";
import { parsePhone } from "@/lib/validation";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Handler = (req: NextRequest) => Promise<Response> | Response;
type Ctx = { params: Promise<{ action: string }> };

// ───── /send ────────────────────────────────────────
const h_send = (() => {
  const PURPOSES: readonly OtpPurpose[] = OTP_PURPOSES.filter((purpose) => purpose !== "admin_reset");
  const err = (error: string, status: number) => NextResponse.json({ error }, { status });

  async function POST(req: NextRequest) {
    try {
      const body = await req.json().catch(() => ({}));
      const purpose = String(body.purpose ?? "") as OtpPurpose;
      if (!PURPOSES.includes(purpose)) return err("Invalid purpose", 400);

      const p = parsePhone(body.phone);
      if (!p.ok) return err(p.error, 400);
      const phone = p.phone;

      const ip = clientIp(req);
      if (!(await verifyTurnstile(body.turnstileToken, ip))) return err("বট যাচাই ব্যর্থ হয়েছে, আবার চেষ্টা করুন।", 400);

      if ((await hit(`otp-ip:${ip}`, 20, 60 * 60 * 1000)) !== null || (await hit(`otp-phone:${phone}`, 5, 60 * 60 * 1000)) !== null) {
        return err("অনেকবার OTP চাওয়া হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।", 429);
      }

      if (purpose === "register" || purpose === "login") {
        const [d] = await db.select({ id: donors.id, deletedAt: donors.deletedAt }).from(donors).where(eq(donors.phone, phone));
        if (purpose === "register" && d) return err("এই নম্বরে আগেই নিবন্ধন করা আছে। লগইন করুন।", 409);
        if (purpose === "login" && (!d || d.deletedAt)) return err("এই নম্বরে কোনো ডোনার অ্যাকাউন্ট নেই। আগে রেজিস্টার করুন।", 404);
      }

      if (purpose === "hospital_register" || purpose === "hospital_login") {
        const [h] = await db.select({ id: hospitals.id }).from(hospitals).where(eq(hospitals.phone, phone));
        if (purpose === "hospital_register" && h) return err("এই নম্বরে আগেই হাসপাতাল নিবন্ধিত আছে। লগইন করুন।", 409);
        if (purpose === "hospital_login" && !h) return err("এই নম্বরে কোনো হাসপাতাল নিবন্ধিত নেই। আগে রেজিস্টার করুন।", 404);
      }

      const wait = await otpCooldown(phone, purpose);
      if (wait > 0) return err(`আবার OTP পাঠাতে ${wait} সেকেন্ড অপেক্ষা করুন।`, 429);

      const code = await createOtp(phone, purpose);
      const sent = await sendSms(phone, `Free Blood Bank OTP: ${code} (5 min). কাউকে এই কোড দেবেন না।`);
      if (!sent) return err("SMS পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।", 502);

      return NextResponse.json({ success: true, devCode: isDevSms() ? code : undefined });
    } catch (e) {
      console.error("OTP send error:", e);
      return err("সার্ভার ত্রুটি", 500);
    }
  }
  return { POST };
})();

// ───── /verify ────────────────────────────────────────
const h_verify = (() => {
  const PURPOSES: readonly OtpPurpose[] = OTP_PURPOSES.filter((purpose) => purpose !== "admin_reset");
  const err = (error: string, status: number) => NextResponse.json({ error }, { status });

  async function POST(req: NextRequest) {
    try {
      const body = await req.json().catch(() => ({}));
      const purpose = String(body.purpose ?? "") as OtpPurpose;
      if (!PURPOSES.includes(purpose)) return err("Invalid purpose", 400);
      const p = parsePhone(body.phone);
      if (!p.ok) return err(p.error, 400);
      const code = String(body.code ?? "").trim();
      if (!/^\d{6}$/.test(code)) return err("৬ সংখ্যার কোড দিন।", 400);

      const result = await checkOtp(p.phone, purpose, code);
      if (result === "invalid") return err("কোডটি সঠিক নয়।", 400);
      if (result === "expired") return err("কোডের মেয়াদ শেষ। নতুন কোড নিন।", 400);
      if (result === "locked") return err("অনেকবার ভুল কোড দেওয়া হয়েছে। নতুন কোড নিন।", 429);

      if (purpose === "login") {
        const [d] = await db
          .select()
          .from(donors)
          .where(and(eq(donors.phone, p.phone), isNull(donors.deletedAt)));
        if (!d) return err("এই নম্বরে কোনো ডোনার অ্যাকাউন্ট নেই।", 404);
        const res = NextResponse.json({ success: true, status: d.status });
        setDonorCookie(res, d.id);
        return res;
      }
      if (purpose === "hospital_login") {
        const [h] = await db.select().from(hospitals).where(eq(hospitals.phone, p.phone));
        if (!h) return err("এই নম্বরে কোনো হাসপাতাল নিবন্ধিত নেই।", 404);
        const res = NextResponse.json({ success: true, status: h.status });
        setHospitalCookie(res, h.id);
        return res;
      }
      return NextResponse.json({ success: true, token: signProof(p.phone, purpose) });
    } catch (e) {
      console.error("OTP verify error:", e);
      return err("সার্ভার ত্রুটি", 500);
    }
  }
  return { POST };
})();

const routes: Record<string, Partial<Record<Method, Handler>>> = {
  "send": h_send,
  "verify": h_verify,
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
