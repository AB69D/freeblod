"use client";

import { useEffect, useRef, useState } from "react";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * স্ক্রল করে সামনে এলে ভেতরের জিনিস নিচ থেকে ভেসে ওঠে।
 * শুরুতে লুকানো থাকে না: শুধু যেগুলো স্ক্রিনের নিচে, JS সেগুলোকেই লুকায় (JS ফেইল করলেও লেখা দেখা যায়)।
 */
export function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || !("IntersectionObserver" in window)) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    el.classList.add("reveal-wait");
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        el.classList.add("reveal-in");
        el.classList.remove("reveal-wait");
        io.disconnect();
      },
      { rootMargin: "0px 0px -8% 0px" }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      el.classList.remove("reveal-wait");
    };
  }, []);
  return (
    <div ref={ref} className={className} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/** সংখ্যা ০ থেকে গুনে ওঠে (স্ক্রিনে আসার পর)। স্ক্রিন রিডার সবসময় আসল সংখ্যাটাই পায়। */
export function CountUp({ value, duration = 1200 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || !("IntersectionObserver" in window)) {
      setShown(value);
      return;
    }
    let frame = 0;
    setShown(0);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / duration);
        setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
        if (p < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, duration]);
  return (
    <span ref={ref} className="tabular-nums">
      <span aria-hidden>{shown.toLocaleString("en-US")}</span>
      <span className="sr-only">{value.toLocaleString("en-US")}</span>
    </span>
  );
}
