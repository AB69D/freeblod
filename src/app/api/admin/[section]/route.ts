import { and, count, eq, isNull, sql, desc, ne, inArray } from "drizzle-orm";
import { db } from "@/db";
import { ambulances, bloodRequests, donors, activityLog, hospitals, news, adminUsers, requestResponses } from "@/db/schema";
import { getHeroVersion, setHeroImage, requireAdmin, logActivity, isPhoneLockOn, isRegisterOtpRequired, isRequestOtpRequired, setPhoneLockOn, setRegisterOtpRequired, setRequestOtpRequired, SESSION_COOKIE, SESSION_MAX_AGE, createSessionToken, ensureSeedAdmin, hashPassword, verifyPassword, checkOtp, createOtp, otpCooldown, clearHits, clientIp, hit, sendSms, requireOwner } from "@/lib/auth";
import { computeShortage, finalizeOffers, notifyDonors, setProgress } from "@/lib/server";
import * as smart from "@/lib/server";
import { parseNews, isProgress } from "@/lib/utils";
import { NextRequest, NextResponse } from "next/server";
import { parsePhone, clean, parseDonor, toCsv, DonorInput, parseAmbulance } from "@/lib/validation";
import { isValidLocation } from "@/data/locations";

export const dynamic = "force-dynamic";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Handler = (req: NextRequest) => Promise<Response> | Response;
type Ctx = { params: Promise<{ section: string }> };

// ───── /stats ────────────────────────────────────────
const h_stats = (() => {
  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return NextResponse.json({ error: "অননুমোদিত" }, { status: 401 });

    const live = and(isNull(donors.deletedAt), eq(donors.status, "approved"));
    const month = sql<string>`to_char(date_trunc('month', ${donors.createdAt}), 'YYYY-MM')`;

    const [byGroup, byDivision, byMonth, [pending], [total], [openReq]] = await Promise.all([
      db.select({ k: donors.bloodGroup, c: count() }).from(donors).where(live).groupBy(donors.bloodGroup),
      db.select({ k: donors.division, c: count() }).from(donors).where(live).groupBy(donors.division),
      db
        .select({ k: month, c: count() })
        .from(donors)
        .where(and(isNull(donors.deletedAt), sql`${donors.createdAt} >= date_trunc('month', now()) - interval '5 months'`))
        .groupBy(month)
        .orderBy(month),
      db.select({ c: count() }).from(donors).where(and(isNull(donors.deletedAt), eq(donors.status, "pending"))),
      db.select({ c: count() }).from(donors).where(live),
      db
        .select({ c: count() })
        .from(bloodRequests)
        .where(and(eq(bloodRequests.status, "open"), sql`${bloodRequests.neededDate} >= CURRENT_DATE`)),
    ]);

    return NextResponse.json({
      byGroup, byDivision, byMonth,
      pending: pending.c, total: total.c, openRequests: openReq.c,
    });
  }
  return { GET };
})();

// ───── /logs ────────────────────────────────────────
const h_logs = (() => {
  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return NextResponse.json({ error: "অননুমোদিত" }, { status: 401 });
    const rows = await db.select().from(activityLog).orderBy(desc(activityLog.createdAt)).limit(200);
    return NextResponse.json({ logs: rows });
  }
  return { GET };
})();

// ───── /shortage ────────────────────────────────────────
const h_shortage = (() => {
  // Admin: Blood Shortage Prediction + Availability Report (?by=district|upazila&division=&district=)
  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return NextResponse.json({ error: "অননুমোদিত" }, { status: 401 });
    try {
      const sp = req.nextUrl.searchParams;
      const by = sp.get("by") === "upazila" ? "upazila" : "district";
      const report = await computeShortage({ by, division: sp.get("division") || undefined, district: sp.get("district") || undefined });
      return NextResponse.json(report);
    } catch (err) {
      console.error("Shortage error:", err);
      return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
    }
  }
  return { GET };
})();

