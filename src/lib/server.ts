import { and, eq, inArray, isNull, sql, count, SQL, desc, lt } from "drizzle-orm";
import { randomInt } from "crypto";
import { db } from "@/db";
import { bloodRequests, donors, requestEvents, smartOffers, activityLog, appSettings, hospitals, requestResponses, smartMessages, transportTasks } from "@/db/schema";
import { isProgress, PROGRESS_LABEL, Progress, donorsFor, BLOOD_GROUPS, daysSince, stepIndex } from "@/lib/utils";
import { sendSms, hit, logActivity } from "@/lib/auth";
import { AnyPgColumn } from "drizzle-orm/pg-core";
import { LOCATIONS } from "@/data/locations";
import { parsePhone } from "@/lib/validation";

// ───── request-progress.ts ─────────────────────────────────────────
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 0/O/1/I বাদ

export function newTrackingCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `FBB-${s}`;
}

export async function addEvent(requestId: number, status: string, note?: string | null, actor = "system") {
  await db.insert(requestEvents).values({ requestId, status, note: note ?? null, actor });
}

/** দান সম্পন্ন/বাতিল হলে স্মার্ট অফারগুলো গুছিয়ে ফেলে: নিশ্চিত ডোনার → completed (শেষ রক্তদানের তারিখ আপডেট), বাকিরা → expired। */
export async function finalizeOffers(requestId: number, donated: boolean) {
  try {
    if (donated) {
      const conf = await db.select({ id: smartOffers.id, donorId: smartOffers.donorId }).from(smartOffers).where(and(eq(smartOffers.requestId, requestId), eq(smartOffers.status, "confirmed")));
      if (conf.length) {
        const today = new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);
        await db.update(smartOffers).set({ status: "completed", updatedAt: new Date() }).where(inArray(smartOffers.id, conf.map((c) => c.id)));
        await db.update(donors).set({ lastDonationDate: today, updatedAt: new Date() }).where(inArray(donors.id, conf.map((c) => c.donorId)));
      }
      const [{ c }] = await db.select({ c: count() }).from(smartOffers).where(and(eq(smartOffers.requestId, requestId), eq(smartOffers.status, "completed")));
      await db.update(bloodRequests).set({ fulfilledUnits: sql`greatest(${bloodRequests.fulfilledUnits}, ${Number(c)})` }).where(eq(bloodRequests.id, requestId));
    }
    await db
      .update(smartOffers)
      .set({ status: "expired", updatedAt: new Date() })
      .where(and(eq(smartOffers.requestId, requestId), inArray(smartOffers.status, ["notified", "committed", "confirmed"])));
  } catch (e) {
    console.error("finalizeOffers failed:", e);
  }
}

/** Progress বদলায় + টাইমলাইনে ইভেন্ট যোগ করে। donation_completed / rejected হলে অনুরোধ বন্ধ হয়ে যায়। */
export async function setProgress(requestId: number, to: Progress, actor: string, note?: string | null) {
  if (!isProgress(to)) return false;

  const set: Partial<typeof bloodRequests.$inferInsert> = {
    progress: to,
    progressUpdatedAt: new Date(),
  };

  const closing = to === "donation_completed" || to === "rejected";

  if (closing) {
    set.status = "closed";
    set.closedAt = new Date();
  } else {
    set.status = "open";
    set.closedAt = null;
  }

  await db.update(bloodRequests).set(set).where(eq(bloodRequests.id, requestId));

  if (to === "donation_completed") {
    await db
      .update(bloodRequests)
      .set({
        outcome: sql<string>`coalesce(${bloodRequests.outcome}, 'fulfilled')`,
      })
      .where(eq(bloodRequests.id, requestId));
  }

  await addEvent(requestId, to, note, actor);

  if (closing) await finalizeOffers(requestId, to === "donation_completed");

  return true;
}

/** একই জেলার, সামঞ্জস্যপূর্ণ গ্রুপের, প্রস্তুত (available + ৯০ দিন পেরোনো) ডোনার। */
export async function matchingDonorPhones(bloodGroup: string, district: string, limit = 20) {
  return db
    .select({ phone: donors.phone })
    .from(donors)
    .where(
      and(
        isNull(donors.deletedAt),
        eq(donors.status, "approved"),
        eq(donors.available, true),
        eq(donors.hasChronicDisease, false),
        eq(donors.hasInfectiousDisease, false),
        eq(donors.district, district),
        inArray(donors.bloodGroup, donorsFor(bloodGroup)),
        sql`(${donors.lastDonationDate} IS NULL OR ${donors.lastDonationDate} <= CURRENT_DATE - 90)`
      )
    )
    .limit(limit);
}

/** অ্যাডমিন "ডোনারদের জানানো হয়েছে" ধাপে গেলে: মিলে যাওয়া ডোনারদের সংখ্যা সেভ হয়, SMS চালু থাকলে (আগে না গিয়ে থাকলে) SMS যায়। */
export async function notifyDonors(r: typeof bloodRequests.$inferSelect): Promise<number> {
  const matches = await matchingDonorPhones(r.bloodGroup, r.district);
  if (process.env.NOTIFY_DONORS_SMS === "true" && r.notifiedCount === 0 && matches.length) {
    const site = process.env.NEXT_PUBLIC_SITE_URL || "";
    const msg = `জরুরি: ${r.bloodGroup} রক্ত লাগবে - ${r.hospital}, ${r.upazila}। বিস্তারিত: ${site}/requests`;
    await Promise.allSettled(matches.map((m) => sendSms(m.phone, msg)));
  }
  if (matches.length !== r.notifiedCount) {
    await db.update(bloodRequests).set({ notifiedCount: matches.length }).where(eq(bloodRequests.id, r.id));
  }
  return matches.length;
}

export const progressNote = (p: Progress) => PROGRESS_LABEL[p];

// ───── shortage.ts ─────────────────────────────────────────────────
/** ধরে নেওয়া হয়: যোগ্য ডোনারদের প্রায় অর্ধেক বাস্তবে সাড়া দিতে পারেন। */
export const RESPONSE_RATE = 0.5;
export const WINDOW_DAYS = 30;

export type Level = "critical" | "warning" | "ok";
export type By = "district" | "upazila";

export type AlertRow = {
  key: string;
  label: string;
  division: string;
  district: string;
  upazila: string | null;
  bloodGroup: string;
  /** শেষ ৩০ দিনের চাহিদা (ব্যাগ) */
  demand30: number;
  /** তার আগের ৩০ দিনের চাহিদা */
  prev30: number;
  /** এখন চালু অনুরোধের ব্যাগ */
  openUnits: number;
  /** আগামী ৩০ দিনের পূর্বাভাস */
  predicted: number;
  /** সামঞ্জস্যপূর্ণ গ্রুপের যোগ্য ডোনার (ঐ এলাকায়) */
  compatible: number;
  /** একই গ্রুপের যোগ্য ডোনার */
  exact: number;
  /** compatible * RESPONSE_RATE */
  effective: number;
  need: number;
  gap: number;
  level: Level;
};

export type AreaRow = {
  key: string;
  label: string;
  division: string;
  district: string;
  upazila: string | null;
  total: number;
  eligible: number;
  byGroup: Record<string, { total: number; eligible: number; demand30: number }>;
};

export type ShortageReport = {
  generatedAt: string;
  by: By;
  summary: { critical: number; warning: number; openUnits: number; totalDonors: number; eligibleDonors: number };
  alerts: AlertRow[];
  groups: { bloodGroup: string; total: number; eligible: number; demand30: number; openUnits: number; predicted: number }[];
  areas: AreaRow[];
};

const LEVEL_ORDER: Record<Level, number> = { critical: 0, warning: 1, ok: 2 };

export function levelFor(effective: number, need: number): Level {
  if (need <= 0) return "ok";
  if (effective < need) return "critical";
  if (effective < need * 2) return "warning";
  return "ok";
}

export function predictDemand(last30: number, prev30: number): number {
  return Math.round(last30 * 0.7 + prev30 * 0.3);
}

