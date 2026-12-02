import { NextRequest, NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { news } from "@/db/schema";

export const dynamic = "force-dynamic";

// Public: প্রকাশিত খবর (?limit=5&page=1) — পিন করা আগে, তারপর নতুন
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const limit = Math.min(30, Math.max(1, Number(sp.get("limit")) || 10));
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const where = eq(news.published, true);
    const [rows, [{ c }]] = await Promise.all([
      db
        .select({
          id: news.id,
          title: news.title,
          summary: news.summary,
          hasImage: sql<boolean>`${news.imageData} is not null`,
          pinned: news.pinned,
          publishedAt: news.publishedAt,
          updatedAt: news.updatedAt,
        })
        .from(news)
        .where(where)
        .orderBy(desc(news.pinned), desc(news.publishedAt), desc(news.id))
        .limit(limit)
        .offset((page - 1) * limit),
      db.select({ c: sql<number>`count(*)::int` }).from(news).where(where),
    ]);
    return NextResponse.json({ news: rows, total: c });
  } catch (err) {
    console.error("News list error:", err);
    return NextResponse.json({ news: [], total: 0 });
  }
}