// ───── /settings ────────────────────────────────────────
const h_settings = (() => {
  const unauthorized = () => NextResponse.json({ error: "অননুমোদিত। আগে লগইন করুন।" }, { status: 401 });

  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return unauthorized();
    const [registerOtp, phoneLock, requestOtp] = await Promise.all([isRegisterOtpRequired(), isPhoneLockOn(), isRequestOtpRequired()]);
    return NextResponse.json({ registerOtp, phoneLock, requestOtp });
  }

  // Owner-only: { registerOtp?: boolean, phoneLock?: boolean, requestOtp?: boolean }
  async function POST(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    if (me.role !== "owner") return NextResponse.json({ error: "শুধু মালিক (Owner) এটি পরিবর্তন করতে পারবেন।" }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const hasOtp = typeof body.registerOtp === "boolean";
    const hasLock = typeof body.phoneLock === "boolean";
    const hasReq = typeof body.requestOtp === "boolean";
    if (!hasOtp && !hasLock && !hasReq) return NextResponse.json({ error: "Invalid value" }, { status: 400 });
    try {
      if (hasOtp) {
        await setRegisterOtpRequired(body.registerOtp);
        await logActivity(me.email, "set_register_otp", body.registerOtp ? "on" : "off");
      }
      if (hasLock) {
        await setPhoneLockOn(body.phoneLock);
        await logActivity(me.email, "set_phone_lock", body.phoneLock ? "on" : "off");
      }
      if (hasReq) {
        await setRequestOtpRequired(body.requestOtp);
        await logActivity(me.email, "set_request_otp", body.requestOtp ? "on" : "off");
      }
    } catch (e) {
      console.error("Set setting failed:", e);
      return NextResponse.json({ error: "সেটিং সংরক্ষণ করা যায়নি (ডাটাবেস ত্রুটি)। সার্ভার লগ দেখুন।" }, { status: 500 });
    }
    return NextResponse.json({
      success: true,
      ...(hasOtp && { registerOtp: body.registerOtp }),
      ...(hasLock && { phoneLock: body.phoneLock }),
      ...(hasReq && { requestOtp: body.requestOtp }),
    });
  }
  return { GET, POST };
})();

// ───── /hospitals ────────────────────────────────────────
const h_hospitals = (() => {
  const unauthorized = () => NextResponse.json({ error: "অননুমোদিত" }, { status: 401 });

  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return unauthorized();
    const rows = await db.select().from(hospitals).orderBy(desc(hospitals.createdAt)).limit(500);
    return NextResponse.json({ hospitals: rows });
  }

  const NEXT: Record<string, string> = { approve: "approved", reject: "rejected", suspend: "suspended", reopen: "pending" };

  // PATCH { id, action: approve | reject | suspend | reopen, note? }
  async function PATCH(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const { id, action, note } = await req.json().catch(() => ({}));
    if (!Number.isInteger(Number(id)) || !NEXT[action]) return NextResponse.json({ error: "Invalid" }, { status: 400 });
    const reviewNote = typeof note === "string" && note.trim() ? note.trim().slice(0, 300) : null;
    const res = await db
      .update(hospitals)
      .set({
        status: NEXT[action],
        reviewNote: action === "approve" || action === "reopen" ? null : reviewNote,
        reviewedBy: me.email,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(hospitals.id, Number(id)))
      .returning({ id: hospitals.id });
    if (!res.length) return NextResponse.json({ error: "পাওয়া যায়নি" }, { status: 404 });
    await logActivity(me.email, `hospital_${action}`, String(id), reviewNote ?? undefined);
    return NextResponse.json({ success: true });
  }

  async function DELETE(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    await db.delete(hospitals).where(eq(hospitals.id, id));
    await logActivity(me.email, "hospital_delete", String(id));
    return NextResponse.json({ success: true });
  }
  return { GET, PATCH, DELETE };
})();

