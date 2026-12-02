import crypto from "crypto";
import { and, eq, sql, isNull, lt, gt } from "drizzle-orm";
import { db } from "@/db";
import { otpCodes, rateLimits, activityLog, appSettings, adminUsers, donors, hospitals } from "@/db/schema";
import { NextRequest, NextResponse } from "next/server";
import { maskPhone, PublicDonor } from "@/lib/utils";

// ───── token.ts ────────────────────────────────────────────────────
export function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET is required in production. Set it in environment variables.");
    }
    return "fbb-dev-only-secret";
  }
  return s;
}

/** Signed (HMAC-SHA256) token carrying a JSON payload with an expiry. */
export function sign(payload: Record<string, unknown>, ttlSeconds: number): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlSeconds * 1000 })).toString("base64url");
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verify<T extends Record<string, unknown>>(token?: string | null): (T & { exp: number }) | null {
  try {
    if (!token) return null;
    const [body, sig] = token.split(".");
    if (!body || !sig) return null;
    const expected = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return null;
    }
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as T & { exp: number };
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

// ───── otp.ts ──────────────────────────────────────────────────────
export const OTP_PURPOSES = [
  "register",
  "join",
  "login",
  "request",
  "admin_reset",
  "hospital_register",
  "hospital_login",
] as const;

export type OtpPurpose = (typeof OTP_PURPOSES)[number];

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
export const RESEND_SECONDS = 60;

function hashCode(phone: string, purpose: string, code: string): string {
  return crypto.createHmac("sha256", secret()).update(`${phone}:${purpose}:${code}`).digest("hex");
}

/** Seconds the caller must wait before requesting another code, or 0. */
export async function otpCooldown(phone: string, purpose: OtpPurpose): Promise<number> {
  const [row] = await db
    .select({ createdAt: otpCodes.createdAt })
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), eq(otpCodes.purpose, purpose)));
  if (!row) return 0;
  const left = RESEND_SECONDS - Math.floor((Date.now() - row.createdAt.getTime()) / 1000);
  return left > 0 ? left : 0;
}

export async function createOtp(phone: string, purpose: OtpPurpose): Promise<string> {
  const code = crypto.randomInt(100000, 1000000).toString();
  const values = {
    phone,
    purpose,
    codeHash: hashCode(phone, purpose, code),
    attempts: 0,
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
    createdAt: new Date(),
  };
  await db
    .insert(otpCodes)
    .values(values)
    .onConflictDoUpdate({ target: [otpCodes.phone, otpCodes.purpose], set: values });
  return code;
}

export type OtpResult = "ok" | "invalid" | "expired" | "locked";

export async function checkOtp(phone: string, purpose: OtpPurpose, code: string): Promise<OtpResult> {
  const mine = and(eq(otpCodes.phone, phone), eq(otpCodes.purpose, purpose));
  // আগে চেষ্টা গোনা, তারপর কোড মেলানো। এক query-তে হয় বলে একসাথে অনেক অনুরোধ এলেও সীমা পার হয় না।
  const [row] = await db
    .update(otpCodes)
    .set({ attempts: sql`${otpCodes.attempts} + 1` })
    .where(and(mine, lt(otpCodes.attempts, MAX_ATTEMPTS), gt(otpCodes.expiresAt, new Date())))
    .returning();
  if (!row) {
    const [old] = await db.select({ expiresAt: otpCodes.expiresAt }).from(otpCodes).where(mine);
    return !old || old.expiresAt.getTime() <= Date.now() ? "expired" : "locked";
  }

  const a = Buffer.from(row.codeHash, "hex");
  const b = Buffer.from(hashCode(phone, purpose, code.trim()), "hex");
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
    // একই কোড দুইবার ব্যবহার করা যাবে না
    const used = await db.delete(otpCodes).where(and(eq(otpCodes.id, row.id), eq(otpCodes.codeHash, row.codeHash))).returning({ id: otpCodes.id });
    return used.length ? "ok" : "expired";
  }
  return row.attempts >= MAX_ATTEMPTS ? "locked" : "invalid";
}

/** Proof that a phone number was verified (valid 15 minutes). */
export function signProof(phone: string, purpose: OtpPurpose): string {
  return sign({ kind: "otp-proof", phone, purpose }, 15 * 60);
}

export function verifyProof(token: unknown, phone: string, purpose: OtpPurpose): boolean {
  const p = verify<{ kind: string; phone: string; purpose: string }>(typeof token === "string" ? token : null);
  return Boolean(p && p.kind === "otp-proof" && p.phone === phone && p.purpose === purpose);
}

