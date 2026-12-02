"use client";

import { CheckCircle2, Pencil, RotateCcw, Trash2, XCircle, Loader2, Phone, ShieldOff, Download, Upload, Eye, EyeOff, ImagePlus, Pin, X, AlertTriangle } from "lucide-react";
import { Donor, formatDate, BLOOD_GROUPS, BloodRequest, PROGRESS_LABEL, PROGRESS_STEPS, Progress } from "@/lib/utils";
import { useCallback, useEffect, useState, useRef } from "react";
import { csvToObjects, parseCsv } from "@/lib/validation";
import type { AlertRow, ShortageReport } from "@/lib/server";
import { LocationSelect, Loc } from "@/components/ui";

// ───── api.ts ──────────────────────────────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function api(url: string, method = "GET", body?: unknown): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export type AdminMe = { id: number; email: string; name: string; role: "owner" | "moderator"; phone: string | null };

// ───── BarList.tsx ─────────────────────────────────────────────────
/** Simple accessible horizontal bar chart (no chart library needed). */
export function BarList({ title, data }: { title: string; data: { label: string; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="rounded-xl border border-red-100 bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-800">{title}</h3>
      {data.length === 0 ? (
        <p className="text-sm text-gray-400">—</p>
      ) : (
        <ul className="space-y-2">
          {data.map((d) => (
            <li key={d.label} className="flex items-center gap-2 text-sm">
              <span className="w-20 shrink-0 truncate text-gray-600">{d.label}</span>
              <span className="h-4 flex-1 overflow-hidden rounded bg-red-50">
                <span className="block h-full rounded bg-brand" style={{ width: `${(d.value / max) * 100}%` }} />
              </span>
              <span className="w-8 shrink-0 text-right font-semibold text-gray-800">{d.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ───── DonorTable.tsx ──────────────────────────────────────────────
export type DonorAction = "approve" | "reject" | "edit" | "trash" | "restore" | "purge";

const STATUS: Record<string, string> = {
  approved: "bg-green-50 text-green-700",
  pending: "bg-amber-50 text-amber-700",
  rejected: "bg-red-50 text-red-700",
};
const STATUS_BN: Record<string, string> = { approved: "অনুমোদিত", pending: "পেন্ডিং", rejected: "বাতিল" };

export function DonorTable({
  rows,
  actions,
  onAction,
}: {
  rows: Donor[];
  actions: DonorAction[];
  onAction: (a: DonorAction, d: Donor) => void;
}) {
  if (rows.length === 0) return <p className="py-10 text-center text-gray-500">কোনো ডোনার নেই।</p>;
  const btn = "rounded-lg p-2 hover:bg-red-50";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="border-b border-red-100 text-xs uppercase text-gray-500">
          <tr>
            <th className="py-2 pr-3">নাম</th><th className="pr-3">গ্রুপ</th><th className="pr-3">ফোন</th>
            <th className="pr-3">এলাকা</th><th className="pr-3">শেষ রক্তদান</th><th className="pr-3">স্ট্যাটাস</th>
            <th className="pr-3">উৎস</th><th />
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id} className="border-b border-gray-100 last:border-0">
              <td className="py-2.5 pr-3 font-medium text-gray-900">
                {d.name}
                {!d.available && <span className="ml-1 text-xs text-gray-400">(লুকানো)</span>}
              </td>
              <td className="pr-3"><span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{d.bloodGroup}</span></td>
              <td className="pr-3">{d.phone}{d.phoneVerified && <CheckCircle2 size={12} className="ml-1 inline text-green-600" aria-label="verified" />}</td>
              <td className="pr-3 text-gray-600">
                {d.address ? `${d.address}, ` : ""}{d.upazila}, {d.district}
                {(d.hasChronicDisease || d.hasInfectiousDisease) && (
                  <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    {[d.hasChronicDisease && "হৃদ্‌রোগ/কিডনি/লিভার", d.hasInfectiousDisease && "সংক্রমণ রোগ"].filter(Boolean).join(" · ")}
                  </span>
                )}
              </td>
              <td className="pr-3 text-gray-600">{d.lastDonationDate ? formatDate(d.lastDonationDate) : "কখনো না"}</td>
              <td className="pr-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[d.status]}`}>{STATUS_BN[d.status]}</span></td>
              <td className="pr-3 text-gray-500">{d.addedBy}</td>
              <td className="whitespace-nowrap text-right">
                {actions.includes("approve") && d.status !== "approved" && (
                  <button className={`${btn} text-green-600`} onClick={() => onAction("approve", d)} aria-label="Approve" title="অনুমোদন"><CheckCircle2 size={16} /></button>
                )}
                {actions.includes("reject") && d.status !== "rejected" && (
                  <button className={`${btn} text-amber-600`} onClick={() => onAction("reject", d)} aria-label="Reject" title="বাতিল"><XCircle size={16} /></button>
                )}
                {actions.includes("edit") && (
                  <button className={`${btn} text-gray-500`} onClick={() => onAction("edit", d)} aria-label="Edit" title="সম্পাদনা"><Pencil size={16} /></button>
                )}
                {actions.includes("trash") && (
                  <button className={`${btn} text-gray-400 hover:text-brand`} onClick={() => onAction("trash", d)} aria-label="Move to trash" title="ট্র্যাশে পাঠান"><Trash2 size={16} /></button>
                )}
                {actions.includes("restore") && (
                  <button className={`${btn} text-green-600`} onClick={() => onAction("restore", d)} aria-label="Restore" title="ফিরিয়ে আনুন"><RotateCcw size={16} /></button>
                )}
                {actions.includes("purge") && (
                  <button className={`${btn} text-red-600`} onClick={() => onAction("purge", d)} aria-label="Delete permanently" title="স্থায়ীভাবে মুছুন"><Trash2 size={16} /></button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ───── HospitalsPanel.tsx ──────────────────────────────────────────
type H = {
  id: number; name: string; dghsId: string; licenseNo: string; address: string;
  division: string; district: string; upazila: string; phone: string; phoneVerified: boolean;
  status: "pending" | "approved" | "rejected" | "suspended"; reviewNote: string | null; reviewedBy: string | null; createdAt: string;
};
type Filter = "pending" | "approved" | "other" | "all";
const BADGE: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700", approved: "bg-green-50 text-green-700", rejected: "bg-red-50 text-red-700", suspended: "bg-gray-200 text-gray-700",
};
const LABEL: Record<string, string> = { pending: "যাচাই অপেক্ষমাণ", approved: "অনুমোদিত", rejected: "বাতিল", suspended: "স্থগিত" };

/** Hospital Verification System: অনুমোদন দিলে ঐ হাসপাতাল শুধু নিজের জেলার ডোনার দেখতে পাবে */
export function HospitalsPanel({ onChange }: { onChange?: () => void }) {
  const [rows, setRows] = useState<H[] | null>(null);
  const [filter, setFilter] = useState<Filter>("pending");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const r = await api("/api/admin/hospitals");
    if (r.ok) setRows(r.data.hospitals);
    else setErr(r.data.error || "ব্যর্থ হয়েছে");
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(h: H, action: "approve" | "reject" | "suspend" | "reopen") {
    let note: string | undefined;
    if (action === "approve" && !confirm(`${h.name} কে অনুমোদন দিলে ${h.district} জেলার সব ডোনারের ফোন নম্বরসহ তথ্য তারা দেখতে পাবে। নিশ্চিত?`)) return;
    if (action === "reject" || action === "suspend") {
      const n = prompt(action === "reject" ? "বাতিলের কারণ (হাসপাতাল দেখতে পাবে):" : "স্থগিতের কারণ (হাসপাতাল দেখতে পাবে):", "");
      if (n === null) return;
      note = n;
    }
    const r = await api("/api/admin/hospitals", "PATCH", { id: h.id, action, note });
    if (!r.ok) setErr(r.data.error || "ব্যর্থ হয়েছে");
    await load();
    onChange?.();
  }
  async function del(h: H) {
    if (!confirm(`${h.name} এর নিবন্ধন স্থায়ীভাবে মুছে ফেলবেন?`)) return;
    await api(`/api/admin/hospitals?id=${h.id}`, "DELETE");
    await load();
    onChange?.();
  }

  if (!rows) return <Loader2 className="mx-auto animate-spin" />;
  const count = (f: Filter) => rows.filter((h) => (f === "all" ? true : f === "other" ? h.status === "rejected" || h.status === "suspended" : h.status === f)).length;
  const list = rows.filter((h) => (filter === "all" ? true : filter === "other" ? h.status === "rejected" || h.status === "suspended" : h.status === filter));
  const pill = (f: Filter, label: string) => (
    <button key={f} onClick={() => setFilter(f)} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ${filter === f ? "bg-brand text-white" : "bg-red-50 text-gray-700 hover:bg-brand-light"}`}>
      {label} <span className="opacity-80">({count(f)})</span>
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto">
        {pill("pending", "যাচাই অপেক্ষমাণ")}{pill("approved", "অনুমোদিত")}{pill("other", "বাতিল / স্থগিত")}{pill("all", "সব")}
      </div>
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {list.length === 0 ? (
        <p className="rounded-2xl border border-red-100 bg-white py-10 text-center text-gray-500">কোনো হাসপাতাল নেই।</p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {list.map((h) => (
            <div key={h.id} className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-semibold text-gray-900">{h.name}</h3>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE[h.status]}`}>{LABEL[h.status]}</span>
              </div>
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-gray-500">DGHS ID</dt><dd className="font-mono font-medium">{h.dghsId}</dd></div>
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-gray-500">লাইসেন্স নং</dt><dd className="font-mono font-medium">{h.licenseNo}</dd></div>
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-gray-500">ঠিকানা</dt><dd>{h.address}, {h.upazila}, <b>{h.district}</b>, {h.division}</dd></div>
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-gray-500">যোগাযোগ</dt><dd><a href={`tel:${h.phone}`} className="inline-flex items-center gap-1 text-brand"><Phone size={13} /> {h.phone}</a>{h.phoneVerified && <span className="ml-1 text-xs text-green-700">✓ OTP যাচাইকৃত</span>}</dd></div>
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-gray-500">আবেদন</dt><dd>{new Date(h.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</dd></div>
                {h.reviewNote && <div className="flex gap-2"><dt className="w-28 shrink-0 text-gray-500">নোট</dt><dd className="text-gray-700">{h.reviewNote}</dd></div>}
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                {(h.status === "pending" || h.status === "rejected" || h.status === "suspended") && (
                  <button onClick={() => act(h, "approve")} className="btn px-3 py-2 text-sm"><CheckCircle2 size={15} /> অনুমোদন দিন</button>
                )}
                {h.status === "pending" && <button onClick={() => act(h, "reject")} className="btn-outline px-3 py-2 text-sm"><XCircle size={15} /> বাতিল</button>}
                {h.status === "approved" && <button onClick={() => act(h, "suspend")} className="btn-outline px-3 py-2 text-sm"><ShieldOff size={15} /> স্থগিত করুন</button>}
                {(h.status === "rejected" || h.status === "suspended") && <button onClick={() => act(h, "reopen")} className="btn-outline px-3 py-2 text-sm"><RotateCcw size={15} /> আবার যাচাইয়ে পাঠান</button>}
                <button onClick={() => del(h)} className="ml-auto rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-brand" aria-label="Delete"><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ───── ImportExport.tsx ────────────────────────────────────────────
const SAMPLE = "name,phone,bloodGroup,division,district,upazila,lastDonationDate,isSmoker,age\nRahim Uddin,01712345678,O+,Dhaka,Dhaka,Mirpur,2025-12-01,no,28\n";

export function ImportExport({ canImport, onDone }: { canImport: boolean; onDone: () => void }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [errors, setErrors] = useState<{ row: number; error: string }[]>([]);
  const [busy, setBusy] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setMsg(null);
    setErrors([]);
    const rows = csvToObjects(parseCsv(await file.text()));
    const r = await api("/api/admin/donors-import", "POST", { rows });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error || "ইমপোর্ট ব্যর্থ" });
    setMsg({ ok: true, text: `${r.data.inserted} জন যোগ হয়েছে, ${r.data.skipped} টি বাদ পড়েছে।` });
    setErrors(r.data.errors ?? []);
    onDone();
  }

  const sampleUrl = "data:text/csv;charset=utf-8," + encodeURIComponent(SAMPLE);
  return (
    <div className="space-y-5 rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-6">
      <div>
        <h2 className="mb-2 font-semibold text-brand">এক্সপোর্ট (CSV)</h2>
        <p className="mb-3 text-sm text-gray-500">সব ডোনারের তালিকা CSV/Excel-এ নামান (ব্যাকআপ হিসেবেও কাজে লাগবে)।</p>
        <a href="/api/admin/donors-export" className="btn-outline"><Download size={16} /> CSV ডাউনলোড</a>
      </div>
      <hr className="border-red-100" />
      <div>
        <h2 className="mb-2 font-semibold text-brand">ইমপোর্ট (CSV)</h2>
        <p className="mb-1 text-sm text-gray-500">কলাম: name, phone, bloodGroup, division, district, upazila, lastDonationDate (YYYY-MM-DD), isSmoker (yes/no), age</p>
        <p className="mb-3 text-sm text-gray-500">Division/District/Upazila ইংরেজি নামে হতে হবে (যেমন Dhaka, Mirpur)। ইমপোর্ট করা ডোনার সরাসরি অনুমোদিত হয়।</p>
        <div className="flex flex-wrap gap-3">
          <a href={sampleUrl} download="donors-sample.csv" className="btn-outline">নমুনা ফাইল</a>
          {canImport ? (
            <label className={`btn cursor-pointer ${busy ? "opacity-60" : ""}`}>
              <Upload size={16} /> CSV আপলোড
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={onFile} disabled={busy} />
            </label>
          ) : (
            <span className="text-sm text-gray-400">ইমপোর্ট শুধু মালিক (Owner) করতে পারবেন।</span>
          )}
        </div>
        {msg && <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
        {errors.length > 0 && (
          <ul className="mt-2 max-h-40 list-disc overflow-auto pl-5 text-xs text-gray-600">
            {errors.map((e, i) => <li key={i}>{e.row ? `সারি ${e.row}: ` : ""}{e.error}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}

// ───── LogsPanel.tsx ───────────────────────────────────────────────
type Log = { id: number; actor: string; action: string; target: string | null; detail: string | null; createdAt: string };

export function LogsPanel() {
  const [logs, setLogs] = useState<Log[]>([]);
  useEffect(() => {
    api("/api/admin/logs").then((r) => r.ok && setLogs(r.data.logs));
  }, []);
  if (logs.length === 0) return <p className="py-10 text-center text-gray-500">কোনো লগ নেই।</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-red-100 bg-white p-4 shadow-sm">
      <table className="w-full min-w-[600px] text-left text-sm">
        <thead className="border-b border-red-100 text-xs uppercase text-gray-500">
          <tr><th className="py-2 pr-3">সময়</th><th className="pr-3">অ্যাডমিন</th><th className="pr-3">কাজ</th><th className="pr-3">টার্গেট</th><th>বিবরণ</th></tr>
        </thead>
        <tbody>
          {logs.map((l) => (
            <tr key={l.id} className="border-b border-gray-100 last:border-0">
              <td className="whitespace-nowrap py-2 pr-3 text-gray-500">{new Date(l.createdAt).toLocaleString("en-GB")}</td>
              <td className="pr-3">{l.actor}</td>
              <td className="pr-3 font-medium">{l.action}</td>
              <td className="pr-3">{l.target}</td>
              <td className="text-gray-500">{l.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ───── NewsPanel.tsx ───────────────────────────────────────────────
type Row = { id: number; title: string; summary: string | null; body: string; hasImage: boolean; pinned: boolean; published: boolean; publishedAt: string | null; updatedAt: string };
type Form = { id: number | null; title: string; summary: string; body: string; published: boolean; pinned: boolean; image: string | null | undefined; preview: string | null };
const EMPTY_NEWS: Form = { id: null, title: "", summary: "", body: "", published: true, pinned: false, image: undefined, preview: null };

/** ছবি ব্রাউজারেই ছোট (সর্বোচ্চ ১০০০px) করে JPEG বানানো হয়, যাতে ডাটাবেস ও সাইট হালকা থাকে */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1000;
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
    img.src = url;
  });
}

export function NewsPanel() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [f, setF] = useState<Form>(EMPTY_NEWS);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await api("/api/admin/news");
    if (r.ok) setRows(r.data.news);
  }, []);
  useEffect(() => { load(); }, [load]);

  function edit(r: Row) {
    setF({ id: r.id, title: r.title, summary: r.summary ?? "", body: r.body, published: r.published, pinned: r.pinned, image: undefined, preview: r.hasImage ? `/api/news/${r.id}/image?v=${new Date(r.updatedAt).getTime()}` : null });
    setOpen(true);
    setMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function reset() { setF(EMPTY_NEWS); setOpen(false); setMsg(null); if (fileRef.current) fileRef.current.value = ""; }

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await shrink(file);
      setF((p) => ({ ...p, image: data, preview: data }));
    } catch {
      setMsg({ ok: false, text: "ছবি পড়া যায়নি। অন্য ছবি দিন।" });
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const payload: Record<string, unknown> = { title: f.title, summary: f.summary, body: f.body, published: f.published, pinned: f.pinned };
    if (f.image !== undefined) payload.imageData = f.image; // string = নতুন ছবি, null = ছবি মুছুন
    const r = f.id ? await api("/api/admin/news", "PATCH", { id: f.id, ...payload }) : await api("/api/admin/news", "POST", payload);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error || "ব্যর্থ হয়েছে" });
    reset();
    load();
  }

  async function quick(r: Row, patch: Partial<Pick<Row, "published" | "pinned">>) {
    await api("/api/admin/news", "PATCH", { id: r.id, ...patch });
    load();
  }
  async function del(r: Row) {
    if (!confirm(`"${r.title}" খবরটি মুছে ফেলবেন? এটি ফেরানো যাবে না।`)) return;
    await api(`/api/admin/news?id=${r.id}`, "DELETE");
    load();
  }

  const card = "rounded-2xl border border-red-100 bg-white p-4 shadow-sm";
  return (
    <div className="space-y-4">
      {!open ? (
        <button onClick={() => { setF(EMPTY_NEWS); setOpen(true); }} className="btn w-full justify-center py-3">+ নতুন খবর লিখুন</button>
      ) : (
        <form onSubmit={save} className={`${card} space-y-4 sm:p-6`}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-brand">{f.id ? "খবর সম্পাদনা" : "নতুন খবর"}</h2>
            <button type="button" onClick={reset} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100" aria-label="বন্ধ"><X size={18} /></button>
          </div>
          <label className="block">
            <span className="label">শিরোনাম *</span>
            <input className="field" required maxLength={160} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">সংক্ষিপ্ত বিবরণ (তালিকায় দেখাবে, ঐচ্ছিক)</span>
            <textarea className="field" rows={2} maxLength={300} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">বিস্তারিত খবর *</span>
            <textarea className="field" rows={9} required maxLength={20000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
          </label>
          <div>
            <span className="label">ছবি (ঐচ্ছিক)</span>
            {f.preview && (
              <div className="mb-2 flex items-start gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.preview} alt="" className="h-28 w-40 rounded-lg object-cover" />
                <button type="button" className="text-sm text-red-700 underline" onClick={() => { setF({ ...f, image: null, preview: null }); if (fileRef.current) fileRef.current.value = ""; }}>ছবি সরান</button>
              </div>
            )}
            <label className="btn-outline inline-flex cursor-pointer px-3 py-2 text-sm"><ImagePlus size={16} /> ছবি বাছুন
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pick} />
            </label>
          </div>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} /> এখনই প্রকাশ করুন</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} /> গুরুত্বপূর্ণ (সবার উপরে থাকবে)</label>
          </div>
          {msg && <p role="alert" className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
          <button className="btn w-full sm:w-auto" disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />} {f.id ? "সেভ করুন" : f.published ? "প্রকাশ করুন" : "খসড়া সেভ করুন"}</button>
        </form>
      )}

      <div className={card}>
        {rows === null ? <Loader2 className="mx-auto animate-spin" /> : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">কোনো খবর নেই।</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-gray-900">{r.pinned && <Pin size={13} className="mr-1 inline text-brand" />}{r.title}</p>
                  <p className="text-xs text-gray-400">
                    <span className={`mr-2 rounded-full px-2 py-0.5 font-medium ${r.published ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-500"}`}>{r.published ? "প্রকাশিত" : "খসড়া"}</span>
                    {new Date(r.publishedAt ?? r.updatedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => quick(r, { published: !r.published })} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-brand" title={r.published ? "অপ্রকাশিত করুন" : "প্রকাশ করুন"} aria-label="Toggle publish">{r.published ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  <button onClick={() => quick(r, { pinned: !r.pinned })} className={`rounded-lg p-2 hover:bg-red-50 ${r.pinned ? "text-brand" : "text-gray-400"}`} title="পিন" aria-label="Pin"><Pin size={16} /></button>
                  <button onClick={() => edit(r)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-brand" aria-label="Edit"><Pencil size={16} /></button>
                  <button onClick={() => del(r)} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-brand" aria-label="Delete"><Trash2 size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ───── Overview.tsx ────────────────────────────────────────────────
type Stats = {
  byGroup: { k: string; c: number }[];
  byDivision: { k: string; c: number }[];
  byMonth: { k: string; c: number }[];
  pending: number;
  total: number;
  openRequests: number;
};

export function Overview({ onShortage }: { onShortage?: () => void }) {
  const [s, setS] = useState<Stats | null>(null);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  useEffect(() => {
    api("/api/admin/stats").then((r) => r.ok && setS(r.data));
    api("/api/admin/shortage?by=district").then((r) => r.ok && setAlerts(r.data.alerts ?? []));
  }, []);
  if (!s) return <p className="py-10 text-center text-gray-500">...</p>;

  const g = Object.fromEntries(s.byGroup.map((x) => [x.k, x.c]));
  const card = "rounded-xl border border-red-100 bg-white p-4 text-center";
  return (
    <div className="space-y-4">
      {alerts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold text-amber-900"><AlertTriangle size={16} /> রক্তের ঘাটতি সতর্কতা ({alerts.length})</p>
            {onShortage && <button onClick={onShortage} className="text-xs font-semibold text-brand underline">বিস্তারিত রিপোর্ট</button>}
          </div>
          <div className="flex flex-wrap gap-2">
            {alerts.slice(0, 8).map((a) => (
              <span key={a.key} className={`rounded-full px-3 py-1 text-xs font-medium ${a.level === "critical" ? "bg-brand text-white" : "bg-white text-amber-800 ring-1 ring-amber-300"}`}>
                {a.label} · <b>{a.bloodGroup}</b> · চাহিদা {a.need}, ডোনার {a.compatible}
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-3 gap-3">
        <div className={`${card} bg-brand text-white`}><div className="text-3xl font-bold">{s.total}</div><div className="text-xs">অনুমোদিত ডোনার</div></div>
        <div className={card}><div className="text-3xl font-bold text-amber-600">{s.pending}</div><div className="text-xs text-gray-500">অনুমোদনের অপেক্ষায়</div></div>
        <div className={card}><div className="text-3xl font-bold text-brand">{s.openRequests}</div><div className="text-xs text-gray-500">চলমান অনুরোধ</div></div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <BarList title="রক্তের গ্রুপ অনুযায়ী" data={BLOOD_GROUPS.map((k) => ({ label: k, value: g[k] ?? 0 }))} />
        <BarList title="বিভাগ অনুযায়ী" data={s.byDivision.sort((a, b) => b.c - a.c).map((x) => ({ label: x.k, value: x.c }))} />
        <BarList title="মাসিক নিবন্ধন (শেষ ৬ মাস)" data={s.byMonth.map((x) => ({ label: x.k, value: x.c }))} />
      </div>
    </div>
  );
}

// ───── RequestsPanel.tsx ───────────────────────────────────────────
export function RequestsPanel() {
  const [rows, setRows] = useState<(BloodRequest & { notifiedCount?: number })[]>([]);
  const load = useCallback(async () => {
    const r = await api("/api/admin/requests");
    if (r.ok) setRows(r.data.requests);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function toggle(r: BloodRequest) {
    await api("/api/admin/requests", "PATCH", { id: r.id, status: r.status === "open" ? "closed" : "open" });
    load();
  }
  async function setProgress(r: BloodRequest, progress: string) {
    if (progress === "rejected" && !confirm("এই অনুরোধ বাতিল (যাচাইয়ে ব্যর্থ) করবেন? এটি পাবলিক তালিকা থেকে সরে যাবে।")) return;
    const res = await api("/api/admin/requests", "PATCH", { id: r.id, progress });
    if (!res.ok) alert(res.data.error || "ব্যর্থ হয়েছে");
    load();
  }
  async function del(r: BloodRequest) {
    if (!confirm("এই অনুরোধ মুছে ফেলবেন?")) return;
    await api(`/api/admin/requests?id=${r.id}`, "DELETE");
    load();
  }
  if (rows.length === 0) return <p className="py-10 text-center text-gray-500">কোনো অনুরোধ নেই।</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-red-100 bg-white p-4 shadow-sm">
      <table className="w-full min-w-[860px] text-left text-sm">
        <thead className="border-b border-red-100 text-xs uppercase text-gray-500">
          <tr><th className="py-2 pr-3">রোগী</th><th className="pr-3">গ্রুপ</th><th className="pr-3">হাসপাতাল / এলাকা</th><th className="pr-3">তারিখ</th><th className="pr-3">ফোন</th><th className="pr-3">অগ্রগতি</th><th className="pr-3">স্ট্যাটাস</th><th /></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-gray-100 last:border-0">
              <td className="py-2.5 pr-3 font-medium">{r.patientName}</td>
              <td className="pr-3"><span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{r.bloodGroup}</span> ×{r.units}</td>
              <td className="pr-3 text-gray-600">{r.hospital}, {r.upazila}, {r.district}</td>
              <td className="pr-3">{formatDate(r.neededDate)}</td>
              <td className="pr-3">{r.contactPhone}</td>
              <td className="pr-3">
                <select
                  aria-label="Progress"
                  value={r.progress ?? "submitted"}
                  onChange={(e) => setProgress(r, e.target.value)}
                  className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs"
                >
                  {PROGRESS_STEPS.map((p) => <option key={p} value={p}>{PROGRESS_LABEL[p as Progress]}</option>)}
                  <option value="rejected">{PROGRESS_LABEL.rejected}</option>
                </select>
                <div className="mt-0.5 text-[11px] text-gray-400">
                  {r.trackingCode}{(r.notifiedCount ?? 0) > 0 ? ` · জানানো ${r.notifiedCount}` : ""}{(r.respondedCount ?? 0) > 0 ? ` · সাড়া ${r.respondedCount}` : ""}
                </div>
              </td>
              <td className="pr-3">
                <button onClick={() => toggle(r)} className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.status === "open" ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                  {r.status === "open" ? "চলমান" : "বন্ধ"}
                </button>
              </td>
              <td><button onClick={() => del(r)} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-brand" aria-label="Delete"><Trash2 size={16} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ───── SettingsPanel.tsx ───────────────────────────────────────────
type U = { id: number; name: string; email: string; phone: string | null; role: string };

export function SettingsPanel({ me, onChange }: { me: AdminMe; onChange: () => void }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [users, setUsers] = useState<U[]>([]);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [phone, setPhone] = useState(me.phone ?? "");
  const [nu, setNu] = useState({ name: "", email: "", phone: "", password: "", role: "moderator" });
  const [flags, setFlags] = useState<{ registerOtp: boolean | null; phoneLock: boolean | null; requestOtp: boolean | null }>({ registerOtp: null, phoneLock: null, requestOtp: null });
  const [flagBusy, setFlagBusy] = useState(false);
  const owner = me.role === "owner";
  const show = (ok: boolean, text: string) => setMsg({ ok, text });

  const loadUsers = useCallback(async () => {
    if (!owner) return;
    const r = await api("/api/admin/auth", "POST", { action: "list_users" });
    if (r.ok) setUsers(r.data.users);
  }, [owner]);
  useEffect(() => {
    loadUsers();
  }, [loadUsers]);
  useEffect(() => {
    api("/api/admin/settings").then((r) => r.ok && setFlags({ registerOtp: r.data.registerOtp !== false, phoneLock: r.data.phoneLock !== false, requestOtp: r.data.requestOtp !== false }));
  }, []);

  async function toggleFlag(key: "registerOtp" | "phoneLock" | "requestOtp", onMsg: string, offMsg: string) {
    const cur = flags[key];
    if (cur === null || !owner) return;
    setFlagBusy(true);
    const r = await api("/api/admin/settings", "POST", { [key]: !cur });
    setFlagBusy(false);
    if (r.ok) {
      setFlags((p) => ({ ...p, [key]: !cur }));
      show(true, !cur ? onMsg : offMsg);
    } else show(false, r.data.error || "ব্যর্থ হয়েছে");
  }

  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/auth", "POST", { action: "change_password", currentPassword: pw.current, newPassword: pw.next });
    show(r.ok, r.ok ? "পাসওয়ার্ড পরিবর্তন হয়েছে।" : r.data.error);
    if (r.ok) setPw({ current: "", next: "" });
  }
  async function savePhone(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/auth", "POST", { action: "update_phone", phone });
    show(r.ok, r.ok ? "ফোন নম্বর সংরক্ষিত হয়েছে।" : r.data.error);
    if (r.ok) onChange();
  }
  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/auth", "POST", { action: "create_user", ...nu });
    show(r.ok, r.ok ? "অ্যাডমিন যোগ হয়েছে।" : r.data.error);
    if (r.ok) {
      setUsers(r.data.users);
      setNu({ name: "", email: "", phone: "", password: "", role: "moderator" });
    }
  }
  async function delUser(u: U) {
    if (!confirm(`${u.email} মুছে ফেলবেন?`)) return;
    const r = await api("/api/admin/auth", "POST", { action: "delete_user", id: u.id });
    if (r.ok) setUsers(r.data.users);
    else show(false, r.data.error);
  }
  async function resetUser(u: U) {
    const p = prompt(`${u.email} এর নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর):`);
    if (!p) return;
    const r = await api("/api/admin/auth", "POST", { action: "reset_user_password", id: u.id, newPassword: p });
    show(r.ok, r.ok ? "পাসওয়ার্ড রিসেট হয়েছে।" : r.data.error);
  }

  const card = "rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-6";
  return (
    <div className="space-y-5">
      {msg && <p role="status" className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}

      {[
        {
          key: "registerOtp" as const,
          title: "ডোনার রেজিস্টারে ফোন OTP যাচাই",
          desc: "চালু থাকলে ডোনার রেজিস্টারের সময় মোবাইল নম্বরে OTP পাঠিয়ে যাচাই করতে হবে। বন্ধ করলে OTP ছাড়াই নম্বর দিয়ে রেজিস্টার করা যাবে (ডোনার লগইন আগের মতোই OTP দিয়ে হবে)।",
          on: "ডোনার রেজিস্টারে OTP যাচাই চালু হয়েছে।",
          off: "ডোনার রেজিস্টারে OTP যাচাই বন্ধ হয়েছে।",
        },
        {
          key: "requestOtp" as const,
          title: "রক্তের অনুরোধ জমা দিতে ফোন OTP যাচাই",
          desc: "চালু থাকলে রক্তের অনুরোধ (Blood Request) জমা দেওয়ার সময় মোবাইল নম্বরে OTP পাঠিয়ে যাচাই করতে হবে। বন্ধ করলে OTP ছাড়াই শুধু নম্বর দিয়ে অনুরোধ জমা দেওয়া যাবে (স্প্যাম ঠেকাতে প্রতি নম্বরে দিনে ৩টি ও প্রতি IP-তে ১০টি সীমা থাকবে)।",
          on: "রক্তের অনুরোধে OTP যাচাই চালু হয়েছে।",
          off: "রক্তের অনুরোধে OTP যাচাই বন্ধ হয়েছে।",
        },
        {
          key: "phoneLock" as const,
          title: "ফোন নম্বর দেখতে রেজিস্টার বাধ্যতামূলক",
          desc: "চালু থাকলে ডোনারের ফোন নম্বর, কল, WhatsApp ও SMS দেখতে ভিজিটরকে আগে ডোনার হিসেবে রেজিস্টার (ও অনুমোদিত) হতে হবে। বন্ধ করলে সবাই নম্বর দেখতে পারবে।",
          on: "ফোন নম্বর দেখতে রেজিস্টার বাধ্যতামূলক করা হয়েছে।",
          off: "এখন সবাই ফোন নম্বর দেখতে পারবে।",
        },
      ].map((o) => {
        const v = flags[o.key];
        return (
          <div key={o.key} className={`${card} flex flex-wrap items-center justify-between gap-4`}>
            <div className="max-w-xl">
              <h2 className="font-semibold text-brand">{o.title}</h2>
              <p className="mt-1 text-xs text-gray-500">
                {o.desc}
                {!owner && " শুধু মালিক (Owner) এটি পরিবর্তন করতে পারবেন।"}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={v === true}
              aria-label={o.title}
              disabled={v === null || flagBusy || !owner}
              onClick={() => toggleFlag(o.key, o.on, o.off)}
              className="flex items-center gap-3 disabled:opacity-60"
            >
              <span className={`text-sm font-semibold ${v ? "text-green-700" : "text-gray-500"}`}>{v === null ? "..." : v ? "চালু (ON)" : "বন্ধ (OFF)"}</span>
              <span className={`relative inline-block h-7 w-12 rounded-full transition ${v ? "bg-green-500" : "bg-gray-300"}`}>
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${v ? "left-[1.375rem]" : "left-0.5"}`} />
              </span>
            </button>
          </div>
        );
      })}

      <div className="grid gap-5 md:grid-cols-2">
        <form onSubmit={changePw} className={`${card} space-y-3`}>
          <h2 className="font-semibold text-brand">পাসওয়ার্ড পরিবর্তন</h2>
          <input className="field" type="password" required placeholder="বর্তমান পাসওয়ার্ড" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          <input className="field" type="password" required minLength={8} placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
          <button className="btn">সংরক্ষণ</button>
        </form>
        <form onSubmit={savePhone} className={`${card} space-y-3`}>
          <h2 className="font-semibold text-brand">আমার ফোন নম্বর (পাসওয়ার্ড ভুলে গেলে OTP-এর জন্য)</h2>
          <input className="field" required inputMode="tel" placeholder="01XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <button className="btn">সংরক্ষণ</button>
        </form>
      </div>

      {owner && (
        <div className={card}>
          <h2 className="mb-3 font-semibold text-brand">অ্যাডমিন ও মডারেটর</h2>
          <p className="mb-3 text-xs text-gray-500">মডারেটর: ডোনার অনুমোদন/বাতিল/এডিট/ট্র্যাশ ও অনুরোধ ব্যবস্থাপনা করতে পারবেন; ইমপোর্ট, স্থায়ী ডিলিট ও অ্যাডমিন ম্যানেজ করতে পারবেন না।</p>
          <ul className="mb-5 divide-y divide-gray-100 text-sm">
            {users.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b>{u.name}</b> · {u.email} · <span className="rounded bg-red-50 px-1.5 text-xs text-brand">{u.role}</span></span>
                <span className="flex gap-2">
                  <button onClick={() => resetUser(u)} className="text-xs text-brand underline">পাসওয়ার্ড রিসেট</button>
                  {u.id !== me.id && <button onClick={() => delUser(u)} className="text-gray-400 hover:text-brand" aria-label="Delete admin"><Trash2 size={15} /></button>}
                </span>
              </li>
            ))}
          </ul>
          <form onSubmit={createUser} className="grid gap-3 sm:grid-cols-2">
            <input className="field" required placeholder="নাম" value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} />
            <input className="field" type="email" required placeholder="ইমেইল" value={nu.email} onChange={(e) => setNu({ ...nu, email: e.target.value })} />
            <input className="field" inputMode="tel" placeholder="ফোন (ঐচ্ছিক)" value={nu.phone} onChange={(e) => setNu({ ...nu, phone: e.target.value })} />
            <input className="field" type="password" required minLength={8} placeholder="পাসওয়ার্ড" autoComplete="new-password" value={nu.password} onChange={(e) => setNu({ ...nu, password: e.target.value })} />
            <select className="field" value={nu.role} onChange={(e) => setNu({ ...nu, role: e.target.value })}>
              <option value="moderator">moderator</option>
              <option value="owner">owner</option>
            </select>
            <button className="btn">অ্যাডমিন যোগ করুন</button>
          </form>
        </div>
      )}
    </div>
  );
}

// ───── ShortagePanel.tsx ───────────────────────────────────────────
const EMPTY: Loc = { division: "", district: "", upazila: "" };
const lvlCls = { critical: "bg-brand text-white", warning: "bg-amber-100 text-amber-800", ok: "" } as const;
const lvlText = { critical: "সংকটজনক", warning: "ঝুঁকিপূর্ণ", ok: "" } as const;

function cell(total: number, eligible: number) {
  if (total === 0) return "bg-red-100 text-red-700"; // ডোনারই নেই
  if (eligible === 0) return "bg-red-50 text-red-600";
  if (eligible < 3) return "bg-amber-50 text-amber-700";
  return "bg-green-50 text-green-700";
}

/** Blood Shortage Prediction + Blood Availability Report */
export function ShortagePanel() {
  const [loc, setLoc] = useState<Loc>(EMPTY);
  const [by, setBy] = useState<"district" | "upazila">("district");
  const [rep, setRep] = useState<ShortageReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({ by });
    if (loc.division) qs.set("division", loc.division);
    if (loc.district) qs.set("district", loc.district);
    const r = await api(`/api/admin/shortage?${qs}`);
    if (r.ok) { setRep(r.data); setErr(""); } else setErr(r.data.error || "ব্যর্থ হয়েছে");
    setLoading(false);
  }, [by, loc.division, loc.district]);
  useEffect(() => { load(); }, [load]);

  function exportCsv() {
    if (!rep) return;
    const head = ["এলাকা", "মোট ডোনার", "যোগ্য ডোনার", ...BLOOD_GROUPS.map((g) => `${g} (যোগ্য)`), ...BLOOD_GROUPS.map((g) => `${g} (৩০ দিনের চাহিদা)`)];
    const rows = rep.areas.map((a) => [a.label, a.total, a.eligible, ...BLOOD_GROUPS.map((g) => a.byGroup[g].eligible), ...BLOOD_GROUPS.map((g) => a.byGroup[g].demand30)]);
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = "\uFEFF" + [head, ...rows].map((r) => r.map(esc).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `blood-availability-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const card = "rounded-2xl border border-red-100 bg-white p-4 shadow-sm";
  return (
    <div className="space-y-4">
      <div className={`${card} grid gap-4 sm:grid-cols-4`}>
        <LocationSelect value={loc} onChange={(v) => { setLoc(v); if (!v.district) setBy("district"); }} allLabel="সব" />
        <label className="block">
          <span className="label">এলাকার স্তর</span>
          <select className="field" value={by} onChange={(e) => setBy(e.target.value as "district" | "upazila")}>
            <option value="district">জেলা অনুযায়ী</option>
            <option value="upazila" disabled={!loc.district}>উপজেলা অনুযায়ী{!loc.district ? " (আগে জেলা বাছুন)" : ""}</option>
          </select>
        </label>
      </div>

      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {loading && !rep ? <Loader2 className="mx-auto animate-spin" /> : rep && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-brand p-4 text-center text-white"><div className="text-3xl font-bold">{rep.summary.critical}</div><div className="text-xs">সংকটজনক এলাকা-গ্রুপ</div></div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center"><div className="text-3xl font-bold text-amber-700">{rep.summary.warning}</div><div className="text-xs text-amber-800">ঝুঁকিপূর্ণ</div></div>
            <div className="rounded-xl border border-red-100 bg-white p-4 text-center"><div className="text-3xl font-bold text-brand">{rep.summary.openUnits}</div><div className="text-xs text-gray-500">চলমান চাহিদা (ব্যাগ)</div></div>
            <div className="rounded-xl border border-red-100 bg-white p-4 text-center"><div className="text-3xl font-bold text-green-700">{rep.summary.eligibleDonors}<span className="text-base text-gray-400">/{rep.summary.totalDonors}</span></div><div className="text-xs text-gray-500">যোগ্য / মোট ডোনার</div></div>
          </div>

          <div className={card}>
            <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-brand"><AlertTriangle size={18} /> Shortage Alert</h2>
            <p className="mb-3 text-xs text-gray-500">পূর্বাভাস = শেষ ৩০ দিনের চাহিদা ×০.৭ + তার আগের ৩০ দিনের ×০.৩ (বা চলমান অনুরোধ, যেটা বেশি)। সংকট = যোগ্য সামঞ্জস্যপূর্ণ ডোনারের অর্ধেকও চাহিদা মেটাতে পারছে না।</p>
            {rep.alerts.length === 0 ? (
              <p className="py-6 text-center text-sm text-green-700">এই মুহূর্তে কোনো ঘাটতি শনাক্ত হয়নি ✓</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {rep.alerts.map((a) => (
                  <div key={a.key} className="flex items-center gap-3 rounded-xl border border-gray-100 p-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand font-bold text-white">{a.bloodGroup}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-gray-900">{a.label}</p>
                      <p className="text-xs text-gray-500">চাহিদা {a.need} ব্যাগ (পূর্বাভাস {a.predicted}, চলমান {a.openUnits}) · যোগ্য ডোনার {a.compatible} (একই গ্রুপ {a.exact})</p>
                    </div>
                    <div className="text-right">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${lvlCls[a.level]}`}>{lvlText[a.level]}</span>
                      <p className="mt-1 text-xs text-gray-500">ঘাটতি ~{a.gap}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={card}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-brand">Blood Availability Report</h2>
              <button onClick={exportCsv} className="btn-outline px-3 py-1.5 text-xs"><Download size={14} /> CSV</button>
            </div>
            <div className="mb-4 grid grid-cols-4 gap-2 sm:grid-cols-8">
              {rep.groups.map((g) => (
                <div key={g.bloodGroup} className="rounded-lg bg-red-50 p-2 text-center">
                  <div className="text-sm font-bold text-brand">{g.bloodGroup}</div>
                  <div className="text-lg font-bold text-gray-900">{g.eligible}</div>
                  <div className="text-[10px] text-gray-500">যোগ্য / {g.total}</div>
                  <div className="text-[10px] text-amber-700">চাহিদা {g.demand30}</div>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-center text-sm">
                <thead className="text-xs text-gray-500">
                  <tr><th className="py-2 pr-3 text-left">এলাকা</th>{BLOOD_GROUPS.map((g) => <th key={g} className="px-1">{g}</th>)}<th className="px-1">মোট</th></tr>
                </thead>
                <tbody>
                  {rep.areas.map((a) => (
                    <tr key={a.key} className="border-t border-gray-100">
                      <td className="py-1.5 pr-3 text-left font-medium">{a.label}</td>
                      {BLOOD_GROUPS.map((g) => {
                        const c = a.byGroup[g];
                        return <td key={g} className="px-0.5 py-1"><span className={`block rounded-md py-1 text-xs font-semibold ${cell(c.total, c.eligible)}`} title={`${g}: যোগ্য ${c.eligible}, মোট ${c.total}, ৩০ দিনের চাহিদা ${c.demand30}`}>{c.eligible}{c.demand30 > 0 && <sup className="ml-0.5 text-[9px] text-brand">⬇{c.demand30}</sup>}</span></td>;
                      })}
                      <td className="px-1 text-xs text-gray-500">{a.eligible}/{a.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rep.areas.length === 0 && <p className="py-6 text-center text-sm text-gray-500">কোনো তথ্য নেই।</p>}
            </div>
            <p className="mt-3 text-xs text-gray-500">সংখ্যা = যোগ্য ডোনার (অনুমোদিত, available, ৯০ দিন পেরিয়েছে, হৃদ/কিডনি/লিভার বা সংক্রামক রোগ নেই)। <span className="text-brand">⬇N</span> = শেষ ৩০ দিনে N ব্যাগ চাহিদা। লাল = ডোনার নেই/যোগ্য নেই, হলুদ = ৩ জনের কম, সবুজ = পর্যাপ্ত।</p>
          </div>
        </>
      )}
    </div>
  );
}



// ───── HeroPanel.tsx (হোম পেজের ব্যানার ছবি, ১:১) ─────────────────────
/** ছবি মাঝখান থেকে ১:১ (বর্গ) কেটে ৮০০×৮০০ JPEG বানায় */
function squareCrop(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const out = Math.min(800, side);
      const c = document.createElement("canvas");
      c.width = out;
      c.height = out;
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, out, out);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
    img.src = url;
  });
}

export function HeroPanel() {
  const [version, setVersion] = useState<number | null | undefined>(undefined);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api("/api/admin/hero").then((r) => setVersion(r.ok ? r.data.version ?? null : null));
  }, []);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return setMsg({ ok: false, text: "শুধু ছবি দিন।" });
    try {
      setPreview(await squareCrop(file));
      setMsg(null);
    } catch {
      setMsg({ ok: false, text: "ছবি পড়া যায়নি।" });
    }
  }
  async function save() {
    if (!preview) return;
    setBusy(true);
    const r = await api("/api/admin/hero", "POST", { imageData: preview });
    setBusy(false);
    if (r.ok) {
      setVersion(r.data.version ?? Date.now());
      setPreview(null);
      if (fileRef.current) fileRef.current.value = "";
      setMsg({ ok: true, text: "ব্যানার ছবি সেভ হয়েছে। হোম পেজে এখনই দেখা যাবে।" });
    } else setMsg({ ok: false, text: r.data.error || "ব্যর্থ হয়েছে" });
  }
  async function remove() {
    if (!confirm("ব্যানার ছবি সরিয়ে ফেলবেন?")) return;
    setBusy(true);
    const r = await api("/api/admin/hero", "DELETE");
    setBusy(false);
    if (r.ok) { setVersion(null); setPreview(null); setMsg({ ok: true, text: "ব্যানার ছবি সরানো হয়েছে।" }); }
    else setMsg({ ok: false, text: r.data.error || "ব্যর্থ হয়েছে" });
  }

  const shown = preview ?? (version ? `/api/settings?r=hero&v=${version}` : null);
  return (
    <div className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-brand">হোম পেজের ব্যানার ছবি</h2>
      <p className="mt-1 text-sm text-gray-500">ছবির অনুপাত ১:১ (বর্গ)। যেকোনো ছবি দিলে মাঝখান থেকে নিজে থেকেই ১:১ করে কাটা হবে।</p>
      {msg && <p role="status" className={`mt-3 rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
      <div className="mt-4 grid aspect-square w-full max-w-xs place-items-center overflow-hidden rounded-xl border border-dashed border-gray-300 bg-gray-50">
        {version === undefined ? <Loader2 className="animate-spin text-gray-400" /> : shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="Hero" className="h-full w-full object-cover" />
        ) : <span className="px-4 text-center text-sm text-gray-400">কোনো ছবি নেই (ডিফল্ট ডিজাইন দেখাচ্ছে)</span>}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <label className="btn-outline inline-flex cursor-pointer px-3 py-2 text-sm"><ImagePlus size={16} /> ছবি বাছুন
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pick} />
        </label>
        {preview && <button type="button" className="btn" onClick={save} disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />} সেভ করুন</button>}
        {!preview && version ? <button type="button" className="text-sm text-red-700 underline" onClick={remove} disabled={busy}>ছবি সরান</button> : null}
      </div>
    </div>
  );
}
