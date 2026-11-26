import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getNewsFeed, researchStatus } from "@/lib/market-news";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  return NextResponse.json({
    ...getNewsFeed(),
    research: researchStatus(user.id),
  });
}