// ───── rate-limit.ts ───────────────────────────────────────────────
/**
 * Persistent (database) rate limiter — survives restarts and works across serverless instances.
 * Returns null if allowed, or the number of seconds to wait if limited.
 */
export async function hit(key: string, max: number, windowMs: number): Promise<number | null> {
  const now = new Date();
  const nowIso = now.toISOString();
  const resetIso = new Date(now.getTime() + windowMs).toISOString();
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, resetAt: new Date(resetIso) })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.resetAt} < ${nowIso}::timestamp THEN 1 ELSE ${rateLimits.count} + 1 END`,
        resetAt: sql`CASE WHEN ${rateLimits.resetAt} < ${nowIso}::timestamp THEN ${resetIso}::timestamp ELSE ${rateLimits.resetAt} END`,
      },
    })
    .returning();
  return row.count > max ? Math.max(1, Math.ceil((row.resetAt.getTime() - now.getTime()) / 1000)) : null;
}

export async function clearHits(key: string): Promise<void> {
  await db.delete(rateLimits).where(sql`${rateLimits.key} = ${key}`);
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

// ───── turnstile.ts ────────────────────────────────────────────────
/** Cloudflare Turnstile verification. If no secret key is configured, bot check is skipped. */
export async function verifyTurnstile(token: unknown, ip: string): Promise<boolean> {
  const secretKey = process.env.TURNSTILE_SECRET_KEY;
  if (!secretKey) return true;
  if (typeof token !== "string" || !token) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: secretKey, response: token, remoteip: ip }),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

// ───── sms.ts ──────────────────────────────────────────────────────
/** Sends an SMS. phone must be normalized BD format 01XXXXXXXXX. Returns true on success. */
export async function sendSms(phone: string, text: string): Promise<boolean> {
  const provider = (process.env.SMS_PROVIDER || "console").toLowerCase();
  const intl = `880${phone.slice(1)}`; // 8801XXXXXXXXX

  try {
    if (provider === "bulksmsbd") {
      const res = await fetch("https://bulksmsbd.net/api/smsapi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: process.env.BULKSMSBD_API_KEY,
          senderid: process.env.BULKSMSBD_SENDER_ID,
          number: intl,
          message: text,
        }),
      });
      return res.ok;
    }

    if (provider === "twilio") {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const token = process.env.TWILIO_AUTH_TOKEN;
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ To: `+${intl}`, From: process.env.TWILIO_FROM || "", Body: text }),
      });
      return res.ok;
    }

    // console provider (development): print the message in the server log
    console.log(`[SMS -> ${phone}] ${text}`);
    return true;
  } catch (err) {
    console.error("SMS send failed:", err);
    return false;
  }
}

export function isDevSms(): boolean {
  return (process.env.SMS_PROVIDER || "console").toLowerCase() === "console" && process.env.NODE_ENV !== "production";
}

// ───── activity.ts ─────────────────────────────────────────────────
/** Records an admin action. Never throws. */
export async function logActivity(actor: string, action: string, target?: string, detail?: string) {
  try {
    await db.insert(activityLog).values({ actor, action, target: target ?? null, detail: detail ?? null });
  } catch (err) {
    console.error("Activity log failed:", err);
  }
}

// ───── settings.ts ─────────────────────────────────────────────────
const REGISTER_OTP_KEY = "register_otp_required";
const PHONE_LOCK_KEY = "phone_requires_registration";
const REQUEST_OTP_KEY = "request_otp_required";

let ready: Promise<void> | null = null;
/** app_settings table na thakle nijei toiri kore (db:push na chalaleo cholbe). */
function ensureTable(): Promise<void> {
  if (!ready) {
    ready = db
      .execute(
        sql`CREATE TABLE IF NOT EXISTS app_settings (
          key text PRIMARY KEY,
          value text NOT NULL,
          updated_at timestamp NOT NULL DEFAULT now()
        )`
      )
      .then(() => undefined)
      .catch((e) => {
        ready = null;
        throw e;
      });
  }
  return ready!;
}

async function getBool(key: string, def: boolean): Promise<boolean> {
  try {
    await ensureTable();
    const [row] = await db.select().from(appSettings).where(eq(appSettings.key, key));
    return row ? row.value !== "false" : def;
  } catch (err) {
    console.error("Settings read failed (using default):", key, err);
    return def;
  }
}

async function setBool(key: string, on: boolean): Promise<void> {
  await ensureTable();
  const values = { key, value: on ? "true" : "false", updatedAt: new Date() };
  await db.insert(appSettings).values(values).onConflictDoUpdate({ target: appSettings.key, set: values });
}

/** Donor register-e phone OTP lagbe kina. Default: true (on). */
export const isRegisterOtpRequired = () => getBool(REGISTER_OTP_KEY, true);
export const setRegisterOtpRequired = (on: boolean) => setBool(REGISTER_OTP_KEY, on);

/** Phone number/WhatsApp/SMS dekhte donor hishebe register korte hobe kina. Default: true (on). */
export const isPhoneLockOn = () => getBool(PHONE_LOCK_KEY, true);
export const setPhoneLockOn = (on: boolean) => setBool(PHONE_LOCK_KEY, on);

/** Blood request submit korte phone OTP lagbe kina. Default: true (on). */
export const isRequestOtpRequired = () => getBool(REQUEST_OTP_KEY, true);
export const setRequestOtpRequired = (on: boolean) => setBool(REQUEST_OTP_KEY, on);

/** হোম পেজের হিরো/ব্যানার ছবি (১:১)। app_settings-এ data URL হিসেবে থাকে। */
const HERO_KEY = "hero_image";
export async function getHeroImage(): Promise<{ data: string; updatedAt: Date } | null> {
  try {
    await ensureTable();
    const [row] = await db.select().from(appSettings).where(eq(appSettings.key, HERO_KEY));
    return row && row.value ? { data: row.value, updatedAt: row.updatedAt } : null;
  } catch (err) {
    console.error("Hero image read failed:", err);
    return null;
  }
}
export async function getHeroVersion(): Promise<number | null> {
  try {
    await ensureTable();
    const [row] = await db.select({ u: appSettings.updatedAt, v: sql<number>`length(${appSettings.value})` }).from(appSettings).where(eq(appSettings.key, HERO_KEY));
    return row && Number(row.v) > 0 ? new Date(row.u).getTime() : null;
  } catch {
    return null;
  }
}
export async function setHeroImage(dataUrl: string | null): Promise<void> {
  await ensureTable();
  if (dataUrl === null) {
    await db.delete(appSettings).where(eq(appSettings.key, HERO_KEY));
    return;
  }
  const values = { key: HERO_KEY, value: dataUrl, updatedAt: new Date() };
  await db.insert(appSettings).values(values).onConflictDoUpdate({ target: appSettings.key, set: values });
}

// ───── admin-auth.ts ───────────────────────────────────────────────
export const SESSION_COOKIE = "fbb_admin";
export const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 days (seconds)
export type AdminRole = "owner" | "moderator";
export type AdminSession = { id: number; email: string; name: string; role: AdminRole };

// --- password hashing (scrypt) ---
export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, 64, (err, key) =>
      err ? reject(err) : resolve(`scrypt$${salt}$${key.toString("hex")}`)
    );
  });
}

export function verifyPassword(password: string, stored: string): Promise<boolean> {
  return new Promise((resolve) => {
    const [kind, salt, hash] = stored.split("$");
    if (kind !== "scrypt" || !salt || !hash) return resolve(false);
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) return resolve(false);
      const a = Buffer.from(hash, "hex");
      resolve(a.length === key.length && crypto.timingSafeEqual(a, key));
    });
  });
}

/** পাসওয়ার্ডের ছাপ: পাসওয়ার্ড বদলালে এটি বদলায়, তাই পুরোনো session আর চলে না। */
const passwordStamp = (passwordHash: string) => crypto.createHmac("sha256", secret()).update(passwordHash).digest("base64url").slice(0, 22);

export const createSessionToken = (admin: { id: number; email: string; passwordHash: string }) =>
  sign({ kind: "admin", id: admin.id, email: admin.email, pv: passwordStamp(admin.passwordHash) }, SESSION_MAX_AGE);

/** Returns the logged-in admin (with role) or null. */
export async function requireAdmin(req: NextRequest): Promise<AdminSession | null> {
  const p = verify<{ kind: string; id: number; pv: string }>(req.cookies.get(SESSION_COOKIE)?.value);
  if (!p || p.kind !== "admin") return null;
  const [row] = await db.select().from(adminUsers).where(eq(adminUsers.id, p.id));
  if (!row || p.pv !== passwordStamp(row.passwordHash)) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role === "moderator" ? "moderator" : "owner" };
}

export async function requireOwner(req: NextRequest): Promise<AdminSession | null> {
  const a = await requireAdmin(req);
  return a && a.role === "owner" ? a : null;
}

/**
 * কোনো অ্যাডমিন না থাকলে প্রথম owner বানায়, শুধু ADMIN_EMAIL ও ADMIN_PASSWORD (অন্তত ৮ অক্ষর) দেওয়া থাকলে।
 * কোডে কোনো default পাসওয়ার্ড নেই।
 */
export async function ensureSeedAdmin(): Promise<void> {
  const rows = await db.select({ id: adminUsers.id }).from(adminUsers).limit(1);
  if (rows.length > 0) return;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || password.length < 8) {
    console.warn("No admin yet. Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) to create the first one.");
    return;
  }
  await db.insert(adminUsers).values({
    name: "Admin",
    email,
    phone: process.env.ADMIN_PHONE?.trim() || null,
    role: "owner",
    passwordHash: await hashPassword(password),
  });
}

// ───── donor-auth.ts ───────────────────────────────────────────────
export const DONOR_COOKIE = "fbb_donor";
const MAX_AGE = 30 * 24 * 60 * 60;

export type DonorRow = typeof donors.$inferSelect;

const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

export function setDonorCookie(res: NextResponse, donorId: number) {
  res.cookies.set(DONOR_COOKIE, sign({ kind: "donor", id: donorId }, MAX_AGE), cookieOpts(MAX_AGE));
}

export function clearDonorCookie(res: NextResponse) {
  res.cookies.set(DONOR_COOKIE, "", cookieOpts(0));
}

/** The logged-in donor (not deleted) or null. */
export async function getDonor(req: NextRequest): Promise<DonorRow | null> {
  const p = verify<{ kind: string; id: number }>(req.cookies.get(DONOR_COOKIE)?.value);
  if (!p || p.kind !== "donor") return null;
  const [row] = await db
    .select()
    .from(donors)
    .where(and(eq(donors.id, p.id), isNull(donors.deletedAt)));
  return row ?? null;
}

/** Phone lock ON (default): shudhu admin-er onumodon paoa (approved) donor ar admin dekhte pabe. OFF: shobai dekhbe. */
export async function viewerCanSeePhones(req: NextRequest): Promise<boolean> {
  if (!(await isPhoneLockOn())) return true;
  const d = await getDonor(req);
  if (d?.status === "approved") return true;
  return Boolean(await requireAdmin(req));
}

export function toPublic(r: DonorRow, showPhone: boolean): PublicDonor {
  return {
    id: r.id,
    name: r.name,
    age: r.age,
    phone: showPhone ? r.phone : maskPhone(r.phone),
    phoneHidden: !showPhone,
    bloodGroup: r.bloodGroup,
    division: r.division,
    district: r.district,
    upazila: r.upazila,
    address: showPhone ? r.address : null, // bistarito thikana shudhu registered donor/admin dekhbe
    lastDonationDate: r.lastDonationDate,
    isSmoker: r.isSmoker,
  };
}

// ───── hospital-auth.ts ────────────────────────────────────────────
export const HOSPITAL_COOKIE = "fbb_hospital";
const HOSPITAL_MAX_AGE = 14 * 24 * 60 * 60;
export type HospitalRow = typeof hospitals.$inferSelect;

const hospitalCookieOpts = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

export function setHospitalCookie(res: NextResponse, id: number) {
  res.cookies.set(HOSPITAL_COOKIE, sign({ kind: "hospital", id }, HOSPITAL_MAX_AGE), hospitalCookieOpts(HOSPITAL_MAX_AGE));
}
export function clearHospitalCookie(res: NextResponse) {
  res.cookies.set(HOSPITAL_COOKIE, "", hospitalCookieOpts(0));
}

/** লগইন করা হাসপাতাল (যেকোনো স্ট্যাটাস) অথবা null। */
export async function getHospital(req: NextRequest): Promise<HospitalRow | null> {
  const p = verify<{ kind: string; id: number }>(req.cookies.get(HOSPITAL_COOKIE)?.value);
  if (!p || p.kind !== "hospital") return null;
  const [row] = await db.select().from(hospitals).where(eq(hospitals.id, p.id));
  return row ?? null;
}

/** শুধু অ্যাডমিন-অনুমোদিত হাসপাতাল। প্রতিবার ডাটাবেস থেকে স্ট্যাটাস দেখা হয়, তাই suspend করলে সঙ্গে সঙ্গে অ্যাক্সেস বন্ধ। */
export async function getApprovedHospital(req: NextRequest): Promise<HospitalRow | null> {
  const h = await getHospital(req);
  return h && h.status === "approved" ? h : null;
}