// ───── /news ────────────────────────────────────────
const h_news = (() => {
  const unauthorized = () => NextResponse.json({ error: "অননুমোদিত" }, { status: 401 });

  const cols = {
    id: news.id,
    title: news.title,
    summary: news.summary,
    body: news.body,
    hasImage: sql<boolean>`${news.imageData} is not null`,
    pinned: news.pinned,
    published: news.published,
    publishedAt: news.publishedAt,
    createdAt: news.createdAt,
    updatedAt: news.updatedAt,
  };

  // অ্যাডমিন: সব খবর (খসড়াসহ)
  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return unauthorized();
    const rows = await db.select(cols).from(news).orderBy(desc(news.createdAt)).limit(200);
    return NextResponse.json({ news: rows });
  }

  // নতুন খবর
  async function POST(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const parsed = parseNews(await req.json().catch(() => ({})));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const d = parsed.data;
    const [row] = await db
      .insert(news)
      .values({
        title: d.title!, summary: d.summary ?? null, body: d.body!,
        imageData: d.imageData ?? null, published: d.published ?? false, pinned: d.pinned ?? false,
        authorEmail: me.email, publishedAt: d.published ? new Date() : null,
      })
      .returning({ id: news.id });
    await logActivity(me.email, d.published ? "news_publish" : "news_create", String(row.id), d.title);
    return NextResponse.json({ success: true, id: row.id });
  }

  // সম্পাদনা / প্রকাশ-অপ্রকাশ / পিন  { id, ...fields }
  async function PATCH(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const body = await req.json().catch(() => ({}));
    const id = Number(body.id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    const parsed = parseNews(body, true);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const [cur] = await db.select({ publishedAt: news.publishedAt }).from(news).where(eq(news.id, id));
    if (!cur) return NextResponse.json({ error: "পাওয়া যায়নি" }, { status: 404 });
    const d = parsed.data;
    const set: Partial<typeof news.$inferInsert> = { updatedAt: new Date() };
    if (d.title !== undefined) set.title = d.title;
    if (d.body !== undefined) set.body = d.body;
    if (d.summary !== undefined) set.summary = d.summary;
    if (d.imageData !== undefined) set.imageData = d.imageData;
    if (d.pinned !== undefined) set.pinned = d.pinned;
    if (d.published !== undefined) {
      set.published = d.published;
      if (d.published && !cur.publishedAt) set.publishedAt = new Date();
    }
    await db.update(news).set(set).where(eq(news.id, id));
    await logActivity(me.email, d.published === undefined ? "news_edit" : d.published ? "news_publish" : "news_unpublish", String(id));
    return NextResponse.json({ success: true });
  }

  async function DELETE(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    await db.delete(news).where(eq(news.id, id));
    await logActivity(me.email, "news_delete", String(id));
    return NextResponse.json({ success: true });
  }
  return { GET, POST, PATCH, DELETE };
})();

// ───── /smart (AI matching, trust, simulator, resilience, outcomes, transport, impact) ─────
const h_smart = (() => {
  const no = () => NextResponse.json({ error: "অননুমোদিত" }, { status: 401 });
  const out = (r: { ok: boolean }) => NextResponse.json(r, { status: r.ok ? 200 : ((r as { status?: number }).status ?? 400) });
  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return no();
    try {
      const sp = req.nextUrl.searchParams;
      const op = sp.get("op");
      if (op === "list") return NextResponse.json(await smart.adminRequests());
      if (op === "rank") {
        const r = await smart.adminRank(Number(sp.get("id")));
        return r ? NextResponse.json(r) : NextResponse.json({ error: "পাওয়া যায়নি" }, { status: 404 });
      }
      if (op === "outcomes") return NextResponse.json(await smart.outcomes());
      if (op === "resilience") return NextResponse.json(await smart.resilience());
      if (op === "impact") return NextResponse.json(await smart.impact());
      if (op === "transport") return NextResponse.json({ tasks: await smart.adminTasks() });
      return NextResponse.json({ error: "Invalid" }, { status: 400 });
    } catch (e) {
      console.error("Smart GET error:", e);
      return NextResponse.json({ error: "সার্ভার ত্রুটি" }, { status: 500 });
    }
  }
  async function POST(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return no();
    try {
      const b = await req.json().catch(() => ({}));
      const id = Number(b.id);
      switch (b.op) {
        case "dispatch": return out(await smart.dispatch(id, me.email, true));
        case "trust": return out(await smart.trustReview(id, String(b.action), me.email));
        case "complete": return out(await smart.completeOffer(Number(b.offerId), me.email));
        case "outcome": return out(await smart.setOutcome(id, String(b.outcome), b.reason ? String(b.reason) : null, Number(b.units) || 0, me.email));
        case "task_create": return out(await smart.createTask(id, b.offerId ? Number(b.offerId) : null, me.email));
        case "task_cancel": return out(await smart.cancelTask(Number(b.taskId)));
        case "simulate": return out(await smart.simulate(b));
        case "settings":
          await smart.setSmartSettings(b);
          return NextResponse.json({ success: true, settings: await smart.getSmartSettings() });
      }
      return NextResponse.json({ error: "Invalid" }, { status: 400 });
    } catch (e) {
      console.error("Smart POST error:", e);
      return NextResponse.json({ error: "সার্ভার ত্রুটি" }, { status: 500 });
    }
  }
  return { GET, POST };
})();