export async function computeShortage(opts: { by?: By; division?: string; district?: string } = {}): Promise<ShortageReport> {
  const by: By = opts.by === "upazila" && opts.district ? "upazila" : "district";
  const areaCond = (t: { division: AnyPgColumn; district: AnyPgColumn }) => {
    const c: SQL[] = [];
    if (opts.division) c.push(eq(t.division, opts.division));
    if (opts.district) c.push(eq(t.district, opts.district));
    return c;
  };

  const eligibleSql = sql`(${donors.lastDonationDate} IS NULL OR ${donors.lastDonationDate} <= CURRENT_DATE - 90)`;
  const readySql = and(eq(donors.available, true), eq(donors.hasChronicDisease, false), eq(donors.hasInfectiousDisease, false), eligibleSql);
  const live = and(isNull(donors.deletedAt), eq(donors.status, "approved"), ...areaCond(donors));

  const [supply, demand] = await Promise.all([
    db
      .select({
        division: donors.division,
        district: donors.district,
        upazila: donors.upazila,
        bg: donors.bloodGroup,
        total: count(),
        eligible: sql<number>`count(*) filter (where ${readySql})::int`,
      })
      .from(donors)
      .where(live)
      .groupBy(donors.division, donors.district, donors.upazila, donors.bloodGroup),
    db
      .select({
        division: bloodRequests.division,
        district: bloodRequests.district,
        upazila: bloodRequests.upazila,
        bg: bloodRequests.bloodGroup,
        last30: sql<number>`coalesce(sum(case when ${bloodRequests.createdAt} >= now() - interval '30 days' then ${bloodRequests.units} else 0 end),0)::int`,
        prev30: sql<number>`coalesce(sum(case when ${bloodRequests.createdAt} < now() - interval '30 days' and ${bloodRequests.createdAt} >= now() - interval '60 days' then ${bloodRequests.units} else 0 end),0)::int`,
        open: sql<number>`coalesce(sum(case when ${bloodRequests.status} = 'open' and ${bloodRequests.neededDate} >= CURRENT_DATE then ${bloodRequests.units} else 0 end),0)::int`,
      })
      .from(bloodRequests)
      .where(
        and(
          sql`${bloodRequests.progress} <> 'rejected'`,
          sql`${bloodRequests.createdAt} >= now() - interval '60 days'`,
          ...areaCond(bloodRequests)
        )
      )
      .groupBy(bloodRequests.division, bloodRequests.district, bloodRequests.upazila, bloodRequests.bloodGroup),
  ]);

  const keyOf = (division: string, district: string, upazila: string) => (by === "upazila" ? `${division}|${district}|${upazila}` : `${division}|${district}`);
  const labelOf = (district: string, upazila: string) => (by === "upazila" ? `${upazila}, ${district}` : district);

  const areas = new Map<string, AreaRow>();
  const ensure = (division: string, district: string, upazila: string) => {
    const key = keyOf(division, district, upazila);
    let a = areas.get(key);
    if (!a) {
      a = { key, label: labelOf(district, upazila), division, district, upazila: by === "upazila" ? upazila : null, total: 0, eligible: 0, byGroup: {} };
      for (const g of BLOOD_GROUPS) a.byGroup[g] = { total: 0, eligible: 0, demand30: 0 };
      areas.set(key, a);
    }
    return a;
  };

  for (const s of supply) {
    const a = ensure(s.division, s.district, s.upazila);
    const g = a.byGroup[s.bg];
    if (!g) continue;
    g.total += Number(s.total);
    g.eligible += Number(s.eligible);
    a.total += Number(s.total);
    a.eligible += Number(s.eligible);
  }

  type D = { last30: number; prev30: number; open: number };
  const dmap = new Map<string, Record<string, D>>();
  for (const d of demand) {
    const a = ensure(d.division, d.district, d.upazila);
    const per = dmap.get(a.key) ?? {};
    const cur = per[d.bg] ?? { last30: 0, prev30: 0, open: 0 };
    cur.last30 += d.last30;
    cur.prev30 += d.prev30;
    cur.open += d.open;
    per[d.bg] = cur;
    dmap.set(a.key, per);
    if (a.byGroup[d.bg]) a.byGroup[d.bg].demand30 += d.last30;
  }

  const alerts: AlertRow[] = [];
  const groupAgg = new Map<string, { total: number; eligible: number; demand30: number; openUnits: number; predicted: number }>();
  for (const g of BLOOD_GROUPS) groupAgg.set(g, { total: 0, eligible: 0, demand30: 0, openUnits: 0, predicted: 0 });

  for (const a of areas.values()) {
    for (const g of BLOOD_GROUPS) {
      const sg = a.byGroup[g];
      const agg = groupAgg.get(g)!;
      agg.total += sg.total;
      agg.eligible += sg.eligible;
      const d = dmap.get(a.key)?.[g];
      if (!d) continue;
      const predicted = predictDemand(d.last30, d.prev30);
      agg.demand30 += d.last30;
      agg.openUnits += d.open;
      agg.predicted += predicted;
      const need = Math.max(predicted, d.open);
      if (need <= 0) continue;
      const compatible = donorsFor(g).reduce((n, dg) => n + a.byGroup[dg].eligible, 0);
      const effective = compatible * RESPONSE_RATE;
      const level = levelFor(effective, need);
      if (level === "ok") continue;
      alerts.push({
        key: `${a.key}|${g}`,
        label: a.label,
        division: a.division,
        district: a.district,
        upazila: a.upazila,
        bloodGroup: g,
        demand30: d.last30,
        prev30: d.prev30,
        openUnits: d.open,
        predicted,
        compatible,
        exact: sg.eligible,
        effective,
        need,
        gap: Math.max(0, Math.ceil(need - effective)),
        level,
      });
    }
  }
  alerts.sort((x, y) => LEVEL_ORDER[x.level] - LEVEL_ORDER[y.level] || y.gap - x.gap || y.need - x.need);

  const areaList = [...areas.values()].sort((x, y) => x.label.localeCompare(y.label));
  const totalDonors = areaList.reduce((n, a) => n + a.total, 0);
  const eligibleDonors = areaList.reduce((n, a) => n + a.eligible, 0);
  const openUnits = [...groupAgg.values()].reduce((n, g) => n + g.openUnits, 0);

  return {
    generatedAt: new Date().toISOString(),
    by,
    summary: {
      critical: alerts.filter((a) => a.level === "critical").length,
      warning: alerts.filter((a) => a.level === "warning").length,
      openUnits,
      totalDonors,
      eligibleDonors,
    },
    alerts,
    groups: BLOOD_GROUPS.map((bloodGroup) => ({ bloodGroup, ...groupAgg.get(bloodGroup)! })),
    areas: areaList,
  };
}

// ───── smart.ts (AI matching, trust, simulator, outcomes, transport, impact) ─────
type Req = typeof bloodRequests.$inferSelect;
type Don = typeof donors.$inferSelect;
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; status?: number };
const fail = (error: string, status = 400) => ({ ok: false as const, error, status });
const arr = (s?: string | null): string[] => {
  try {
    const v = JSON.parse(s || "[]");
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
};
const dhakaToday = () => new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);

// ───── Settings ────────────────────────────────────────────────────
async function getSetting(key: string, def: string) {
  try {
    const [r] = await db.select().from(appSettings).where(eq(appSettings.key, key));
    return r ? r.value : def;
  } catch {
    return def;
  }
}
async function putSetting(key: string, value: string) {
  const v = { key, value, updatedAt: new Date() };
  await db.insert(appSettings).values(v).onConflictDoUpdate({ target: appSettings.key, set: v });
}
export async function getSmartSettings() {
  const commit = Number(await getSetting("smart_commit_minutes", "60"));
  return {
    autoDispatch: (await getSetting("smart_auto_dispatch", "false")) === "true",
    commitMinutes: Math.min(240, Math.max(10, Number.isFinite(commit) ? commit : 60)),
  };
}
export async function setSmartSettings(b: { autoDispatch?: unknown; commitMinutes?: unknown }) {
  if (typeof b.autoDispatch === "boolean") await putSetting("smart_auto_dispatch", b.autoDispatch ? "true" : "false");
  if (b.commitMinutes !== undefined) {
    const n = Math.round(Number(b.commitMinutes));
    if (n >= 10 && n <= 240) await putSetting("smart_commit_minutes", String(n));
  }
}

// ───── Fairness helpers (Dhaka time) ───────────────────────────────
export const dhakaHour = (d = new Date()) => new Date(d.getTime() + 6 * 3600e3).getUTCHours();
export const inQuiet = (h: number, from: number, to: number) => (from === to ? false : from < to ? h >= from && h < to : h >= from || h < to);

// ───── Donor history / load ────────────────────────────────────────
type Hist = { total: number; accepted: number; completed: number; noShow: number; avgMin: number | null };
type Load = { n24: number; n7: number; busy: number; pending: number };

async function donorStats(ids: number[], exceptRequest: number) {
  const hist = new Map<number, Hist>();
  const load = new Map<number, Load>();
  if (!ids.length) return { hist, load };
  const o = smartOffers;
  const openReq = sql`exists (select 1 from blood_requests br where br.id = ${o.requestId} and br.status = 'open')`;
  const rows = await db
    .select({
      id: o.donorId,
      total: sql<number>`count(*)::int`,
      accepted: sql<number>`count(*) filter (where ${o.status} in ('committed','confirmed','completed') or (${o.status} = 'expired' and ${o.respondedAt} is not null))::int`,
      completed: sql<number>`count(*) filter (where ${o.status} = 'completed')::int`,
      noShow: sql<number>`count(*) filter (where ${o.status} = 'expired' and ${o.respondedAt} is not null)::int`,
      avgMin: sql<string | null>`avg(extract(epoch from (${o.respondedAt} - ${o.notifiedAt})) / 60) filter (where ${o.respondedAt} is not null)`,
      n24: sql<number>`count(*) filter (where ${o.notifiedAt} >= now() - interval '24 hours')::int`,
      n7: sql<number>`count(*) filter (where ${o.notifiedAt} >= now() - interval '7 days')::int`,
      busy: sql<number>`count(*) filter (where ${o.status} in ('committed','confirmed') and ${o.requestId} <> ${exceptRequest} and ${openReq})::int`,
      pending: sql<number>`count(*) filter (where ${o.status} = 'notified' and ${o.requestId} <> ${exceptRequest} and ${openReq})::int`,
    })
    .from(o)
    .where(inArray(o.donorId, ids))
    .groupBy(o.donorId);
  for (const r of rows) {
    hist.set(r.id, { total: r.total, accepted: r.accepted, completed: r.completed, noShow: r.noShow, avgMin: r.avgMin === null ? null : Number(r.avgMin) });
    load.set(r.id, { n24: r.n24, n7: r.n7, busy: r.busy, pending: r.pending });
  }
  return { hist, load };
}

