import { AMBULANCE_TYPES, BLOOD_GROUPS } from "@/lib/utils";
import { isValidLocation, LOCATIONS } from "@/data/locations";
import { BN_NAMES } from "@/data/locations";

// ───── donor-validation.ts ─────────────────────────────────────────
export const PHONE_RE = /^01[3-9]\d{8}$/;

/** Removes control characters, collapses whitespace, trims and limits length. */
export function clean(v: unknown, max: number): string {
  return String(v ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function normalizePhone(p: string): string {
  return p.replace(/[\s-]/g, "").replace(/^\+?88/, "");
}

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });

export type DonorFields = {
  name: string;
  age: number | null;
  bloodGroup: string;
  division: string;
  district: string;
  upazila: string;
  address: string | null;
  lastDonationDate: string | null;
  isSmoker: boolean;
  hasChronicDisease: boolean;
  hasInfectiousDisease: boolean;
};
export type DonorInput = DonorFields & { phone: string };

/** Validates everything except the phone number. relaxed=true (CSV import): boyos/thikana optional. */
export function parseDonorFields(b: Record<string, unknown>, relaxed = false): { ok: true; data: DonorFields } | Fail {
  const name = clean(b.name, 80);
  if (name.length < 2) return fail("সঠিক নাম দিন।");

  let age: number | null = null;
  const hasAge = b.age !== null && b.age !== undefined && String(b.age).trim() !== "";
  if (!hasAge && !relaxed) return fail("বয়স দিন (বাধ্যতামূলক)।");
  if (hasAge) {
    age = Number(b.age);
    if (!Number.isInteger(age) || age < 18 || age > 65) return fail("বয়স ১৮ থেকে ৬৫ এর মধ্যে হতে হবে।");
  }

  const bloodGroup = String(b.bloodGroup ?? "");
  if (!(BLOOD_GROUPS as readonly string[]).includes(bloodGroup)) return fail("রক্তের গ্রুপ নির্বাচন করুন।");

  const division = String(b.division ?? "");
  const district = String(b.district ?? "");
  const upazila = String(b.upazila ?? "");
  if (!isValidLocation(division, district, upazila)) return fail("বিভাগ, জেলা ও উপজেলা সঠিকভাবে নির্বাচন করুন।");

  const address = clean(b.address, 250) || null;
  if (!relaxed && (!address || address.length < 3)) return fail("এলাকার নাম ও বিস্তারিত ঠিকানা লিখুন।");

  let lastDonationDate: string | null = null;
  const ld = b.lastDonationDate;
  if (ld !== null && ld !== undefined && String(ld).trim() !== "") {
    const s = String(ld);
    const t = new Date(s + "T00:00:00").getTime();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(t) || t > Date.now()) {
      return fail("শেষ রক্তদানের তারিখ সঠিক নয়।");
    }
    lastDonationDate = s;
  }

  return { ok: true, data: {
      name, age, bloodGroup, division, district, upazila, address, lastDonationDate,
      isSmoker: b.isSmoker === true,
      hasChronicDisease: b.hasChronicDisease === true,
      hasInfectiousDisease: b.hasInfectiousDisease === true,
    },
  };
}

export function parsePhone(v: unknown): { ok: true; phone: string } | Fail {
  const phone = normalizePhone(String(v ?? ""));
  return PHONE_RE.test(phone) ? { ok: true, phone } : fail("সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন 01712345678)।");
}

export function parseDonor(b: Record<string, unknown>, relaxed = false): { ok: true; data: DonorInput } | Fail {
  const p = parsePhone(b.phone);
  if (!p.ok) return p;
  const f = parseDonorFields(b, relaxed);
  if (!f.ok) return f;
  return { ok: true, data: { ...f.data, phone: p.phone } };
}

export type RequestInput = {
  patientName: string;
  bloodGroup: string;
  units: number;
  division: string;
  district: string;
  upazila: string;
  hospital: string;
  neededDate: string;
  contactPhone: string;
  note: string | null;
};

export function parseRequest(b: Record<string, unknown>): { ok: true; data: RequestInput } | Fail {
  const patientName = clean(b.patientName, 80);
  if (patientName.length < 2) return fail("রোগীর নাম দিন।");
  const bloodGroup = String(b.bloodGroup ?? "");
  if (!(BLOOD_GROUPS as readonly string[]).includes(bloodGroup)) return fail("রক্তের গ্রুপ নির্বাচন করুন।");
  const units = Number(b.units);
  if (!Number.isInteger(units) || units < 1 || units > 10) return fail("ব্যাগের সংখ্যা ১ থেকে ১০ এর মধ্যে দিন।");
  const division = String(b.division ?? "");
  const district = String(b.district ?? "");
  const upazila = String(b.upazila ?? "");
  if (!isValidLocation(division, district, upazila)) return fail("বিভাগ, জেলা ও উপজেলা সঠিকভাবে নির্বাচন করুন।");
  const hospital = clean(b.hospital, 120);
  if (hospital.length < 2) return fail("হাসপাতালের নাম দিন।");
  const neededDate = String(b.neededDate ?? "");
  const t = new Date(neededDate + "T23:59:59").getTime();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(neededDate) || Number.isNaN(t) || t < Date.now()) {
    return fail("রক্ত লাগার তারিখ আজ বা তার পরের হতে হবে।");
  }
  const p = parsePhone(b.contactPhone);
  if (!p.ok) return p;
  const note = clean(b.note, 300) || null;
  return { ok: true, data: { patientName, bloodGroup, units, division, district, upazila, hospital, neededDate, contactPhone: p.phone, note } };
}

