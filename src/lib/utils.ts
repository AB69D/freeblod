

// ───── utils.ts ────────────────────────────────────────────────────
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

/** Which recipient groups a donor group can give blood to. */
export const DONOR_TO_RECIPIENTS: Record<string, string[]> = {
  "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
  "O+": ["O+", "A+", "B+", "AB+"],
  "A-": ["A-", "A+", "AB-", "AB+"],
  "A+": ["A+", "AB+"],
  "B-": ["B-", "B+", "AB-", "AB+"],
  "B+": ["B+", "AB+"],
  "AB-": ["AB-", "AB+"],
  "AB+": ["AB+"],
};

/** Recipient groups a donor group can help. */
export const recipientsFor = (donorGroup: string): string[] => DONOR_TO_RECIPIENTS[donorGroup] ?? [donorGroup];

/** Donor groups that can give blood to this recipient group. */
export const donorsFor = (recipientGroup: string): string[] =>
  Object.keys(DONOR_TO_RECIPIENTS).filter((g) => DONOR_TO_RECIPIENTS[g].includes(recipientGroup));

/** Donor as shown publicly (phone is masked unless the viewer is an approved donor/admin). */
export type PublicDonor = {
  id: number;
  name: string;
  age: number | null;
  phone: string;
  phoneHidden: boolean;
  bloodGroup: string;
  division: string;
  district: string;
  upazila: string;
  address: string | null;
  lastDonationDate: string | null;
  isSmoker: boolean;
};

/** Full donor record (admin / own profile). */
export type Donor = Omit<PublicDonor, "phoneHidden"> & {
  phoneVerified: boolean;
  hasChronicDisease: boolean;
  hasInfectiousDisease: boolean;
  available: boolean;
  status: "pending" | "approved" | "rejected";
  addedBy: string;
  deletedAt: string | null;
  createdAt: string;
};

export type BloodRequest = {
  id: number;
  patientName: string;
  bloodGroup: string;
  units: number;
  division: string;
  district: string;
  upazila: string;
  hospital: string;
  neededDate: string;
  contactPhone: string;
  phoneHidden: boolean;
  note: string | null;
  status: string;
  createdAt: string;
  trackingCode?: string | null;
  progress?: string;
  respondedCount?: number;
  canRespond?: boolean;
  alreadyResponded?: boolean;
};

/**
 * অন্যদের দেখানোর জন্য অনুরোধের তথ্য। এখানে যা নেই তা বাইরে যায় না
 * (ট্র্যাকিং কোড, ট্রাস্ট স্কোর, রিভিউ অবস্থা ইত্যাদি গোপন)।
 */
export function publicRequest<T extends Omit<BloodRequest, "phoneHidden" | "createdAt" | "progress"> & { createdAt: Date; progress: string }>(r: T, showPhone: boolean) {
  return {
    id: r.id,
    patientName: r.patientName,
    bloodGroup: r.bloodGroup,
    units: r.units,
    division: r.division,
    district: r.district,
    upazila: r.upazila,
    hospital: r.hospital,
    neededDate: r.neededDate,
    contactPhone: showPhone ? r.contactPhone : maskPhone(r.contactPhone),
    phoneHidden: !showPhone,
    note: r.note,
    status: r.status,
    progress: r.progress,
    createdAt: r.createdAt,
  };
}

export const ELIGIBLE_DAYS = 90;

export function daysSince(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr + "T00:00:00");
  return Math.floor((Date.now() - d.getTime()) / 86400000);
}

/** A donor can give blood again after about 3 months (90 days). */
export function isEligible(last?: string | null): boolean {
  const d = daysSince(last);
  return d === null || d >= ELIGIBLE_DAYS;
}