// ───── 1/11. Intelligent + Explainable donor matching ──────────────
export function scoreDonor(d: Don, r: Req, h?: Hist, l?: Load) {
  let s = 0;
  const why: string[] = [];
  if (d.bloodGroup === r.bloodGroup) { s += 25; why.push(`ব্লাড গ্রুপ হুবহু মিলেছে (${d.bloodGroup})`); }
  else { s += 14; why.push(`সামঞ্জস্যপূর্ণ গ্রুপ (${d.bloodGroup} → ${r.bloodGroup})`); }
  if (d.upazila === r.upazila && d.district === r.district) { s += 30; why.push(`একই উপজেলা (${d.upazila}) — সবচেয়ে কাছে`); }
  else if (d.district === r.district) { s += 20; why.push(`একই জেলা (${d.district})`); }
  else { s += 8; why.push(`একই বিভাগ (${d.division})`); }
  s += 10;
  const days = daysSince(d.lastDonationDate);
  why.push("বর্তমানে available এবং রক্তদানের জন্য যোগ্য");
  if (days === null) { s += 5; why.push("প্রথমবারের ডোনার (পূর্ণ বিশ্রামে)"); }
  else {
    const b = Math.min(10, Math.floor((days - 90) / 30));
    if (b > 0) { s += b; why.push(`শেষ রক্তদানের ${days} দিন পার — পুরোপুরি প্রস্তুত`); }
  }
  if (h && h.total > 0) {
    if (h.avgMin !== null && h.avgMin <= 30) { s += 12; why.push(`আগের অনুরোধে গড়ে ~${Math.round(h.avgMin)} মিনিটে সাড়া দিয়েছেন`); }
    else if (h.avgMin !== null && h.avgMin <= 120) { s += 6; why.push(`আগের অনুরোধে গড়ে ~${Math.round(h.avgMin)} মিনিটে সাড়া দিয়েছেন`); }
    if (h.completed > 0) { s += Math.min(8, h.completed * 4); why.push(`প্ল্যাটফর্মে ${h.completed} বার রক্ত দিয়েছেন`); }
    if (h.noShow > 0) { s -= 6 * h.noShow; why.push(`আগে ${h.noShow} বার কমিটমেন্ট নিশ্চিত করেননি (পয়েন্ট কমেছে)`); }
  } else { s += 4; why.push("নতুন — আগের রেসপন্স রেকর্ড নেই"); }
  if (l) {
    if (l.n24 > 0) { s -= 8 * l.n24; why.push(`গত ২৪ ঘণ্টায় ${l.n24} বার নোটিফিকেশন পেয়েছেন — অগ্রাধিকার কমানো হয়েছে`); }
    else if (l.n7 > 0) { s -= 3 * l.n7; why.push(`এই সপ্তাহে ${l.n7} বার নোটিফিকেশন পেয়েছেন — সামান্য অগ্রাধিকার কমেছে`); }
    if (l.pending > 0) { s -= 15; why.push("অন্য একটি অনুরোধেও নোটিফাই করা আছে"); }
  }
  return { score: Math.max(0, Math.min(100, s)), reasons: why };
}

async function scoreCandidates(r: Req) {
  const pool = await db
    .select()
    .from(donors)
    .where(
      and(
        isNull(donors.deletedAt), eq(donors.status, "approved"), eq(donors.available, true),
        eq(donors.hasChronicDisease, false), eq(donors.hasInfectiousDisease, false),
        eq(donors.division, r.division), inArray(donors.bloodGroup, donorsFor(r.bloodGroup)),
        sql`(${donors.lastDonationDate} IS NULL OR ${donors.lastDonationDate} <= CURRENT_DATE - 90)`
      )
    )
    .limit(1500);
  const { hist, load } = await donorStats(pool.map((d) => d.id), r.id);
  const existing = new Map((await db.select().from(smartOffers).where(eq(smartOffers.requestId, r.id))).map((o) => [o.donorId, o]));
  const hour = dhakaHour();
  return pool
    .map((d) => {
      const l = load.get(d.id);
      const { score, reasons } = scoreDonor(d, r, hist.get(d.id), l);
      let skip: "existing" | "busy" | "quiet" | "limit" | null = null;
      if (existing.has(d.id)) skip = "existing";
      else if (l && l.busy > 0) skip = "busy";
      else if (inQuiet(hour, d.quietFrom, d.quietTo)) skip = "quiet";
      else if (l && (l.n24 >= 2 || l.n7 >= 6)) skip = "limit";
      return { d, score, reasons, skip, offer: existing.get(d.id) ?? null };
    })
    .sort((a, b) => b.score - a.score);
}

// ───── Outcome intelligence (statistical learning) ─────────────────
type Agg = { n: number; ok: number; hours: number[] };
async function outcomeRows() {
  return db
    .select()
    .from(bloodRequests)
    .where(and(eq(bloodRequests.status, "closed"), sql`${bloodRequests.progress} <> 'rejected'`, sql`${bloodRequests.createdAt} >= now() - interval '365 days'`))
    .limit(5000);
}
const resultOf = (r: Req) => r.outcome ?? (r.progress === "donation_completed" ? "fulfilled" : null);
function bump(m: Map<string, Agg>, k: string, r: Req, res: string) {
  const a = m.get(k) ?? { n: 0, ok: 0, hours: [] };
  a.n++;
  if (res === "fulfilled") {
    a.ok++;
    if (r.closedAt) a.hours.push((r.closedAt.getTime() - r.createdAt.getTime()) / 3600e3);
  }
  m.set(k, a);
}
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/** কতগুণ বেশি ডোনারকে নোটিফাই করা হবে — ইতিহাসে কঠিন (কম সফল) ধরনের অনুরোধে বেশি। */
async function poolMultiplier(r: Req) {
  const gd = { n: 0, ok: 0 };
  const g = { n: 0, ok: 0 };
  for (const x of await outcomeRows()) {
    const res = resultOf(x);
    if (!res || x.bloodGroup !== r.bloodGroup) continue;
    g.n++; if (res === "fulfilled") g.ok++;
    if (x.district === r.district) { gd.n++; if (res === "fulfilled") gd.ok++; }
  }
  const m = gd.n >= 5 ? gd : g.n >= 5 ? g : null;
  if (!m) return 2.5;
  const rate = m.ok / m.n;
  return rate < 0.5 ? 3.5 : rate < 0.75 ? 3 : 2.5;
}

export async function outcomes() {
  const rows = await outcomeRows();
  const byG = new Map<string, Agg>();
  const byD = new Map<string, Agg>();
  const reasons = new Map<string, number>();
  const all: Agg = { n: 0, ok: 0, hours: [] };
  const pending: Req[] = [];
  for (const r of rows) {
    const res = resultOf(r);
    if (!res) { pending.push(r); continue; }
    all.n++;
    if (res === "fulfilled") { all.ok++; if (r.closedAt) all.hours.push((r.closedAt.getTime() - r.createdAt.getTime()) / 3600e3); }
    else reasons.set(r.outcomeReason || "other", (reasons.get(r.outcomeReason || "other") ?? 0) + 1);
    bump(byG, r.bloodGroup, r, res);
    bump(byD, r.district, r, res);
  }
  const overallHours = avg(all.hours);
  const overallRate = all.n ? all.ok / all.n : null;
  const fmt = (m: Map<string, Agg>) =>
    [...m.entries()].map(([k, a]) => ({ key: k, n: a.n, rate: a.n ? a.ok / a.n : 0, hours: avg(a.hours) }));
  const groups = fmt(byG).sort((a, b) => a.key.localeCompare(b.key));
  const districts = fmt(byD).filter((d) => d.n >= 2).sort((a, b) => a.rate - b.rate).slice(0, 10);
  const insights: string[] = [];
  for (const g of groups) {
    if (g.n < 3) continue;
    if (overallHours && g.hours && g.hours > overallHours * 1.25) insights.push(`${g.key} গ্রুপের অনুরোধ পূরণে গড়ে ${g.hours.toFixed(1)} ঘণ্টা লাগছে (সামগ্রিক ${overallHours.toFixed(1)}) — এ গ্রুপের জন্য আগেভাগে বেশি ডোনার নোটিফাই করা হবে।`);
    if (overallRate !== null && g.rate < overallRate - 0.1) insights.push(`${g.key} গ্রুপের সফলতা ${Math.round(g.rate * 100)}% (সামগ্রিক ${Math.round(overallRate * 100)}%) — ডোনার রিক্রুটমেন্ট দরকার।`);
  }
  for (const d of districts.slice(0, 3)) if (d.rate < 0.6 && d.n >= 3) insights.push(`${d.key} জেলায় ${Math.round((1 - d.rate) * 100)}% অনুরোধ অপূর্ণ থাকছে।`);
  return {
    overall: { n: all.n, rate: overallRate, hours: overallHours },
    groups, districts, insights,
    reasons: [...reasons.entries()].map(([k, n]) => ({ reason: k, n })).sort((a, b) => b.n - a.n),
    pending: pending.slice(0, 20).map((r) => ({ id: r.id, patientName: r.patientName, bloodGroup: r.bloodGroup, district: r.district, hospital: r.hospital, units: r.units })),
    note: "এটি আপনার ডেটা থেকে হিসাব করা পরিসংখ্যানভিত্তিক শিক্ষা (সাফল্যের হার ও সময়); এর ভিত্তিতে ডিসপ্যাচে নোটিফাই করা ডোনারের সংখ্যা স্বয়ংক্রিয়ভাবে বাড়ে।",
  };
}