// ───── hospital-validation.ts ──────────────────────────────────────
export type HospitalInput = {
  name: string;
  dghsId: string;
  licenseNo: string;
  address: string;
  division: string;
  district: string;
  upazila: string;
  phone: string;
};

const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9\-/ ._]{1,58}[A-Za-z0-9]$/;

export function parseHospital(b: Record<string, unknown>): { ok: true; data: HospitalInput } | Fail {
  const name = clean(b.name, 150);
  if (name.length < 3) return { ok: false, error: "হাসপাতালের নাম দিন।" };
  const dghsId = clean(b.dghsId, 40).toUpperCase();
  if (dghsId.length < 3 || !CODE_RE.test(dghsId)) return { ok: false, error: "সঠিক DGHS Facility ID / Code দিন।" };
  const licenseNo = clean(b.licenseNo, 60).toUpperCase();
  if (licenseNo.length < 3 || !CODE_RE.test(licenseNo)) return { ok: false, error: "সঠিক লাইসেন্স রেজিস্ট্রেশন নম্বর দিন।" };
  const address = clean(b.address, 250);
  if (address.length < 5) return { ok: false, error: "হাসপাতালের পূর্ণ ঠিকানা লিখুন।" };
  const division = String(b.division ?? "");
  const district = String(b.district ?? "");
  const upazila = String(b.upazila ?? "");
  if (!isValidLocation(division, district, upazila)) return { ok: false, error: "বিভাগ, জেলা ও উপজেলা সঠিকভাবে নির্বাচন করুন।" };
  const p = parsePhone(b.phone);
  if (!p.ok) return p;
  return { ok: true, data: { name, dghsId, licenseNo, address, division, district, upazila, phone: p.phone } };
}

// ───── csv.ts ──────────────────────────────────────────────────────
/** Minimal CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQ = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQ) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

/** Build CSV text. Cells starting with = + - @ are prefixed with ' to prevent spreadsheet formula injection. */
export function toCsv(rows: (string | number | boolean | null | undefined)[][]): string {
  const esc = (v: string | number | boolean | null | undefined) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(esc).join(",")).join("\r\n");
}

/** Converts parsed CSV (first row = header) to objects keyed by header. */
export function csvToObjects(rows: string[][]): Record<string, string>[] {
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}

// ───── import-lenient.ts ───────────────────────────────────────────
/**
 * Lenient CSV row reader for bulk import: keeps whatever is in the file, leaves missing details blank,
 * and never rejects a row for incomplete / wrong details (those rows go to the pending list for admin to fix).
 * The only thing needed is a phone number (it identifies the donor and detects duplicates).
 */
export type LenientDonor = {
  name: string;
  phone: string;
  age: number | null;
  bloodGroup: string;
  division: string;
  district: string;
  upazila: string;
  lastDonationDate: string | null;
  isSmoker: boolean | null;
};

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const ALIASES: Record<string, string[]> = {
  name: ["name", "fullname", "donorname", "নাম"],
  phone: ["phone", "mobile", "mobilenumber", "phonenumber", "contact", "মোবাইল", "ফোন"],
  bloodGroup: ["bloodgroup", "blood", "group", "রক্তেরগ্রুপ"],
  division: ["division", "বিভাগ"],
  district: ["district", "zila", "জেলা"],
  upazila: ["upazila", "upozila", "thana", "উপজেলা"],
  lastDonationDate: ["lastdonationdate", "lastdonation", "lastdonated", "lastdate", "শেষরক্তদান"],
  isSmoker: ["issmoker", "smoker", "smoking", "ধূমপান"],
  age: ["age", "বয়স"],
};

function pick(m: Map<string, string>, field: string): string {
  for (const a of ALIASES[field]) {
    const v = m.get(key(a));
    if (v !== undefined && v.trim() !== "") return v;
  }
  return "";
}

function canon(raw: string, list: string[]): string | null {
  const k = key(raw);
  if (!k) return null;
  for (const n of list) if (key(n) === k || key(BN_NAMES[n] ?? "") === k) return n;
  return null;
}

