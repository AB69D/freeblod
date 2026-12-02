"use client";

import { useEffect } from "react";

// রুট লেআউটে ক্র্যাশ হলে "Application error" না দেখিয়ে ক্যাশ মুছে নিজে থেকে রিলোড করে
function recover(force: boolean) {
  try {
    const k = "fbb_recover_at";
    const last = Number(sessionStorage.getItem(k) || 0);
    if (!force && Date.now() - last < 20000) return;
    sessionStorage.setItem(k, String(Date.now()));
  } catch {}
  const done = () => window.location.reload();
  try {
    if ("caches" in window) caches.keys().then((ks) => Promise.all(ks.map((x) => caches.delete(x)))).then(done, done);
    setTimeout(done, 1500);
  } catch {
    done();
  }
}

export default function GlobalError() {
  useEffect(() => recover(false), []);
  return (
    <html lang="bn">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "6rem 1rem" }}>
        <h1 style={{ fontSize: "1.5rem", marginBottom: ".5rem" }}>লোড হচ্ছে…</h1>
        <p style={{ color: "#666", marginBottom: "1.5rem" }}>সাইট নতুন করে লোড করা হচ্ছে। না হলে নিচের বাটন চাপুন।</p>
        <button onClick={() => recover(true)} style={{ background: "#c8102e", color: "#fff", border: 0, padding: ".7rem 1.4rem", borderRadius: ".6rem", fontWeight: 600 }}>Reload</button>
      </body>
    </html>
  );
}