export async function setOutcome(id: number, outcome: string, reason: string | null, units: number, actor: string): Promise<Result> {
  if (!["fulfilled", "partial", "unfulfilled"].includes(outcome)) return fail("Invalid outcome");
  const [r] = await db.select().from(bloodRequests).where(eq(bloodRequests.id, id));
  if (!r) return fail("পাওয়া যায়নি", 404);
  const fu = Math.max(0, Math.min(r.units, Math.round(units) || 0));
  await db.update(bloodRequests).set({ outcome, outcomeReason: reason ? reason.slice(0, 60) : null, fulfilledUnits: outcome === "fulfilled" ? Math.max(fu, r.fulfilledUnits, r.units) : fu }).where(eq(bloodRequests.id, id));
  if (outcome === "fulfilled" && r.progress !== "donation_completed") await setProgress(id, "donation_completed", actor, "রক্ত পাওয়া গেছে");
  else if (r.status === "open") {
    await db.update(bloodRequests).set({ status: "closed", closedAt: new Date() }).where(eq(bloodRequests.id, id));
    await finalizeOffers(id, false);
  }
  await logActivity(actor, "request_outcome", String(id), outcome);
  return { ok: true };
}

// ───── 2/5. Trust score + fake/duplicate detection ─────────────────
export async function computeTrust(r: Req) {
  let s = 40;
  const flags: string[] = [];
  const plus = (n: number, t: string) => { s += n; flags.push(`+${n} ${t}`); };
  const minus = (n: number, t: string) => { s -= n; flags.push(`−${n} ${t}`); };
  let dup = false;
  if (r.otpVerified) plus(30, "মোবাইল OTP যাচাই হয়েছে"); else flags.push("০ OTP যাচাই হয়নি");

  const [acc] = await db.select({ createdAt: donors.createdAt }).from(donors).where(and(eq(donors.phone, r.contactPhone), isNull(donors.deletedAt)));
  if (acc) {
    const age = (Date.now() - acc.createdAt.getTime()) / 86400e3;
    if (age >= 30) plus(15, "অনুরোধকারীর অ্যাকাউন্ট ৩০+ দিনের পুরনো");
    else if (age >= 7) plus(8, "অনুরোধকারীর অ্যাকাউন্ট ৭+ দিনের");
    else plus(3, "অনুরোধকারীর অ্যাকাউন্ট নতুন");
  } else flags.push("০ নম্বরটি কোনো ডোনার অ্যাকাউন্টের সঙ্গে মেলেনি");

  const [hosp] = await db
    .select({ id: hospitals.id })
    .from(hospitals)
    .where(and(eq(hospitals.status, "approved"), eq(hospitals.district, r.district), sql`(position(lower(${hospitals.name}) in lower(${r.hospital})) > 0 or position(lower(${r.hospital}) in lower(${hospitals.name})) > 0)`))
    .limit(1);
  if (hosp) plus(20, "যাচাইকৃত হাসপাতালের নাম মিলেছে");
  if (r.note && /(dr\.?|doctor|ডাক্তার|ডাঃ|রেফারেন্স|reference|ref\b)/i.test(r.note)) plus(5, "ডাক্তার/রেফারেন্স উল্লেখ আছে");

  const prev = await db.select().from(bloodRequests).where(and(eq(bloodRequests.contactPhone, r.contactPhone), sql`${bloodRequests.id} <> ${r.id}`)).limit(200);
  const done = prev.filter((p) => p.progress === "donation_completed").length;
  const rej = prev.filter((p) => p.progress === "rejected").length;
  if (done > 0) plus(Math.min(10, done * 5), `আগের ${done} টি অনুরোধ সফলভাবে শেষ`);
  if (rej > 0) minus(Math.min(30, rej * 15), `আগে ${rej} টি অনুরোধ বাতিল হয়েছে`);
  const wk = prev.filter((p) => p.createdAt.getTime() > Date.now() - 7 * 86400e3);
  if (wk.length >= 3) minus(15, `৭ দিনে আরও ${wk.length} টি অনুরোধ`);
  if (new Set(wk.map((p) => p.patientName.trim().toLowerCase())).size >= 3) minus(15, "একই নম্বর থেকে একাধিক ভিন্ন রোগীর অনুরোধ");

  const dupRow = (await db.select({ id: bloodRequests.id }).from(bloodRequests).where(and(
    sql`${bloodRequests.id} <> ${r.id}`, eq(bloodRequests.bloodGroup, r.bloodGroup), eq(bloodRequests.district, r.district),
    sql`${bloodRequests.createdAt} >= now() - interval '48 hours'`,
    sql`(lower(${bloodRequests.patientName}) = lower(${r.patientName}) or (${bloodRequests.contactPhone} = ${r.contactPhone} and lower(${bloodRequests.hospital}) = lower(${r.hospital})))`
  )).limit(1))[0];
  if (dupRow) { dup = true; minus(25, `ডুপ্লিকেট অনুরোধ সন্দেহ (#${dupRow.id})`); }
  if (r.units > 10) minus(20, `অস্বাভাবিক বেশি ব্যাগ (${r.units})`);
  else if (r.units > 6) minus(10, `বেশি ব্যাগ (${r.units})`);
  if (new Date(r.neededDate).getTime() - Date.now() > 30 * 86400e3) minus(5, "প্রয়োজনের তারিখ ৩০ দিনের বেশি দূরে");
  if (r.note && /(https?:|www\.|\.com)/i.test(r.note)) minus(15, "নোটে লিংক আছে");

  const score = Math.max(0, Math.min(100, s));
  return { score, flags, review: score < 50 || dup };
}

export async function scoreRequest(id: number) {
  const [r] = await db.select().from(bloodRequests).where(eq(bloodRequests.id, id));
  if (!r) return null;
  const t = await computeTrust(r);
  const reviewStatus = r.reviewStatus === "cleared" ? "cleared" : t.review ? "review" : "ok";
  await db.update(bloodRequests).set({ trustScore: t.score, trustFlags: JSON.stringify(t.flags), reviewStatus }).where(eq(bloodRequests.id, id));
  return { ...t, reviewStatus };
}

export async function trustReview(id: number, action: string, actor: string): Promise<Result> {
  if (action === "recompute") { await scoreRequest(id); return { ok: true }; }
  if (action === "clear") {
    await db.update(bloodRequests).set({ reviewStatus: "cleared" }).where(eq(bloodRequests.id, id));
    await addEvent(id, "review_cleared", "অ্যাডমিন যাচাই করে অনুমোদন দিয়েছেন", actor);
  } else if (action === "reject") {
    await db.update(bloodRequests).set({ reviewStatus: "review" }).where(eq(bloodRequests.id, id));
    await setProgress(id, "rejected", actor, "সন্দেহজনক/ভুয়া অনুরোধ হিসেবে বাতিল");
  } else return fail("Invalid");
  await logActivity(actor, `trust_${action}`, String(id));
  return { ok: true };
}

/** অনুরোধ জমা হওয়ার পর: ট্রাস্ট স্কোর + (চালু থাকলে ও নিরাপদ হলে) অটো-ডিসপ্যাচ। কখনো throw করে না। */
export async function onRequestCreated(id: number) {
  try {
    const t = await scoreRequest(id);
    if (t && t.reviewStatus === "ok" && t.score >= 70 && (await getSmartSettings()).autoDispatch) await dispatch(id, "system");
  } catch (e) {
    console.error("onRequestCreated failed:", e);
  }
}

// ───── 3/4/6. Optimizer + commitment + fairness dispatch ───────────
async function offerCounts(requestId: number) {
  const rows = await db.select({ s: smartOffers.status, c: sql<number>`count(*)::int` }).from(smartOffers).where(eq(smartOffers.requestId, requestId)).groupBy(smartOffers.status);
  const m: Record<string, number> = {};
  for (const r of rows) m[r.s] = r.c;
  return m;
}