// ───── /ambulances (অ্যাডমিন CRUD) ─────
const h_ambulances = (() => {
  const unauthorized = () => NextResponse.json({ error: "অননুমোদিত" }, { status: 401 });
  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return unauthorized();
    const rows = await db.select().from(ambulances).orderBy(desc(ambulances.id)).limit(1000);
    return NextResponse.json({ ambulances: rows });
  }
  async function POST(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const p = parseAmbulance(await req.json().catch(() => ({})));
    if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 });
    const [row] = await db.insert(ambulances).values(p.data).returning({ id: ambulances.id });
    await logActivity(me.email, "ambulance_create", String(row.id), p.data.providerName);
    return NextResponse.json({ success: true, id: row.id });
  }
  async function PATCH(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const body = await req.json().catch(() => ({}));
    const id = Number(body.id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    // শুধু চালু/বন্ধ টগল
    if (Object.keys(body).length === 2 && typeof body.active === "boolean") {
      await db.update(ambulances).set({ active: body.active, updatedAt: new Date() }).where(eq(ambulances.id, id));
      await logActivity(me.email, body.active ? "ambulance_show" : "ambulance_hide", String(id));
      return NextResponse.json({ success: true });
    }
    const p = parseAmbulance(body);
    if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 });
    const up = await db.update(ambulances).set({ ...p.data, updatedAt: new Date() }).where(eq(ambulances.id, id)).returning({ id: ambulances.id });
    if (!up.length) return NextResponse.json({ error: "পাওয়া যায়নি" }, { status: 404 });
    await logActivity(me.email, "ambulance_update", String(id), p.data.providerName);
    return NextResponse.json({ success: true });
  }
  async function DELETE(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    await db.delete(ambulances).where(eq(ambulances.id, id));
    await logActivity(me.email, "ambulance_delete", String(id));
    return NextResponse.json({ success: true });
  }
  return { GET, POST, PATCH, DELETE };
})();

