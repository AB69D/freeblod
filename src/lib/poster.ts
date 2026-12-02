/** ব্রাউজারেই ছবি (PNG) বানানো: ডোনার কার্ড ও রক্তের অনুরোধ পোস্টার। কোনো ফোন নম্বর ছবিতে যায় না। */

const W = 1080, H = 1350;

export type DonorPoster = { title: string; name: string; bloodGroup: string; area: string; line: string; site: string };
export type RequestPoster = { title: string; bloodGroup: string; units: string; hospital: string; area: string; date: string; call: string; site: string };

async function setup() {
  const family = getComputedStyle(document.body).fontFamily;
  // ক্যানভাসে লেখার আগে বাংলা ফন্ট লোড নিশ্চিত করা
  await Promise.all([500, 700].map((w) => document.fonts.load(`${w} 40px ${family}`, "রক্ত A+"))).catch(() => {});
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  c.textAlign = "center";
  /** জায়গার চেয়ে বড় হলে ফন্ট ছোট করে এক লাইনে লেখে */
  const text = (s: string, y: number, size: number, color = "#fff", weight = 700, max = W - 140) => {
    let px = size;
    do c.font = `${weight} ${px}px ${family}`;
    while (c.measureText(s).width > max && (px -= 2) > 22);
    c.fillStyle = color;
    c.fillText(s, W / 2, y, max);
  };
  return { canvas, c, text };
}

function background(c: CanvasRenderingContext2D, from: string, to: string) {
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, from);
  g.addColorStop(1, to);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = "rgba(255,255,255,0.06)";
  for (const [x, y, r] of [[960, 140, 260], [90, 1220, 320], [1040, 1040, 150]]) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
}

function drop(c: CanvasRenderingContext2D, cx: number, top: number, h: number, color: string) {
  const r = h * 0.36, cy = top + h - r;
  c.beginPath();
  c.moveTo(cx, top);
  c.bezierCurveTo(cx + r * 0.35, top + h * 0.22, cx + r, cy - r * 0.75, cx + r, cy);
  c.arc(cx, cy, r, 0, Math.PI);
  c.bezierCurveTo(cx - r, cy - r * 0.75, cx - r * 0.35, top + h * 0.22, cx, top);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

export async function drawDonorCard(d: DonorPoster): Promise<HTMLCanvasElement> {
  const { canvas, c, text } = await setup();
  background(c, "#c8102e", "#3b0611");
  text("Free Blood Bank", 120, 44, "#ffd7dd", 500);
  text(d.title, 230, 92);
  drop(c, W / 2, 290, 520, "#ffffff");
  text(d.bloodGroup, 680, 170, "#c8102e");
  text(d.name, 940, 80);
  text(d.area, 1015, 44, "#ffd7dd", 500);
  text(d.line, 1150, 46);
  text(d.site, 1270, 36, "#ffb3bf", 500);
  return canvas;
}

export async function drawRequestPoster(d: RequestPoster): Promise<HTMLCanvasElement> {
  const { canvas, c, text } = await setup();
  background(c, "#1d4a86", "#07142b");
  c.fillStyle = "#c8102e";
  c.fillRect(0, 0, W, 250);
  text(d.title, 165, 100);
  drop(c, W / 2, 300, 440, "#ffffff");
  text(d.bloodGroup, 640, 150, "#c8102e");
  text(d.units, 840, 60, "#ffd7dd");
  text(d.hospital, 945, 62);
  text(d.area, 1020, 46, "#bcd2f5", 500);
  text(d.date, 1095, 46, "#bcd2f5", 500);
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.roundRect(90, 1150, W - 180, 150, 36);
  c.fill();
  text(d.call, 1210, 38, "#374151", 500, W - 240);
  text(d.site, 1265, 40, "#c8102e", 700, W - 240);
  return canvas;
}