export async function dispatch(id: number, actor: string, force = false): Promise<Result<{ created: number; skipped: Record<string, number>; remaining: number; byArea: Record<string, number> }>> {
  const [r] = await db.select().from(bloodRequests).where(eq(bloodRequests.id, id));
  if (!r) return fail("পাওয়া যায়নি", 404);
  if (r.status !== "open" || r.progress === "rejected" || r.progress === "donation_completed") return fail("অনুরোধটি আর চালু নেই");
  if (r.reviewStatus === "review" && !force) return fail("অনুরোধটি ট্রাস্ট রিভিউতে আছে — আগে যাচাই করুন");
  const oc = await offerCounts(id);
  const covered = (oc.committed ?? 0) + (oc.confirmed ?? 0) + (oc.completed ?? 0);
  const remaining = Math.max(0, r.units - covered);
  if (remaining === 0) return { ok: true, created: 0, skipped: {}, remaining: 0, byArea: {} };
  const mult = await poolMultiplier(r);
  const want = Math.min(15, Math.max(0, Math.ceil(remaining * mult) - (oc.notified ?? 0)));
  if (want === 0) return { ok: true, created: 0, skipped: { already_pending: oc.notified ?? 0 }, remaining, byArea: {} };

  const cands = await scoreCandidates(r);
  const skipped: Record<string, number> = {};
  for (const c of cands) if (c.skip) skipped[c.skip] = (skipped[c.skip] ?? 0) + 1;
  const free = cands.filter((c) => !c.skip);
  // এলাকাভিত্তিক ভারসাম্য: এক উপজেলা থেকে সর্বোচ্চ অর্ধেক, তারপর বাকি জায়গা পূরণ
  const cap = Math.max(2, Math.ceil(want / 2));
  const picked: typeof free = [];
  const per = new Map<string, number>();
  for (const c of free) {
    if (picked.length >= want) break;
    const k = c.d.upazila;
    if ((per.get(k) ?? 0) >= cap) continue;
    picked.push(c); per.set(k, (per.get(k) ?? 0) + 1);
  }
  for (const c of free) if (picked.length < want && !picked.includes(c)) picked.push(c);
  if (!picked.length) return { ok: true, created: 0, skipped, remaining, byArea: {} };

  await db.insert(smartOffers).values(picked.map((c) => ({ requestId: id, donorId: c.d.id, score: c.score, reasons: JSON.stringify(c.reasons) }))).onConflictDoNothing();
  const total = (oc.notified ?? 0) + picked.length;
  await db.update(bloodRequests).set({ notifiedCount: sql`greatest(${bloodRequests.notifiedCount}, ${total})` }).where(eq(bloodRequests.id, id));
  if (stepIndex(r.progress) < stepIndex("donors_notified")) await setProgress(id, "donors_notified", actor, `${picked.length} জন ডোনারকে স্মার্ট ম্যাচিংয়ে জানানো হয়েছে`);
  else await addEvent(id, "donors_notified", `আরও ${picked.length} জন ডোনারকে জানানো হয়েছে`, actor);
  if (process.env.NOTIFY_DONORS_SMS === "true") {
    const site = process.env.NEXT_PUBLIC_SITE_URL || "";
    const msg = `জরুরি: ${r.bloodGroup} রক্ত লাগবে - ${r.hospital}, ${r.upazila}। আপনি কি দিতে পারবেন? লগইন করে জানান: ${site}/account`;
    await Promise.allSettled(picked.map((c) => sendSms(c.d.phone, msg)));
  }
  await logActivity(actor, "smart_dispatch", String(id), `${picked.length} donors`);
  return { ok: true, created: picked.length, skipped, remaining, byArea: Object.fromEntries(per) };
}

/** মেয়াদ পেরোনো কমিটমেন্ট/নোটিফিকেশন বাতিল করে অনুরোধ আবার অন্য ডোনারদের কাছে পাঠায়। */
export async function expireStale() {
  try {
    const gone = await db
      .update(smartOffers)
      .set({ status: "expired", updatedAt: new Date() })
      .where(and(eq(smartOffers.status, "committed"), lt(smartOffers.commitUntil, new Date())))
      .returning({ requestId: smartOffers.requestId });
    await db.update(smartOffers).set({ status: "expired", updatedAt: new Date() }).where(and(eq(smartOffers.status, "notified"), lt(smartOffers.notifiedAt, new Date(Date.now() - 12 * 3600e3))));
    for (const id of new Set(gone.map((g) => g.requestId))) {
      await addEvent(id, "commit_expired", "একজন ডোনার সময়মতো নিশ্চিত করেননি — অন্য ডোনারদের কাছে পাঠানো হচ্ছে");
      await dispatch(id, "system");
    }
  } catch (e) {
    console.error("expireStale failed:", e);
  }
}

// ───── Admin views ─────────────────────────────────────────────────
export async function adminRequests() {
  await expireStale();
  const rows = await db.select().from(bloodRequests).orderBy(desc(bloodRequests.createdAt)).limit(80);
  const ids = rows.map((r) => r.id);
  const oc = ids.length ? await db.select({ id: smartOffers.requestId, s: smartOffers.status, c: sql<number>`count(*)::int` }).from(smartOffers).where(inArray(smartOffers.requestId, ids)).groupBy(smartOffers.requestId, smartOffers.status) : [];
  const m = new Map<number, Record<string, number>>();
  for (const o of oc) m.set(o.id, { ...(m.get(o.id) ?? {}), [o.s]: o.c });
  return {
    settings: await getSmartSettings(),
    requests: rows.map((r) => ({
      id: r.id, patientName: r.patientName, bloodGroup: r.bloodGroup, units: r.units, district: r.district, upazila: r.upazila, hospital: r.hospital,
      neededDate: r.neededDate, status: r.status, progress: r.progress, trustScore: r.trustScore, flags: arr(r.trustFlags), reviewStatus: r.reviewStatus,
      outcome: r.outcome, fulfilledUnits: r.fulfilledUnits, offers: m.get(r.id) ?? {},
    })),
  };
}

export async function adminRank(id: number) {
  await expireStale();
  const [r] = await db.select().from(bloodRequests).where(eq(bloodRequests.id, id));
  if (!r) return null;
  const cands = await scoreCandidates(r);
  const offers = await db
    .select({ o: smartOffers, name: donors.name, bg: donors.bloodGroup, upazila: donors.upazila, district: donors.district, phone: donors.phone })
    .from(smartOffers).innerJoin(donors, eq(donors.id, smartOffers.donorId)).where(eq(smartOffers.requestId, id)).orderBy(desc(smartOffers.score));
  const oc = await offerCounts(id);
  const tasks = await db.select().from(transportTasks).where(eq(transportTasks.requestId, id)).orderBy(desc(transportTasks.id));
  return {
    request: { id: r.id, patientName: r.patientName, bloodGroup: r.bloodGroup, units: r.units, hospital: r.hospital, district: r.district, upazila: r.upazila, status: r.status, fulfilledUnits: r.fulfilledUnits },
    remaining: Math.max(0, r.units - (oc.committed ?? 0) - (oc.confirmed ?? 0) - (oc.completed ?? 0)),
    poolMultiplier: await poolMultiplier(r),
    candidates: cands.slice(0, 25).map((c) => ({ donorId: c.d.id, name: c.d.name, bloodGroup: c.d.bloodGroup, upazila: c.d.upazila, district: c.d.district, score: c.score, reasons: c.reasons, skip: c.skip, offerStatus: c.offer?.status ?? null })),
    poolSize: cands.length,
    offers: offers.map((x) => ({ id: x.o.id, donorId: x.o.donorId, name: x.name, bloodGroup: x.bg, upazila: x.upazila, district: x.district, phone: x.phone, status: x.o.status, score: x.o.score, reasons: arr(x.o.reasons), commitUntil: x.o.commitUntil })),
    tasks,
  };
}

export async function completeOffer(offerId: number, actor: string): Promise<Result> {
  const [o] = await db.select().from(smartOffers).where(eq(smartOffers.id, offerId));
  if (!o || !["committed", "confirmed"].includes(o.status)) return fail("এই অফারটি সম্পন্ন করা যাবে না");
  const [r] = await db.select().from(bloodRequests).where(eq(bloodRequests.id, o.requestId));
  if (!r) return fail("পাওয়া যায়নি", 404);
  await db.update(smartOffers).set({ status: "completed", updatedAt: new Date() }).where(eq(smartOffers.id, offerId));
  await db.update(donors).set({ lastDonationDate: dhakaToday(), updatedAt: new Date() }).where(eq(donors.id, o.donorId));
  const [{ c }] = await db.select({ c: count() }).from(smartOffers).where(and(eq(smartOffers.requestId, r.id), eq(smartOffers.status, "completed")));
  const n = Number(c);
  await db.update(bloodRequests).set({ fulfilledUnits: n }).where(eq(bloodRequests.id, r.id));
  await db.update(transportTasks).set({ status: "cancelled", updatedAt: new Date() }).where(and(eq(transportTasks.offerId, offerId), eq(transportTasks.status, "open")));
  if (n >= r.units) await setProgress(r.id, "donation_completed", actor, `${n}/${r.units} ব্যাগ — রক্তদান সম্পন্ন`);
  else await addEvent(r.id, "donation_progress", `${n}/${r.units} ব্যাগ সংগ্রহ হয়েছে`, actor);
  await logActivity(actor, "offer_completed", String(offerId));
  return { ok: true };
}