// ───── /auth ─────
const h_auth = (() => {
  const cookieOpts = (maxAge: number) => ({
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
  const err = (error: string, status: number) => NextResponse.json({ error }, { status });
  const normEmail = (v: unknown) => {
    let e = String(v ?? "").trim().toLowerCase();
    if (/@gmail$/.test(e)) e += ".com"; // tolerate "name@gmail"
    return e;
  };

  async function GET(req: NextRequest) {
    try {
      const a = await requireAdmin(req);
      if (!a) return NextResponse.json({ authenticated: false });
      const [row] = await db.select({ phone: adminUsers.phone }).from(adminUsers).where(eq(adminUsers.id, a.id));
      return NextResponse.json({ authenticated: true, admin: { ...a, phone: row?.phone ?? null } });
    } catch {
      return NextResponse.json({ authenticated: false });
    }
  }

  async function POST(req: NextRequest) {
    try {
      const body = await req.json();
      const action = body.action;

      if (action === "logout") {
        const res = NextResponse.json({ success: true });
        res.cookies.set(SESSION_COOKIE, "", cookieOpts(0));
        return res;
      }

      if (action === "login") {
        const key = `admin-login:${clientIp(req)}`;
        const wait = await hit(key, 10, 10 * 60 * 1000);
        if (wait !== null) return err(`অনেকবার ভুল চেষ্টা হয়েছে। ${Math.ceil(wait / 60)} মিনিট পর আবার চেষ্টা করুন।`, 429);

        await ensureSeedAdmin();
        const [admin] = await db.select().from(adminUsers).where(eq(adminUsers.email, normEmail(body.email)));
        const ok = admin ? await verifyPassword(String(body.password ?? ""), admin.passwordHash) : false;
        if (!admin || !ok) return err("ভুল ইমেইল অথবা পাসওয়ার্ড।", 401);

        await clearHits(key);
        const res = NextResponse.json({ success: true });
        res.cookies.set(SESSION_COOKIE, createSessionToken(admin), cookieOpts(SESSION_MAX_AGE));
        return res;
      }

      // ---- Forgot password (OTP to the admin's registered phone) ----
      if (action === "forgot_send") {
        const email = normEmail(body.email);
        if ((await hit(`admin-forgot:${clientIp(req)}`, 5, 60 * 60 * 1000)) !== null) return err("অনেকবার চেষ্টা হয়েছে।", 429);
        const [admin] = await db.select().from(adminUsers).where(eq(adminUsers.email, email));
        if (admin?.phone && (await otpCooldown(admin.phone, "admin_reset")) === 0) {
          const code = await createOtp(admin.phone, "admin_reset");
          await sendSms(admin.phone, `Free Blood Bank admin reset OTP: ${code} (5 min)`);
        }
        // Same response either way (no account enumeration)
        return NextResponse.json({ success: true });
      }

      if (action === "forgot_reset") {
        const email = normEmail(body.email);
        const newPassword = String(body.newPassword ?? "");
        if (newPassword.length < 8) return err("নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।", 400);
        if ((await hit(`admin-reset:${clientIp(req)}`, 10, 60 * 60 * 1000)) !== null) return err("অনেকবার চেষ্টা হয়েছে।", 429);
        const [admin] = await db.select().from(adminUsers).where(eq(adminUsers.email, email));
        if (!admin?.phone) return err("কোডটি সঠিক নয়।", 400);
        const r = await checkOtp(admin.phone, "admin_reset", String(body.code ?? ""));
        if (r !== "ok") return err(r === "expired" ? "কোডের মেয়াদ শেষ। নতুন কোড নিন।" : "কোডটি সঠিক নয়।", 400);
        await db.update(adminUsers).set({ passwordHash: await hashPassword(newPassword) }).where(eq(adminUsers.id, admin.id));
        await logActivity(admin.email, "password_reset", admin.email, "via OTP");
        return NextResponse.json({ success: true });
      }

      // ---- Everything below needs a logged-in admin ----
      const me = await requireAdmin(req);
      if (!me) return err("অননুমোদিত। আগে লগইন করুন।", 401);

      if (action === "change_password") {
        const newPassword = String(body.newPassword ?? "");
        if (newPassword.length < 8) return err("নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।", 400);
        const [row] = await db.select().from(adminUsers).where(eq(adminUsers.id, me.id));
        if (!(await verifyPassword(String(body.currentPassword ?? ""), row.passwordHash))) {
          return err("বর্তমান পাসওয়ার্ড সঠিক নয়।", 401);
        }
        const passwordHash = await hashPassword(newPassword);
        await db.update(adminUsers).set({ passwordHash }).where(eq(adminUsers.id, me.id));
        await logActivity(me.email, "change_password");
        // অন্য সব ডিভাইস লগআউট হয়; যিনি বদলালেন তিনি লগইন থাকেন
        const res = NextResponse.json({ success: true });
        res.cookies.set(SESSION_COOKIE, createSessionToken({ ...me, passwordHash }), cookieOpts(SESSION_MAX_AGE));
        return res;
      }

      if (action === "update_phone") {
        const p = parsePhone(body.phone);
        if (!p.ok) return err(p.error, 400);
        await db.update(adminUsers).set({ phone: p.phone }).where(eq(adminUsers.id, me.id));
        return NextResponse.json({ success: true });
      }

      // ---- Owner-only: manage admin users ----
      if (["list_users", "create_user", "delete_user", "reset_user_password"].includes(action)) {
        if (me.role !== "owner") return err("শুধু মালিক (Owner) এটি করতে পারবেন।", 403);
        let ownSession: string | null = null;

        if (action === "create_user") {
          const email = normEmail(body.email);
          const name = clean(body.name, 80);
          const role = body.role === "owner" ? "owner" : "moderator";
          if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("নাম ও সঠিক ইমেইল দিন।", 400);
          if (String(body.password ?? "").length < 8) return err("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।", 400);
          let phone: string | null = null;
          if (body.phone) {
            const p = parsePhone(body.phone);
            if (!p.ok) return err(p.error, 400);
            phone = p.phone;
          }
          const [exists] = await db.select({ id: adminUsers.id }).from(adminUsers).where(eq(adminUsers.email, email));
          if (exists) return err("এই ইমেইলে আগেই অ্যাকাউন্ট আছে।", 409);
          await db.insert(adminUsers).values({ name, email, phone, role, passwordHash: await hashPassword(String(body.password)) });
          await logActivity(me.email, "create_admin", email, role);
        }

        if (action === "delete_user") {
          const id = Number(body.id);
          if (id === me.id) return err("নিজের অ্যাকাউন্ট মুছে ফেলা যাবে না।", 400);
          await db.delete(adminUsers).where(eq(adminUsers.id, id));
          await logActivity(me.email, "delete_admin", String(id));
        }

        if (action === "reset_user_password") {
          const pw = String(body.newPassword ?? "");
          if (pw.length < 8) return err("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।", 400);
          const passwordHash = await hashPassword(pw);
          await db.update(adminUsers).set({ passwordHash }).where(eq(adminUsers.id, Number(body.id)));
          await logActivity(me.email, "reset_admin_password", String(body.id));
          if (Number(body.id) === me.id) ownSession = createSessionToken({ ...me, passwordHash });
        }

        const users = await db
          .select({ id: adminUsers.id, name: adminUsers.name, email: adminUsers.email, phone: adminUsers.phone, role: adminUsers.role })
          .from(adminUsers);
        const res = NextResponse.json({ success: true, users });
        if (ownSession) res.cookies.set(SESSION_COOKIE, ownSession, cookieOpts(SESSION_MAX_AGE));
        return res;
      }

      return err("Invalid action", 400);
    } catch (e) {
      console.error("Admin auth error:", e);
      return err("সার্ভার ত্রুটি", 500);
    }
  }
  return { GET, POST };
})();

// ───── /donors ─────
const h_donors = (() => {
  const unauthorized = () => NextResponse.json({ error: "অননুমোদিত। আগে লগইন করুন।" }, { status: 401 });
  const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

  // All donors (including pending, rejected and trashed)
  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return unauthorized();
    const rows = await db.select().from(donors).orderBy(desc(donors.createdAt)).limit(5000);
    return NextResponse.json({ donors: rows });
  }

  // Add a donor (approved immediately)
  async function POST(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    try {
      const parsed = parseDonor((await req.json()) ?? {});
      if (!parsed.ok) return bad(parsed.error);
      const dup = await db.select({ id: donors.id }).from(donors).where(eq(donors.phone, parsed.data.phone));
      if (dup.length > 0) return bad("এই মোবাইল নম্বরে আগেই ডোনার আছে।", 409);
      await db.insert(donors).values({ ...parsed.data, status: "approved", addedBy: "admin" });
      await logActivity(me.email, "add_donor", parsed.data.phone, parsed.data.name);
      return NextResponse.json({ success: true });
    } catch (err) {
      console.error("Admin add donor error:", err);
      return bad("সার্ভার ত্রুটি", 500);
    }
  }

  // PATCH { id, action: approve | reject | restore | update, ...fields }
  async function PATCH(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    try {
      const body = await req.json();
      const id = Number(body.id);
      if (!Number.isInteger(id)) return bad("Invalid id");
      const now = new Date();

      if (body.action === "approve" || body.action === "reject") {
        const status = body.action === "approve" ? "approved" : "rejected";
        await db.update(donors).set({ status, updatedAt: now }).where(eq(donors.id, id));
        await logActivity(me.email, body.action, String(id));
      } else if (body.action === "restore") {
        await db.update(donors).set({ deletedAt: null, updatedAt: now }).where(eq(donors.id, id));
        await logActivity(me.email, "restore_donor", String(id));
      } else if (body.action === "set_area") {
        const { division, district, upazila } = body;
        if (!isValidLocation(division, district, upazila)) return bad("বিভাগ, জেলা ও থানা সঠিকভাবে নির্বাচন করুন।");
        await db.update(donors).set({ division, district, upazila, updatedAt: now }).where(eq(donors.id, id));
        await logActivity(me.email, "set_donor_area", String(id), `${upazila}, ${district}`);
      } else if (body.action === "update") {
        const parsed = parseDonor(body);
        if (!parsed.ok) return bad(parsed.error);
        const dup = await db
          .select({ id: donors.id })
          .from(donors)
          .where(and(eq(donors.phone, parsed.data.phone), ne(donors.id, id)));
        if (dup.length > 0) return bad("এই মোবাইল নম্বরে আরেকজন ডোনার আছে।", 409);
        await db.update(donors).set({ ...parsed.data, updatedAt: now }).where(eq(donors.id, id));
        await logActivity(me.email, "edit_donor", String(id), parsed.data.name);
      } else {
        return bad("Invalid action");
      }
      return NextResponse.json({ success: true });
    } catch (err) {
      console.error("Admin donor patch error:", err);
      return bad("সার্ভার ত্রুটি", 500);
    }
  }

  // DELETE ?id=1            -> move to trash (soft delete, can be restored)
  // DELETE ?id=1&permanent=1 -> permanent delete (owner only)
  async function DELETE(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!Number.isInteger(id)) return bad("Invalid id");

    if (req.nextUrl.searchParams.get("permanent") === "1") {
      if (me.role !== "owner") return bad("শুধু মালিক (Owner) স্থায়ীভাবে মুছতে পারবেন।", 403);
      await db.delete(donors).where(eq(donors.id, id));
      await logActivity(me.email, "purge_donor", String(id));
    } else {
      await db.update(donors).set({ deletedAt: new Date() }).where(eq(donors.id, id));
      await logActivity(me.email, "trash_donor", String(id));
    }
    return NextResponse.json({ success: true });
  }
  return { GET, POST, PATCH, DELETE };
})();

