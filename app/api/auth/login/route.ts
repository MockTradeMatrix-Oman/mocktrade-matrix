import { NextResponse } from "next/server";
import { z } from "zod";
import { one, type User } from "@/lib/db";
import { checkPassword, setSession } from "@/lib/auth";
import { recordDailyLogin } from "@/lib/streak";
import { checkRateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  const limit = checkRateLimit("login", req, 10, 15 * 60_000);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfter, "Too many sign-in attempts. Wait a few minutes.");

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });

  const email = parsed.data.email.toLowerCase();
  const user = one<User>("SELECT * FROM users WHERE lower(email) = lower(?)", email);
  if (!user) return NextResponse.json({ error: "No account found with those details." }, { status: 401 });

  const ok = await checkPassword(parsed.data.password, user.password_hash);
  if (!ok) return NextResponse.json({ error: "That password does not match our records." }, { status: 401 });

  const previousStreak = user.streak;
  const streak = recordDailyLogin(user);
  await setSession(user.id);
  return NextResponse.json({
    ok: true,
    redirect: user.role === "admin" ? "/admin" : "/dashboard",
    name: user.name,
    streak,
    streakUp: streak > previousStreak,
  });
}
