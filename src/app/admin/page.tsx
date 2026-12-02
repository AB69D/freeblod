"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Ambulance, ArrowLeftRight, Clock, Droplet, Hospital, ImagePlus, LayoutDashboard, Loader2, LockKeyhole, LogOut, MapPin, Menu, Newspaper, ScrollText, Search, Settings, Sparkles, Trash2, TrendingDown, UserPlus, Users, X } from "lucide-react";
import { DonorForm } from "@/components/Donors";
import { InstallApp } from "@/components/Shell";
import SmartPanel from "@/components/admin/SmartPanel";
import AmbulancePanel from "@/components/admin/AmbulancePanel";
import ThanaFixPanel from "@/components/admin/ThanaFixPanel";
import { isValidLocation } from "@/data/locations";
import { DonorTable, DonorAction, Overview, ImportExport, RequestsPanel, LogsPanel, SettingsPanel, ShortagePanel, NewsPanel, HeroPanel, HospitalsPanel, AdminMe, api } from "@/components/admin/Panels";
import { BLOOD_GROUPS, Donor } from "@/lib/utils";

export default function AdminPage() {
  const [me, setMe] = useState<AdminMe | null>(null);
  const [state, setState] = useState<"loading" | "out" | "in">("loading");

  const loadMe = useCallback(async () => {
    const r = await api("/api/admin/auth");
    if (r.data.authenticated) {
      setMe(r.data.admin);
      setState("in");
    } else setState("out");
  }, []);
  useEffect(() => {
    loadMe();
  }, [loadMe]);

  if (state === "loading") return <div className="grid place-items-center py-24 text-gray-500"><Loader2 className="animate-spin" /></div>;
  if (state === "out" || !me) return <Login onLogin={loadMe} />;
  return (
    <Panel
      me={me}
      reloadMe={loadMe}
      onLogout={async () => {
        await api("/api/admin/auth", "POST", { action: "logout" });
        setState("out");
      }}
    />
  );
}