// ───── 9. Transport coordination ───────────────────────────────────
export async function createTask(requestId: number, offerId: number | null, actor: string): Promise<Result> {
  const [r] = await db.select().from(bloodRequests).where(eq(bloodRequests.id, requestId));
  if (!r) return fail("পাওয়া যায়নি", 404);
  let from = `${r.upazila}, ${r.district}`;
  if (offerId) {
    const [x] = await db.select({ u: donors.upazila, d: donors.district }).from(smartOffers).innerJoin(donors, eq(donors.id, smartOffers.donorId)).where(eq(smartOffers.id, offerId));
    if (x) from = `${x.u}, ${x.d}`;
  }
  const dup = await db.select({ id: transportTasks.id }).from(transportTasks).where(and(eq(transportTasks.requestId, requestId), offerId ? eq(transportTasks.offerId, offerId) : sql`true`, inArray(transportTasks.status, ["open", "claimed", "picked_up"]))).limit(1);
  if (dup.length) return fail("এর জন্য আগেই ট্রান্সপোর্ট টাস্ক আছে");
  await db.insert(transportTasks).values({ requestId, offerId, fromText: from, toText: `${r.hospital}, ${r.upazila}, ${r.district}`, district: r.district });
  await logActivity(actor, "transport_create", String(requestId));
  return { ok: true };
}
export async function adminTasks() {
  const rows = await db
    .select({ t: transportTasks, patient: bloodRequests.patientName, bg: bloodRequests.bloodGroup, vol: donors.name, volPhone: donors.phone })
    .from(transportTasks).innerJoin(bloodRequests, eq(bloodRequests.id, transportTasks.requestId)).leftJoin(donors, eq(donors.id, transportTasks.volunteerId))
    .orderBy(desc(transportTasks.id)).limit(60);
  return rows.map((x) => ({ ...x.t, patient: x.patient, bloodGroup: x.bg, volunteer: x.vol, volunteerPhone: x.volPhone }));
}
export async function cancelTask(id: number): Promise<Result> {
  await db.update(transportTasks).set({ status: "cancelled", updatedAt: new Date() }).where(eq(transportTasks.id, id));
  return { ok: true };
}

// ───── 6. Emergency simulator ──────────────────────────────────────
async function supplyRows(f: { division?: string; district?: string } = {}) {
  const ready = sql`(${donors.available} and not ${donors.hasChronicDisease} and not ${donors.hasInfectiousDisease} and (${donors.lastDonationDate} is null or ${donors.lastDonationDate} <= current_date - 90))`;
  const conds = [isNull(donors.deletedAt), eq(donors.status, "approved")];
  if (f.division) conds.push(eq(donors.division, f.division));
  if (f.district) conds.push(eq(donors.district, f.district));
  return db
    .select({ division: donors.division, district: donors.district, upazila: donors.upazila, bg: donors.bloodGroup, total: sql<number>`count(*)::int`, ready: sql<number>`count(*) filter (where ${ready})::int` })
    .from(donors).where(and(...conds)).groupBy(donors.division, donors.district, donors.upazila, donors.bloodGroup);
}
async function demandRows() {
  return db
    .select({
      division: bloodRequests.division, district: bloodRequests.district, bg: bloodRequests.bloodGroup,
      last30: sql<number>`coalesce(sum(case when ${bloodRequests.createdAt} >= now() - interval '30 days' then ${bloodRequests.units} else 0 end),0)::int`,
      prev30: sql<number>`coalesce(sum(case when ${bloodRequests.createdAt} < now() - interval '30 days' and ${bloodRequests.createdAt} >= now() - interval '60 days' then ${bloodRequests.units} else 0 end),0)::int`,
    })
    .from(bloodRequests).where(and(sql`${bloodRequests.progress} <> 'rejected'`, sql`${bloodRequests.createdAt} >= now() - interval '60 days'`))
    .groupBy(bloodRequests.division, bloodRequests.district, bloodRequests.bloodGroup);
}

export async function simulate(p: { division?: string; district?: string; bloodGroup?: string; requests?: number; units?: number }) {
  const bg = String(p.bloodGroup ?? "");
  const n = Math.round(Number(p.requests));
  const u = Math.round(Number(p.units) || 1);
  if (!(BLOOD_GROUPS as readonly string[]).includes(bg)) return fail("ব্লাড গ্রুপ বাছুন");
  if (!(n >= 1 && n <= 500) || !(u >= 1 && u <= 10)) return fail("অনুরোধ ১–৫০০ এবং ব্যাগ ১–১০ হতে হবে");
  const district = p.district || undefined;
  const division = p.division || (district ? LOCATIONS.find((d) => d.districts.some((x) => x.name === district))?.name : undefined);
  if (!district && !division) return fail("বিভাগ বা জেলা বাছুন");
  const compat = donorsFor(bg);
  const rows = await supplyRows(district ? { district } : { division });
  const active = rows.reduce((a, r) => a + r.ready, 0);
  const total = rows.reduce((a, r) => a + r.total, 0);
  const readyCompat = rows.filter((r) => compat.includes(r.bg)).reduce((a, r) => a + r.ready, 0);
  const totalUnits = n * u;
  const trials = 400;
  const results: number[] = [];
  for (let t = 0; t < trials; t++) {
    let resp = 0;
    for (let i = 0; i < readyCompat; i++) if (Math.random() < RESPONSE_RATE) resp++;
    results.push(Math.min(n, Math.floor(resp / u)));
  }
  results.sort((a, b) => a - b);
  const mean = results.reduce((a, b) => a + b, 0) / trials;

  // এলাকাভিত্তিক চাহিদা বণ্টন (গত ১ বছরের অনুরোধের অনুপাত + স্মুদিং)
  const key = (x: { district: string; upazila: string }) => (district ? x.upazila : x.district);
  const hist = await db
    .select({ district: bloodRequests.district, upazila: bloodRequests.upazila, c: sql<number>`count(*)::int` })
    .from(bloodRequests).where(and(district ? eq(bloodRequests.district, district) : eq(bloodRequests.division, division!), sql`${bloodRequests.createdAt} >= now() - interval '365 days'`))
    .groupBy(bloodRequests.district, bloodRequests.upazila);
  const areas = new Map<string, { ready: number; w: number }>();
  for (const r of rows) {
    const a = areas.get(key(r)) ?? { ready: 0, w: 1 };
    if (compat.includes(r.bg)) a.ready += r.ready;
    areas.set(key(r), a);
  }
  for (const h of hist) { const a = areas.get(key(h)) ?? { ready: 0, w: 1 }; a.w += h.c; areas.set(key(h), a); }
  const sumW = [...areas.values()].reduce((a, x) => a + x.w, 0) || 1;
  const perArea = [...areas.entries()].map(([k, a]) => {
    const demand = (totalUnits * a.w) / sumW;
    const supply = a.ready * RESPONSE_RATE;
    return { area: k, demand: Math.round(demand * 10) / 10, readyDonors: a.ready, expected: Math.round(supply * 10) / 10, shortage: Math.max(0, Math.ceil(demand - supply)) };
  }).sort((a, b) => b.shortage - a.shortage).slice(0, 12);

  // সারপ্লাস এলাকা (একই বিভাগের অন্য জেলা) — mobilization
  const divRows = await supplyRows({ division });
  const dem = await demandRows();
  const spare = new Map<string, number>();
  for (const r of divRows) if (compat.includes(r.bg) && r.district !== district) spare.set(r.district, (spare.get(r.district) ?? 0) + r.ready);
  const mobilize = [...spare.entries()]
    .map(([d, ready]) => {
      const own = dem.filter((x) => x.district === d && x.bg === bg).reduce((a, x) => a + predictDemand(x.last30, x.prev30), 0);
      return { district: d, readyDonors: ready, spareUnits: Math.max(0, Math.floor(ready * RESPONSE_RATE - own)) };
    })
    .filter((x) => x.spareUnits > 0).sort((a, b) => b.spareUnits - a.spareUnits).slice(0, 6);
  const shortfall = Math.max(0, totalUnits - Math.round(mean * u));
  return {
    ok: true as const,
    scenario: { area: district ?? division, bloodGroup: bg, requests: n, units: u, totalUnits },
    activeDonors: active, totalDonors: total, readyCompatible: readyCompat, expectedResponders: Math.round(readyCompat * RESPONSE_RATE),
    fulfilled: { mean: Math.round(mean * 10) / 10, p10: results[Math.floor(trials * 0.1)], p90: results[Math.floor(trials * 0.9)], probAll: results.filter((x) => x >= n).length / trials },
    perArea, mobilize, donorsToContact: Math.ceil(shortfall / RESPONSE_RATE),
    note: `সিমুলেশন: প্রতিটি যোগ্য ডোনার ${Math.round(RESPONSE_RATE * 100)}% সম্ভাবনায় সাড়া দেয় ধরে ${trials} বার ম্যাকে-নমুনা চালানো হয়েছে।`,
  };
}

