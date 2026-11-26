import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { markResearch } from "@/lib/market-news";

export const dynamic = "force-dynamic";

const schema = z.object({ symbol: z.string().min(1).max(24) });

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid research request." }, { status: 400 });
  }
  try {
    return NextResponse.json({
      ok: true,
      ...markResearch(user.id, parsed.data.symbol.toUpperCase()),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save research." },
      { status: 400 }
    );
  }
}
