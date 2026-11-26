/**
 * Tiny in-process fixed-window limiter for authentication endpoints.
 * The app runs as one custom Node server, so a module-level Map is enough and
 * avoids adding a Redis dependency just to slow down credential guessing.
 */

const g = globalThis as unknown as {
  __mtm_auth_limits?: Map<string, number[]>;
};

const buckets = (g.__mtm_auth_limits ??= new Map<string, number[]>());

function clientIp(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkRateLimit(scope: string, req: Request, limit: number, windowMs: number) {
  const key = `${scope}:${clientIp(req)}`;
  const cutoff = Date.now() - windowMs;
  const hits = (buckets.get(key) ?? []).filter((t) => t > cutoff);

  if (hits.length >= limit) {
    const retryAfter = Math.max(1, Math.ceil((hits[0] + windowMs - Date.now()) / 1000));
    buckets.set(key, hits);
    return { ok: false, retryAfter };
  }

  hits.push(Date.now());
  buckets.set(key, hits);
  return { ok: true, retryAfter: 0 };
}

export function rateLimitedResponse(retryAfter: number, message = "Too many attempts. Please try again shortly.") {
  return new Response(
    JSON.stringify({ error: message }),
    {
      status: 429,
      headers: {
        "content-type": "application/json",
        "retry-after": String(retryAfter),
        "cache-control": "no-store",
      },
    }
  );
}
