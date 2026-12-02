import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { news } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

// খবরের ছবি। প্রকাশিত হলে সবাই দেখতে পারবে; অপ্রকাশিত হলে শুধু অ্যাডমিন (প্রিভিউয়ের জন্য)।
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return new NextResponse(null, { status: 404 });
  const [row] = await db.select({ img: news.imageData, published: news.published }).from(news).where(eq(news.id, id));
  if (!row?.img) return new NextResponse(null, { status: 404 });
  if (!row.published && !(await requireAdmin(req))) return new NextResponse(null, { status: 404 });
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(row.img);
  if (!m) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(Buffer.from(m[2], "base64")), {
    headers: {
      "Content-Type": m[1],
      "Cache-Control": row.published ? "public, max-age=3600, stale-while-revalidate=86400" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