// ───── 10/3. Network resilience + demand-driven recruitment ────────
export async function resilience() {
  const [sup, dem] = await Promise.all([supplyRows(), demandRows()]);
  const ready = new Map<string, Record<string, number>>();
  const total = new Map<string, number>();
  for (const r of sup) {
    const m = ready.get(r.district) ?? {};
    m[r.bg] = (m[r.bg] ?? 0) + r.ready;
    ready.set(r.district, m);
    total.set(r.district, (total.get(r.district) ?? 0) + r.total);
  }
  const compat = (d: string, g: string) => donorsFor(g).reduce((a, dg) => a + (ready.get(d)?.[dg] ?? 0), 0);
  const districts: { district: string; division: string; score: number; total: number; ready: number; weak: { bloodGroup: string; own: number; target: number; backup: number; predicted: number }[] }[] = [];
  for (const div of LOCATIONS) {
    for (const dist of div.districts) {
      const weak: (typeof districts)[number]["weak"] = [];
      let sc = 0;
      for (const g of BLOOD_GROUPS) {
        const predicted = dem.filter((x) => x.district === dist.name && x.bg === g).reduce((a, x) => a + predictDemand(x.last30, x.prev30), 0);
        const target = Math.max(5, predicted * 3);
        const own = compat(dist.name, g);
        const backup = div.districts.filter((o) => o.name !== dist.name).reduce((a, o) => a + compat(o.name, g), 0);
        sc += Math.min(1, (own + 0.4 * backup) / target);
        if (own < target) weak.push({ bloodGroup: g, own, target, backup, predicted });
      }
      weak.sort((a, b) => b.target - b.own - (a.target - a.own));
      districts.push({ district: dist.name, division: div.name, score: Math.round((sc / BLOOD_GROUPS.length) * 100), total: total.get(dist.name) ?? 0, ready: Object.values(ready.get(dist.name) ?? {}).reduce((a, b) => a + b, 0), weak });
    }
  }
  districts.sort((a, b) => a.score - b.score);
  const groupTotals = BLOOD_GROUPS.map((g) => ({ bloodGroup: g, ready: [...ready.values()].reduce((a, m) => a + (m[g] ?? 0), 0) })).sort((a, b) => a.ready - b.ready);
  const recruit = districts.flatMap((d) => d.weak.slice(0, 2).map((w) => ({ district: d.district, division: d.division, ...w, gap: w.target - w.own }))).sort((a, b) => b.gap - a.gap).slice(0, 15);
  return { weakest: districts.slice(0, 15), groupTotals, recruit, note: "'আশপাশ' বলতে একই বিভাগের অন্য জেলা ধরা হয়েছে (GPS দূরত্ব নয়)। লক্ষ্য = পূর্বাভাসিত চাহিদার ৩ গুণ (সর্বনিম্ন ৫)।" };
}

// ───── 12. Impact dashboard (public-safe, numbers only) ────────────
export async function impact() {
  const [[a], [b], [donorsN], [hospN]] = await Promise.all([
    db.select({ doneOffers: sql<number>`count(*) filter (where ${smartOffers.status} = 'completed')::int` }).from(smartOffers),
    db.select({
      legacy: sql<number>`coalesce(sum(${bloodRequests.units}) filter (where ${bloodRequests.progress} = 'donation_completed' and not exists (select 1 from smart_offers so where so.request_id = ${bloodRequests.id} and so.status = 'completed')),0)::int`,
      success: sql<number>`count(*) filter (where ${bloodRequests.progress} = 'donation_completed' or ${bloodRequests.outcome} = 'fulfilled')::int`,
      totalReq: sql<number>`count(*) filter (where ${bloodRequests.progress} <> 'rejected')::int`,
      hours: sql<string | null>`avg(extract(epoch from (${bloodRequests.closedAt} - ${bloodRequests.createdAt})) / 3600) filter (where (${bloodRequests.progress} = 'donation_completed' or ${bloodRequests.outcome} = 'fulfilled') and ${bloodRequests.closedAt} is not null)`,
    }).from(bloodRequests),
    db.select({ c: sql<number>`count(*)::int` }).from(donors).where(and(isNull(donors.deletedAt), eq(donors.status, "approved"))),
    db.select({ c: sql<number>`count(*)::int` }).from(hospitals).where(eq(hospitals.status, "approved")),
  ]);
  const dist = await db
    .select({ district: bloodRequests.district, c: sql<number>`count(*)::int`, units: sql<number>`coalesce(sum(coalesce(nullif(${bloodRequests.fulfilledUnits},0), ${bloodRequests.units})),0)::int` })
    .from(bloodRequests).where(sql`${bloodRequests.progress} = 'donation_completed' or ${bloodRequests.outcome} = 'fulfilled'`)
    .groupBy(bloodRequests.district).orderBy(desc(sql`count(*)`)).limit(10);
  const month = sql<string>`to_char(date_trunc('month', ${bloodRequests.closedAt}), 'YYYY-MM')`;
  const trend = await db
    .select({ m: month, units: sql<number>`coalesce(sum(coalesce(nullif(${bloodRequests.fulfilledUnits},0), ${bloodRequests.units})),0)::int`, c: sql<number>`count(*)::int` })
    .from(bloodRequests)
    .where(sql`(${bloodRequests.progress} = 'donation_completed' or ${bloodRequests.outcome} = 'fulfilled') and ${bloodRequests.closedAt} >= date_trunc('month', now()) - interval '11 months'`)
    .groupBy(month).orderBy(month);
  const rep = await computeShortage({ by: "district" });
  const shortage = rep.groups
    .map((g) => ({ bloodGroup: g.bloodGroup, eligible: g.eligible, predicted: g.predicted, open: g.openUnits, gap: Math.max(0, Math.ceil(Math.max(g.predicted, g.openUnits) - g.eligible * RESPONSE_RATE)) }))
    .sort((x, y) => y.gap - x.gap);
  return {
    verifiedDonations: a.doneOffers + b.legacy,
    successfulRequests: b.success, totalRequests: b.totalReq,
    avgFulfillmentHours: b.hours === null ? null : Number(b.hours),
    districts: dist, trend, shortage,
    activeDonors: donorsN.c, verifiedHospitals: hospN.c,
  };
}

// ───── Donor side: inbox, commitment, privacy-preserving chat ──────
const normDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
export const redactNumbers = (s: string) => normDigits(s).replace(/\+?\d[\d\s-]{8,}\d/g, "[নম্বর লুকানো]");

export async function donorInbox(d: Don) {
  await expireStale();
  const rows = await db
    .select({ o: smartOffers, r: bloodRequests })
    .from(smartOffers).innerJoin(bloodRequests, eq(bloodRequests.id, smartOffers.requestId))
    .where(eq(smartOffers.donorId, d.id)).orderBy(desc(smartOffers.id)).limit(20);
  const ids = rows.map((x) => x.o.id);
  const msgs = ids.length ? await db.select().from(smartMessages).where(inArray(smartMessages.offerId, ids)).orderBy(smartMessages.id).limit(300) : [];
  const log = await db.select().from(activityLog).where(and(eq(activityLog.action, "contact_view"), eq(activityLog.target, `donor:${d.id}`))).orderBy(desc(activityLog.id)).limit(15);
  const myTasks = await db.select().from(transportTasks).where(and(eq(transportTasks.volunteerId, d.id), inArray(transportTasks.status, ["claimed", "picked_up"])));
  const openTasks = await db.select().from(transportTasks).where(and(eq(transportTasks.status, "open"), eq(transportTasks.district, d.district))).limit(10);
  const st = await getSmartSettings();
  return {
    offers: rows.map(({ o, r }) => ({
      id: o.id, requestId: r.id, status: o.status, score: o.score, reasons: arr(o.reasons), commitUntil: o.commitUntil, contactAllowed: o.contactAllowed,
      closed: r.status !== "open",
      request: { patientName: r.patientName, bloodGroup: r.bloodGroup, units: r.units, hospital: r.hospital, upazila: r.upazila, district: r.district, neededDate: r.neededDate },
      messages: msgs.filter((m) => m.offerId === o.id).map((m) => ({ id: m.id, sender: m.sender, body: m.body, at: m.createdAt })),
    })),
    prefs: { quietFrom: d.quietFrom, quietTo: d.quietTo },
    commitMinutes: st.commitMinutes,
    accessLog: log.map((l) => ({ at: l.createdAt, detail: l.detail })),
    myTasks, openTasks,
  };
}

async function myOffer(d: Don, offerId: number) {
  const [x] = await db.select({ o: smartOffers, r: bloodRequests }).from(smartOffers).innerJoin(bloodRequests, eq(bloodRequests.id, smartOffers.requestId)).where(and(eq(smartOffers.id, offerId), eq(smartOffers.donorId, d.id)));
  return x ?? null;
}

