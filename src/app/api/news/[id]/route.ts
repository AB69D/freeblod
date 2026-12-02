import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { news } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = Number((await params).id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "পাওয়া যায়নি" }, { status: 404 });
    const [row] = await db
      .select({
        id: news.id,
        title: news.title,
        summary: news.summary,
        body: news.body,
        hasImage: sql<boolean>`${news.imageData} is not null`,
        pinned: news.pinned,
        publishedAt: news.publishedAt,
        updatedAt: news.updatedAt,
      })
      .from(news)
      .where(and(eq(news.id, id), eq(news.published, true)));
    if (!row) return NextResponse.json({ error: "খবরটি পাওয়া যায়নি।" }, { status: 404 });
    return NextResponse.json({ item: row });
  } catch (err) {
    console.error("News get error:", err);
    return NextResponse.json({ error: "সার্ভার ত্রুটি, আবার চেষ্টা করুন।" }, { status: 500 });
  }
}