/** Date (YYYY-MM-DD) when the donor becomes eligible again, or null if already eligible. */
export function nextEligibleDate(last?: string | null): string | null {
  if (!last || isEligible(last)) return null;
  const d = new Date(last + "T00:00:00");
  d.setDate(d.getDate() + ELIGIBLE_DAYS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function formatDate(s?: string | null): string {
  if (!s) return "—";
  return new Date(s + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function maskPhone(phone: string): string {
  return phone.slice(0, 3) + "*".repeat(Math.max(0, phone.length - 3));
}

export const waLink = (phone: string, text = "") =>
  `https://wa.me/880${phone.slice(1)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

// ───── progress.ts ─────────────────────────────────────────────────
/** Blood request progress (shared by server + client). */
export const PROGRESS_STEPS = [
  "submitted",
  "verification_pending",
  "verified",
  "donors_notified",
  "donor_responded",
  "donation_completed",
] as const;
export type ProgressStep = (typeof PROGRESS_STEPS)[number];
export type Progress = ProgressStep | "rejected";

export const PROGRESS_LABEL: Record<Progress, string> = {
  submitted: "অনুরোধ জমা হয়েছে",
  verification_pending: "যাচাই অপেক্ষমাণ",
  verified: "যাচাই সম্পন্ন",
  donors_notified: "ডোনারদের জানানো হয়েছে",
  donor_responded: "ডোনার সাড়া দিয়েছেন",
  donation_completed: "রক্তদান সম্পন্ন",
  rejected: "যাচাইয়ে বাতিল",
};

export const PROGRESS_EN: Record<Progress, string> = {
  submitted: "Submitted",
  verification_pending: "Verification Pending",
  verified: "Verified",
  donors_notified: "Donors Notified",
  donor_responded: "Donor Responded",
  donation_completed: "Donation Completed",
  rejected: "Rejected",
};

export const isProgress = (v: unknown): v is Progress =>
  v === "rejected" || (PROGRESS_STEPS as readonly string[]).includes(String(v));

export const stepIndex = (p: string) => (PROGRESS_STEPS as readonly string[]).indexOf(p);

// ───── news.ts ─────────────────────────────────────────────────────
export type NewsItem = {
  id: number;
  title: string;
  summary: string | null;
  body?: string;
  hasImage: boolean;
  pinned: boolean;
  published?: boolean;
  publishedAt: string | null;
  updatedAt: string;
};

export const NEWS_PAGE = 10;
const IMG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const MAX_IMAGE_CHARS = 900_000; // ~650KB

type Fail = { ok: false; error: string };
export type NewsInput = {
  title: string;
  summary: string | null;
  body: string;
  published: boolean;
  pinned: boolean;
};

export function parseNews(b: Record<string, unknown>, partial = false):
  | { ok: true; data: Partial<NewsInput> & { imageData?: string | null } }
  | Fail {
  const out: Partial<NewsInput> & { imageData?: string | null } = {};
  if (!partial || b.title !== undefined) {
    const title = String(b.title ?? "").trim();
    if (title.length < 3 || title.length > 160) return { ok: false, error: "শিরোনাম ৩–১৬০ অক্ষরের মধ্যে দিন।" };
    out.title = title;
  }
  if (!partial || b.body !== undefined) {
    const body = String(b.body ?? "").trim();
    if (body.length < 3 || body.length > 20000) return { ok: false, error: "খবরের বিস্তারিত লিখুন (সর্বোচ্চ ২০,০০০ অক্ষর)।" };
    out.body = body;
  }
  if (!partial || b.summary !== undefined) {
    const summary = String(b.summary ?? "").trim().slice(0, 300);
    out.summary = summary || null;
  }
  if (b.published !== undefined) out.published = Boolean(b.published);
  else if (!partial) out.published = false;
  if (b.pinned !== undefined) out.pinned = Boolean(b.pinned);
  else if (!partial) out.pinned = false;

  if (b.imageData !== undefined) {
    if (b.imageData === null || b.imageData === "") out.imageData = null;
    else {
      const img = String(b.imageData);
      if (img.length > MAX_IMAGE_CHARS || !IMG_RE.test(img)) return { ok: false, error: "ছবি সঠিক নয় বা অনেক বড় (JPG/PNG/WebP, ~600KB এর নিচে)।" };
      out.imageData = img;
    }
  }
  return { ok: true, data: out };
}

// ───── site.ts ─────────────────────────────────────────────────────
/**
 * Public site URL. Never throws: accepts NEXT_PUBLIC_SITE_URL with or without "https://",
 * falls back to the Vercel URL, then localhost.
 */
export function siteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "").trim();
  if (!raw) return "http://localhost:3000";
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    return new URL(withProto).origin;
  } catch {
    return "http://localhost:3000";
  }
}

// ───── ambulance types ─────
export const AMBULANCE_TYPES: Record<string, string> = { normal: "সাধারণ", ac: "এসি", icu: "আইসিইউ / ভেন্টিলেটর", freezer: "ফ্রিজার (মরদেহ)", air: "এয়ার অ্যাম্বুলেন্স" };