function Login({ onLogin }: { onLogin: () => void }) {
  const [mode, setMode] = useState<"login" | "forgot" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    if (mode === "login") {
      const r = await api("/api/admin/auth", "POST", { action: "login", email, password });
      if (r.ok) onLogin();
      else setMsg({ ok: false, text: r.data.error || "লগইন ব্যর্থ হয়েছে" });
    } else if (mode === "forgot") {
      const r = await api("/api/admin/auth", "POST", { action: "forgot_send", email });
      if (r.ok) {
        setMode("reset");
        setMsg({ ok: true, text: "অ্যাকাউন্টে ফোন নম্বর থাকলে OTP পাঠানো হয়েছে।" });
      } else setMsg({ ok: false, text: r.data.error });
    } else {
      const r = await api("/api/admin/auth", "POST", { action: "forgot_reset", email, code, newPassword: password });
      if (r.ok) {
        setMode("login");
        setPassword("");
        setMsg({ ok: true, text: "পাসওয়ার্ড পরিবর্তন হয়েছে। এখন লগইন করুন।" });
      } else setMsg({ ok: false, text: r.data.error });
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-sm px-4 py-16">
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-red-100 bg-white p-6 shadow-sm">
        <div className="text-center">
          <span className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-full bg-brand text-white"><LockKeyhole size={22} /></span>
          <h1 className="text-xl font-bold text-gray-900">{mode === "login" ? "অ্যাডমিন লগইন" : "পাসওয়ার্ড রিসেট"}</h1>
          <InstallApp className="mt-2 justify-center" />
        </div>
        <label className="block">
          <span className="label">ইমেইল</span>
          <input className="field" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode === "reset" && (
          <label className="block">
            <span className="label">OTP কোড</span>
            <input className="field tracking-widest" inputMode="numeric" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          </label>
        )}
        {mode !== "forgot" && (
          <label className="block">
            <span className="label">{mode === "reset" ? "নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)" : "পাসওয়ার্ড"}</span>
            <input className="field" type="password" required minLength={mode === "reset" ? 8 : undefined} autoComplete={mode === "reset" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {msg && <p role="alert" className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <button className="btn w-full" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />}
          {mode === "login" ? "লগইন" : mode === "forgot" ? "OTP পাঠান" : "পাসওয়ার্ড পরিবর্তন করুন"}
        </button>
        <button type="button" className="w-full text-center text-sm text-brand underline" onClick={() => { setMode(mode === "login" ? "forgot" : "login"); setMsg(null); }}>
          {mode === "login" ? "পাসওয়ার্ড ভুলে গেছেন?" : "লগইনে ফিরে যান"}
        </button>
      </form>
    </div>
  );
}

type Tab = "overview" | "thana" | "pending" | "donors" | "add" | "requests" | "shortage" | "smart" | "ambulances" | "hospitals" | "news" | "hero" | "io" | "trash" | "settings" | "logs";

function Panel({ me, onLogout, reloadMe }: { me: AdminMe; onLogout: () => void; reloadMe: () => void }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [all, setAll] = useState<Donor[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [bg, setBg] = useState("");
  const [editing, setEditing] = useState<Donor | null>(null);
  const [error, setError] = useState("");
  const owner = me.role === "owner";
  const [pendingHosp, setPendingHosp] = useState(0);
  const [hint, setHint] = useState("");
  const [menu, setMenu] = useState(false);
  const loadHosp = useCallback(async () => {
    const r = await api("/api/admin/hospitals");
    if (r.ok) setPendingHosp((r.data.hospitals as { status: string }[]).filter((h) => h.status === "pending").length);
  }, []);
  useEffect(() => { loadHosp(); }, [loadHosp]);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await api("/api/admin/donors");
    if (r.status === 401) return onLogout();
    if (r.ok) setAll(r.data.donors);
    setLoading(false);
  }, [onLogout]);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const live = useMemo(() => all.filter((d) => !d.deletedAt), [all]);
  const pending = useMemo(() => live.filter((d) => d.status === "pending"), [live]);
  const trash = useMemo(() => all.filter((d) => d.deletedAt), [all]);
  const badThana = useMemo(() => live.filter((d) => !isValidLocation(d.division, d.district, d.upazila)), [live]);
  const filtered = live.filter((d) => {
    if (bg && d.bloodGroup !== bg) return false;
    const s = q.trim().toLowerCase();
    return !s || [d.name, d.phone, d.upazila, d.district].some((v) => v.toLowerCase().includes(s));
  });

  async function act(a: DonorAction, d: Donor) {
    setError("");
    if (a === "edit") return setEditing(d);
    let r;
    if (a === "approve" || a === "reject" || a === "restore") r = await api("/api/admin/donors", "PATCH", { id: d.id, action: a });
    else if (a === "trash") {
      if (!confirm(`${d.name} কে ট্র্যাশে পাঠাবেন? (পরে ফিরিয়ে আনা যাবে)`)) return;
      r = await api(`/api/admin/donors?id=${d.id}`, "DELETE");
    } else {
      if (!confirm(`${d.name} কে স্থায়ীভাবে মুছে ফেলবেন? এটি ফেরানো যাবে না।`)) return;
      r = await api(`/api/admin/donors?id=${d.id}&permanent=1`, "DELETE");
    }
    if (!r.ok) setError(r.data.error || "ব্যর্থ হয়েছে");
    load();
  }

  type Item = { id: Tab; label: string; icon: React.ElementType; badge?: number };
  const groups: { title: string; items: Item[] }[] = [
    { title: "ড্যাশবোর্ড", items: [{ id: "overview", label: "ওভারভিউ", icon: LayoutDashboard }] },
    { title: "ডোনার", items: [
      { id: "pending", label: "পেন্ডিং ডোনার", icon: Clock, badge: pending.length },
      { id: "donors", label: "সব ডোনার", icon: Users },
      { id: "add", label: "ডোনার যোগ", icon: UserPlus },
      { id: "thana", label: "থানা ঠিক করুন", icon: MapPin, badge: badThana.length },
      { id: "trash", label: "ট্র্যাশ", icon: Trash2, badge: trash.length },
    ] },
    { title: "রক্তের অনুরোধ", items: [
      { id: "requests", label: "অনুরোধ", icon: Droplet },
      { id: "shortage", label: "ঘাটতি ও সরবরাহ", icon: TrendingDown },
      { id: "smart", label: "স্মার্ট AI", icon: Sparkles },
    ] },
    { title: "সেবা ও কনটেন্ট", items: [
      { id: "ambulances", label: "অ্যাম্বুলেন্স", icon: Ambulance },
      { id: "hospitals", label: "হাসপাতাল", icon: Hospital, badge: pendingHosp },
      { id: "news", label: "খবর", icon: Newspaper },
      { id: "hero", label: "হোম ব্যানার ছবি", icon: ImagePlus },
    ] },
    { title: "সিস্টেম", items: [
      { id: "io", label: "ইমপোর্ট/এক্সপোর্ট", icon: ArrowLeftRight },
      { id: "settings", label: owner ? "অ্যাডমিন ও সেটিংস" : "সেটিংস", icon: Settings },
      { id: "logs", label: "অ্যাক্টিভিটি লগ", icon: ScrollText },
    ] },
  ];
  const current = groups.flatMap((g) => g.items).find((i) => i.id === tab);
  const go = (t: Tab) => { setTab(t); setMenu(false); window.scrollTo({ top: 0 }); };

  const card = "rounded-2xl border border-red-100 bg-white p-4 shadow-sm";
  const nav = (
    <nav className="space-y-4" aria-label="Admin menu">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-gray-400">{g.title}</p>
          {g.items.map((i) => {
            const Icon = i.icon;
            const on = tab === i.id;
            return (
              <button key={i.id} onClick={() => go(i.id)} aria-current={on ? "page" : undefined}
                className={`mb-0.5 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${on ? "bg-brand text-white shadow" : "text-gray-700 hover:bg-brand-light hover:text-brand"}`}>
                <Icon size={18} aria-hidden />
                <span className="flex-1">{i.label}</span>
                {!!i.badge && <span className={`rounded-full px-2 text-xs font-bold ${on ? "bg-white text-brand" : "bg-brand text-white"}`}>{i.badge}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
  return (
    <div className="mx-auto max-w-7xl px-3 py-4 md:flex md:gap-6 md:px-4 md:py-6">
      {/* Sidebar (desktop) */}
      <aside className="hidden w-64 shrink-0 md:block">
        <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-red-100 bg-white p-3 shadow-sm">
          <div className="mb-4 flex items-center gap-2 border-b border-gray-100 px-2 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-brand text-white"><Droplet size={18} fill="currentColor" /></span>
            <div className="min-w-0"><p className="font-bold text-brand">Admin Panel</p><p className="truncate text-xs text-gray-500">{me.email}</p></div>
          </div>
          {nav}
          <button onClick={onLogout} className="mt-4 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100"><LogOut size={18} /> লগআউট</button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {menu && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenu(false)} />
          <div className="absolute left-0 top-0 h-full w-72 max-w-[85%] overflow-y-auto bg-white p-3 shadow-xl">
            <div className="mb-3 flex items-center justify-between px-2"><p className="font-bold text-brand">মেনু</p><button onClick={() => setMenu(false)} aria-label="Close"><X size={20} /></button></div>
            {nav}
            <button onClick={onLogout} className="mt-4 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100"><LogOut size={18} /> লগআউট</button>
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1">
        <div className="mb-4 flex items-center gap-3">
          <button onClick={() => setMenu(true)} className="rounded-lg border border-red-100 bg-white p-2 text-brand md:hidden" aria-label="Menu"><Menu size={20} /></button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold text-gray-900 md:text-2xl">{current?.label}</h1>
            <p className="truncate text-xs text-gray-500 md:hidden">{me.email} · {me.role}</p>
          </div>
          <InstallApp />
          <button type="button" onClick={() => go("add")} className="btn px-3 py-2 text-sm"><UserPlus size={16} /> <span className="hidden sm:inline">ডোনার যোগ</span></button>
        </div>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {tab === "overview" && <Overview onShortage={() => setTab("shortage")} />}
      {tab === "pending" && <div className={card}>{loading ? <Loader2 className="mx-auto animate-spin" /> : <DonorTable rows={pending} actions={["approve", "reject", "edit", "trash"]} onAction={act} />}</div>}
      {tab === "donors" && (
        <div className={card}>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-3 text-gray-400" aria-hidden />
              <input className="field pl-9" aria-label="Search" placeholder="নাম, ফোন বা এলাকা দিয়ে খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="field sm:w-40" aria-label="Blood group" value={bg} onChange={(e) => setBg(e.target.value)}>
              <option value="">সব গ্রুপ</option>
              {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
            </select>
          </div>
          {loading ? <Loader2 className="mx-auto animate-spin" /> : <DonorTable rows={filtered} actions={["approve", "reject", "edit", "trash"]} onAction={act} />}
        </div>
      )}
      {tab === "add" && (
        <div className={`${card} sm:p-6`}>
          <h2 className="mb-4 text-lg font-semibold text-brand">নতুন ডোনার যোগ করুন</h2>
          {hint && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">রিক্রুটমেন্ট দরকার: {hint}</p>}
          <DonorForm mode="admin-add" onSuccess={load} />
        </div>
      )}
      {tab === "thana" && <div className={card}>{loading && !all.length ? <Loader2 className="mx-auto animate-spin" /> : <ThanaFixPanel rows={badThana} onSaved={load} />}</div>}
      {tab === "requests" && <RequestsPanel />}
      {tab === "shortage" && <ShortagePanel />}
      {tab === "smart" && <SmartPanel onAddDonor={(h) => { setHint(h); setTab("add"); }} />}
      {tab === "hospitals" && <HospitalsPanel onChange={loadHosp} />}
      {tab === "news" && <NewsPanel />}
      {tab === "hero" && <HeroPanel />}
      {tab === "io" && <ImportExport canImport={owner} onDone={load} />}
      {tab === "trash" && (
        <div className={card}>
          <p className="mb-3 text-sm text-gray-500">ট্র্যাশের ডোনার সার্চে দেখা যায় না। ফিরিয়ে আনা যাবে।</p>
          {loading ? <Loader2 className="mx-auto animate-spin" /> : <DonorTable rows={trash} actions={owner ? ["restore", "purge"] : ["restore"]} onAction={act} />}
        </div>
      )}
      {tab === "settings" && <SettingsPanel me={me} onChange={reloadMe} />}
      {tab === "logs" && <LogsPanel />}
      {tab === "ambulances" && <AmbulancePanel />}
      </main>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Edit donor">
          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-brand">ডোনার সম্পাদনা</h2>
              <button onClick={() => setEditing(null)} className="rounded-lg px-3 py-1 text-sm text-gray-500 hover:bg-gray-100">বন্ধ করুন</button>
            </div>
            <DonorForm mode="admin-edit" initial={editing} onSuccess={() => { setEditing(null); load(); }} />
          </div>
        </div>
      )}
    </div>
  );
}