export async function donorAct(d: Don, b: Record<string, unknown>): Promise<Result> {
  const op = String(b.op ?? "");
  if ((await hit(`smart-donor:${d.id}`, 120, 3600e3)) !== null) return fail("অনেকবার চেষ্টা হয়েছে, পরে আবার চেষ্টা করুন।", 429);
  if (op === "prefs") {
    const f = Math.round(Number(b.quietFrom)), t = Math.round(Number(b.quietTo));
    if (!(f >= 0 && f <= 23 && t >= 0 && t <= 23)) return fail("Invalid");
    await db.update(donors).set({ quietFrom: f, quietTo: t }).where(eq(donors.id, d.id));
    return { ok: true };
  }
  if (op === "claim" || op === "task") {
    const id = Number(b.taskId);
    if (!Number.isInteger(id)) return fail("Invalid");
    if (op === "claim") {
      const up = await db.update(transportTasks).set({ status: "claimed", volunteerId: d.id, updatedAt: new Date() }).where(and(eq(transportTasks.id, id), eq(transportTasks.status, "open"))).returning({ id: transportTasks.id });
      return up.length ? { ok: true } : fail("টাস্কটি আর খালি নেই");
    }
    const next = String(b.status);
    const flow: Record<string, string> = { claimed: "picked_up", picked_up: "delivered" };
    const [t] = await db.select().from(transportTasks).where(and(eq(transportTasks.id, id), eq(transportTasks.volunteerId, d.id)));
    if (!t || flow[t.status] !== next) return fail("Invalid");
    await db.update(transportTasks).set({ status: next, updatedAt: new Date() }).where(eq(transportTasks.id, id));
    await addEvent(t.requestId, `transport_${next}`, next === "picked_up" ? "রক্ত/ডোনার পিকআপ হয়েছে" : "হাসপাতালে পৌঁছেছে", "volunteer");
    return { ok: true };
  }
  const x = await myOffer(d, Number(b.offerId));
  if (!x) return fail("পাওয়া যায়নি", 404);
  const { o, r } = x;
  const open = r.status === "open";
  if (op === "msg") {
    if (!open) return fail("অনুরোধ শেষ — যোগাযোগ বন্ধ");
    if (!["committed", "confirmed"].includes(o.status)) return fail("আগে সাড়া দিন");
    const body = String(b.body ?? "").trim().slice(0, 500);
    if (!body) return fail("বার্তা লিখুন");
    await db.insert(smartMessages).values({ offerId: o.id, sender: "donor", body: o.contactAllowed ? body : redactNumbers(body) });
    return { ok: true };
  }
  if (op === "contact") {
    if (!open) return fail("অনুরোধ শেষ");
    await db.update(smartOffers).set({ contactAllowed: Boolean(b.allow), updatedAt: new Date() }).where(eq(smartOffers.id, o.id));
    return { ok: true };
  }
  if (!open) return fail("এই অনুরোধটি আর চালু নেই");
  if (op === "accept") {
    if (o.status !== "notified") return fail("এই অফারটি আর খোলা নেই");
    const [busy] = await db.select({ id: smartOffers.id }).from(smartOffers).where(and(eq(smartOffers.donorId, d.id), inArray(smartOffers.status, ["committed", "confirmed"]), sql`${smartOffers.requestId} <> ${r.id}`)).limit(1);
    if (busy) return fail("আপনি ইতিমধ্যে অন্য একটি অনুরোধে কমিটেড আছেন।");
    const oc = await offerCounts(r.id);
    if ((oc.committed ?? 0) + (oc.confirmed ?? 0) + (oc.completed ?? 0) >= r.units) return fail("প্রয়োজনীয় ব্যাগের জন্য ডোনার ইতিমধ্যে কমিটেড — ধন্যবাদ! দরকার হলে আবার জানানো হবে।");
    const mins = (await getSmartSettings()).commitMinutes;
    await db.update(smartOffers).set({ status: "committed", respondedAt: new Date(), commitUntil: new Date(Date.now() + mins * 60e3), updatedAt: new Date() }).where(eq(smartOffers.id, o.id));
    await db.insert(requestResponses).values({ requestId: r.id, donorId: d.id }).onConflictDoNothing();
    if (stepIndex(r.progress) < stepIndex("donor_responded")) await setProgress(r.id, "donor_responded", "donor", "একজন ডোনার কমিটমেন্ট দিয়েছেন");
    else await addEvent(r.id, "donor_responded", "আরও একজন ডোনার কমিটমেন্ট দিয়েছেন", "donor");
    return { ok: true };
  }
  if (op === "confirm") {
    if (o.status !== "committed" || !o.commitUntil || o.commitUntil.getTime() < Date.now()) return fail("কমিটমেন্টের সময় শেষ হয়ে গেছে");
    await db.update(smartOffers).set({ status: "confirmed", commitUntil: null, updatedAt: new Date() }).where(eq(smartOffers.id, o.id));
    await addEvent(r.id, "donor_confirmed", "একজন ডোনার রক্ত দিতে যাচ্ছেন বলে নিশ্চিত করেছেন", "donor");
    if (b.needTransport) await createTask(r.id, o.id, `donor:${d.id}`);
    return { ok: true };
  }
  if (op === "decline") {
    if (!["notified", "committed"].includes(o.status)) return fail("Invalid");
    await db.update(smartOffers).set({ status: "declined", respondedAt: new Date(), updatedAt: new Date() }).where(eq(smartOffers.id, o.id));
    if (o.status === "committed") await dispatch(r.id, "system");
    return { ok: true };
  }
  return fail("Invalid");
}

// ───── Requester side (tracking code + phone) ──────────────────────
async function requesterReq(code: unknown, phone: unknown) {
  const p = parsePhone(phone);
  const c = String(code ?? "").trim().toUpperCase().slice(0, 20);
  if (!p.ok || !c) return null;
  const [r] = await db.select().from(bloodRequests).where(and(eq(bloodRequests.trackingCode, c), eq(bloodRequests.contactPhone, p.phone)));
  return r ?? null;
}

export async function requesterView(code: unknown, phone: unknown, ip: string): Promise<Result<{ data: object }>> {
  if ((await hit(`smart-req:${ip}`, 300, 3600e3)) !== null) return fail("অনেকবার চেষ্টা হয়েছে।", 429);
  const r = await requesterReq(code, phone);
  if (!r) return fail("পাওয়া যায়নি", 404);
  const rows = await db
    .select({ o: smartOffers, bg: donors.bloodGroup, up: donors.upazila, dist: donors.district })
    .from(smartOffers).innerJoin(donors, eq(donors.id, smartOffers.donorId))
    .where(and(eq(smartOffers.requestId, r.id), inArray(smartOffers.status, ["committed", "confirmed", "completed"]))).orderBy(smartOffers.id);
  const ids = rows.map((x) => x.o.id);
  const msgs = ids.length ? await db.select().from(smartMessages).where(inArray(smartMessages.offerId, ids)).orderBy(smartMessages.id).limit(300) : [];
  const tasks = await db.select({ id: transportTasks.id, status: transportTasks.status, fromText: transportTasks.fromText, toText: transportTasks.toText }).from(transportTasks).where(eq(transportTasks.requestId, r.id));
  const [{ c }] = await db.select({ c: count() }).from(smartOffers).where(eq(smartOffers.requestId, r.id));
  return {
    ok: true,
    data: {
      open: r.status === "open", units: r.units, fulfilled: r.fulfilledUnits, notified: Number(c),
      donors: rows.map((x, i) => ({
        offerId: x.o.id, label: `ডোনার #${i + 1}`, bloodGroup: x.bg, area: `${x.up}, ${x.dist}`, status: x.o.status, commitUntil: x.o.commitUntil,
        canReveal: x.o.contactAllowed && r.status === "open",
        messages: msgs.filter((m) => m.offerId === x.o.id).map((m) => ({ id: m.id, sender: m.sender, body: m.body, at: m.createdAt })),
      })),
      tasks,
    },
  };
}

export async function requesterAct(code: unknown, phone: unknown, b: Record<string, unknown>, ip: string): Promise<Result<{ phone?: string }>> {
  if ((await hit(`smart-req-act:${ip}`, 60, 3600e3)) !== null) return fail("অনেকবার চেষ্টা হয়েছে।", 429);
  const r = await requesterReq(code, phone);
  if (!r) return fail("পাওয়া যায়নি", 404);
  if (r.status !== "open") return fail("অনুরোধ শেষ — যোগাযোগ বন্ধ");
  const [x] = await db.select({ o: smartOffers, ph: donors.phone }).from(smartOffers).innerJoin(donors, eq(donors.id, smartOffers.donorId)).where(and(eq(smartOffers.id, Number(b.offerId)), eq(smartOffers.requestId, r.id), inArray(smartOffers.status, ["committed", "confirmed"])));
  if (!x) return fail("পাওয়া যায়নি", 404);
  if (b.op === "msg") {
    const body = String(b.body ?? "").trim().slice(0, 500);
    if (!body) return fail("বার্তা লিখুন");
    await db.insert(smartMessages).values({ offerId: x.o.id, sender: "requester", body });
    return { ok: true };
  }
  if (b.op === "reveal") {
    if (!x.o.contactAllowed) return fail("ডোনার এখনো ফোন নম্বর দেখানোর অনুমতি দেননি");
    await logActivity(`req:${r.trackingCode}`, "contact_view", `donor:${x.o.donorId}`, `অনুরোধ #${r.id} (${r.hospital}) — ফোন নম্বর দেখা হয়েছে`);
    return { ok: true, phone: x.ph };
  }
  return fail("Invalid");
}