// ───── /donors-export ─────
const h_donors_export = (() => {
  async function GET(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return NextResponse.json({ error: "অননুমোদিত" }, { status: 401 });
    const rows = await db.select().from(donors).where(isNull(donors.deletedAt)).orderBy(desc(donors.createdAt));
    const csv = toCsv([
      ["name", "phone", "bloodGroup", "division", "district", "upazila", "address", "lastDonationDate", "isSmoker", "age", "status", "available", "addedBy", "createdAt", "hasChronicDisease", "hasInfectiousDisease"],
      ...rows.map((d) => [
        d.name, d.phone, d.bloodGroup, d.division, d.district, d.upazila, d.address ?? "", d.lastDonationDate ?? "",
        d.isSmoker ? "yes" : "no", d.age ?? "", d.status, d.available ? "yes" : "no", d.addedBy, d.createdAt.toISOString(), d.hasChronicDisease ? "yes" : "no", d.hasInfectiousDisease ? "yes" : "no",
      ]),
    ]);
    await logActivity(me.email, "export_donors", String(rows.length));
    return new NextResponse("\uFEFF" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="donors-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  }
  return { GET };
})();

// ───── /donors-import ─────
const h_donors_import = (() => {
  const yes = (v: unknown) => ["yes", "y", "true", "1", "হ্যাঁ", "ha"].includes(String(v ?? "").trim().toLowerCase());

  // Body: { rows: [{ name, phone, bloodGroup, division, district, upazila, lastDonationDate, isSmoker, age }] }
  async function POST(req: NextRequest) {
    const me = await requireOwner(req);
    if (!me) return NextResponse.json({ error: "শুধু মালিক (Owner) ইমপোর্ট করতে পারবেন।" }, { status: 403 });
    try {
      const { rows } = (await req.json()) as { rows?: Record<string, string>[] };
      if (!Array.isArray(rows) || rows.length === 0) return NextResponse.json({ error: "কোনো ডাটা নেই।" }, { status: 400 });
      if (rows.length > 1000) return NextResponse.json({ error: "একবারে সর্বোচ্চ ১০০০ সারি ইমপোর্ট করা যাবে।" }, { status: 400 });

      const valid: DonorInput[] = [];
      const errors: { row: number; error: string }[] = [];
      const seen = new Set<string>();

      rows.forEach((r, i) => {
        const parsed = parseDonor({ ...r, isSmoker: yes(r.isSmoker), hasChronicDisease: yes(r.hasChronicDisease), hasInfectiousDisease: yes(r.hasInfectiousDisease) }, true);
        if (!parsed.ok) return errors.push({ row: i + 2, error: parsed.error });
        if (seen.has(parsed.data.phone)) return errors.push({ row: i + 2, error: "ফাইলে ডুপ্লিকেট নম্বর" });
        seen.add(parsed.data.phone);
        valid.push(parsed.data);
      });

      const existing = valid.length
        ? await db.select({ phone: donors.phone }).from(donors).where(inArray(donors.phone, valid.map((v) => v.phone)))
        : [];
      const existSet = new Set(existing.map((e) => e.phone));
      const toInsert = valid.filter((v) => !existSet.has(v.phone));
      existSet.forEach((p) => errors.push({ row: 0, error: `আগেই আছে: ${p}` }));

      if (toInsert.length) {
        await db.insert(donors).values(toInsert.map((v) => ({ ...v, status: "approved", addedBy: "import" })));
      }
      await logActivity(me.email, "import_donors", String(toInsert.length), `${errors.length} skipped`);
      return NextResponse.json({ success: true, inserted: toInsert.length, skipped: errors.length, errors: errors.slice(0, 30) });
    } catch (err) {
      console.error("Import error:", err);
      return NextResponse.json({ error: "সার্ভার ত্রুটি" }, { status: 500 });
    }
  }
  return { POST };
})();

// ───── /requests ─────
const h_requests = (() => {
  const unauthorized = () => NextResponse.json({ error: "অননুমোদিত" }, { status: 401 });

  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return unauthorized();
    const rows = await db.select().from(bloodRequests).orderBy(desc(bloodRequests.createdAt)).limit(300);
    const ids = rows.map((r) => r.id);
    const counts = ids.length
      ? await db.select({ id: requestResponses.requestId, c: sql<number>`count(*)::int` }).from(requestResponses).where(inArray(requestResponses.requestId, ids)).groupBy(requestResponses.requestId)
      : [];
    const cmap = new Map(counts.map((c) => [c.id, c.c]));
    return NextResponse.json({ requests: rows.map((r) => ({ ...r, respondedCount: cmap.get(r.id) ?? 0 })) });
  }

  // PATCH { id, status: "open" | "closed" }  অথবা  { id, progress, note? }
  async function PATCH(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const { id, status, progress, note } = await req.json();
    if (progress !== undefined) {
      if (!Number.isInteger(Number(id)) || !isProgress(progress)) return NextResponse.json({ error: "Invalid" }, { status: 400 });
      const [r] = await db.select().from(bloodRequests).where(eq(bloodRequests.id, Number(id)));
      if (!r) return NextResponse.json({ error: "পাওয়া যায়নি" }, { status: 404 });
      let msg: string | null = typeof note === "string" && note.trim() ? note.trim().slice(0, 200) : null;
      if (progress === "donors_notified") {
        const n = await notifyDonors(r);
        msg = msg ?? `${n} জন মিলে যাওয়া ডোনারকে জানানো হয়েছে`;
      }
      await setProgress(r.id, progress, me.email, msg);
      await logActivity(me.email, `request_progress_${progress}`, String(r.id));
      return NextResponse.json({ success: true });
    }
    if (!Number.isInteger(Number(id)) || !["open", "closed"].includes(status)) {
      return NextResponse.json({ error: "Invalid" }, { status: 400 });
    }
    await db.update(bloodRequests).set({ status, closedAt: status === "closed" ? new Date() : null }).where(eq(bloodRequests.id, Number(id)));
    if (status === "closed") await finalizeOffers(Number(id), false);
    await logActivity(me.email, `request_${status}`, String(id));
    return NextResponse.json({ success: true });
  }

  async function DELETE(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    await db.delete(bloodRequests).where(eq(bloodRequests.id, id));
    await logActivity(me.email, "delete_request", String(id));
    return NextResponse.json({ success: true });
  }
  return { GET, PATCH, DELETE };
})();

// ───── /hero (হোম পেজের ব্যানার ছবি, ১:১) ─────
const h_hero = (() => {
  const unauthorized = () => NextResponse.json({ error: "অননুমোদিত" }, { status: 401 });
  async function GET(req: NextRequest) {
    if (!(await requireAdmin(req))) return unauthorized();
    return NextResponse.json({ version: await getHeroVersion() });
  }
  async function POST(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    const body = await req.json().catch(() => ({}));
    const img = typeof body.imageData === "string" ? body.imageData : "";
    if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > 1_500_000) {
      return NextResponse.json({ error: "ছবি সঠিক নয় বা অনেক বড়।" }, { status: 400 });
    }
    try {
      await setHeroImage(img);
      await logActivity(me.email, "hero_set");
    } catch (e) {
      console.error("Hero save failed:", e);
      return NextResponse.json({ error: "ছবি সংরক্ষণ করা যায়নি।" }, { status: 500 });
    }
    return NextResponse.json({ success: true, version: await getHeroVersion() });
  }
  async function DELETE(req: NextRequest) {
    const me = await requireAdmin(req);
    if (!me) return unauthorized();
    await setHeroImage(null);
    await logActivity(me.email, "hero_remove");
    return NextResponse.json({ success: true, version: null });
  }
  return { GET, POST, DELETE };
})();

const routes: Record<string, Partial<Record<Method, Handler>>> = {
  "hero": h_hero,
  "stats": h_stats,
  "logs": h_logs,
  "shortage": h_shortage,
  "settings": h_settings,
  "hospitals": h_hospitals,
  "news": h_news,
  "smart": h_smart,
  "ambulances": h_ambulances,
  "auth": h_auth,
  "donors": h_donors,
  "donors-export": h_donors_export,
  "donors-import": h_donors_import,
  "requests": h_requests,
};

async function dispatch(method: Method, req: NextRequest, ctx: Ctx): Promise<Response> {
  const { section } = await ctx.params;
  const handler = routes[section]?.[method];
  if (!handler) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return handler(req);
}

export async function GET(req: NextRequest, ctx: Ctx) {
  return dispatch("GET", req, ctx);
}
export async function POST(req: NextRequest, ctx: Ctx) {
  return dispatch("POST", req, ctx);
}
export async function PATCH(req: NextRequest, ctx: Ctx) {
  return dispatch("PATCH", req, ctx);
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  return dispatch("DELETE", req, ctx);
}