export function parseBlood(raw: string): string {
  const s = raw
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/POSITIVE|POS|\+VE/g, "+")
    .replace(/NEGATIVE|NEG|-VE/g, "-")
    .replace(/[^ABO+\-]/g, "");
  return (BLOOD_GROUPS as readonly string[]).includes(s) ? s : clean(raw, 10);
}

export function parseDateLoose(raw: string): string | null {
  const s = raw.trim();
  let y = 0, m = 0, d = 0;
  let mt = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (mt) {
    y = +mt[1]; m = +mt[2]; d = +mt[3];
  } else {
    mt = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (!mt) return null;
    d = +mt[1]; m = +mt[2]; y = +mt[3];
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (dt.getTime() > Date.now()) return null;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${y}-${p(m)}-${p(d)}`;
}

export function lenientDonor(row: Record<string, string>): LenientDonor | { skip: string } {
  const m = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) m.set(key(k), String(v ?? ""));

  // phone: keep digits, drop 88 prefix, restore a leading 0 that spreadsheets often remove
  let phone = normalizePhone(pick(m, "phone").replace(/[^\d+]/g, ""));
  if (/^1[3-9]\d{8}$/.test(phone)) phone = "0" + phone;
  phone = phone.slice(0, 20);
  if (!phone) return { skip: "ফোন নম্বর নেই" };

  const divisionRaw = pick(m, "division");
  const districtRaw = pick(m, "district");
  const upazilaRaw = pick(m, "upazila");

  const div = canon(divisionRaw, LOCATIONS.map((d) => d.name));
  const divObj = LOCATIONS.find((d) => d.name === div);
  const distPool = divObj ? divObj.districts : LOCATIONS.flatMap((d) => d.districts);
  const dist = canon(districtRaw, distPool.map((d) => d.name));
  const distObj = distPool.find((d) => d.name === dist);
  const upPool = distObj ? distObj.upazilas : (divObj ? divObj.districts : LOCATIONS.flatMap((d) => d.districts)).flatMap((d) => d.upazilas);
  const up = canon(upazilaRaw, upPool);

  const smokerRaw = pick(m, "isSmoker").trim().toLowerCase();
  const isSmoker = ["yes", "y", "true", "1", "হ্যাঁ", "ha", "smoker"].includes(smokerRaw)
    ? true
    : ["no", "n", "false", "0", "না", "na", "non-smoker"].includes(smokerRaw)
      ? false
      : null;

  const ageNum = Number(pick(m, "age"));
  const dateRaw = pick(m, "lastDonationDate");

  return {
    name: clean(pick(m, "name"), 80),
    phone,
    age: Number.isInteger(ageNum) && ageNum >= 18 && ageNum <= 65 ? ageNum : null,
    bloodGroup: parseBlood(pick(m, "bloodGroup")),
    division: div ?? clean(divisionRaw, 60),
    district: dist ?? clean(districtRaw, 60),
    upazila: up ?? clean(upazilaRaw, 60),
    lastDonationDate: dateRaw ? parseDateLoose(dateRaw) : null,
    isSmoker,
  };
}

// ───── ambulance.ts ─────
export type AmbulanceInput = {
  providerName: string; driverName: string | null; phone: string; phone2: string | null; type: string;
  division: string; district: string; upazila: string; address: string | null; note: string | null;
  available24h: boolean; active: boolean;
};

export function parseAmbulance(b: Record<string, unknown>): { ok: true; data: AmbulanceInput } | { ok: false; error: string } {
  const providerName = clean(b.providerName, 80);
  if (providerName.length < 2) return { ok: false, error: "অ্যাম্বুলেন্স/প্রতিষ্ঠানের নাম দিন (কমপক্ষে ২ অক্ষর)।" };
  const p = parsePhone(b.phone);
  if (!p.ok) return p;
  let phone2: string | null = null;
  if (clean(b.phone2, 20)) {
    const p2 = parsePhone(b.phone2);
    if (!p2.ok) return { ok: false, error: "দ্বিতীয় নম্বরটি সঠিক নয়।" };
    phone2 = p2.phone;
  }
  const type = String(b.type ?? "normal");
  if (!(type in AMBULANCE_TYPES)) return { ok: false, error: "অ্যাম্বুলেন্সের ধরন সঠিক নয়।" };
  const division = clean(b.division, 40), district = clean(b.district, 40), upazila = clean(b.upazila, 60);
  if (!isValidLocation(division, district, upazila)) return { ok: false, error: "বিভাগ, জেলা ও উপজেলা সঠিকভাবে বাছুন।" };
  return {
    ok: true,
    data: {
      providerName, driverName: clean(b.driverName, 60) || null, phone: p.phone, phone2, type, division, district, upazila,
      address: clean(b.address, 200) || null, note: clean(b.note, 300) || null,
      available24h: b.available24h !== false, active: b.active !== false,
    },
  };
}
