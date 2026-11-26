import { NextResponse } from "next/server";
import { one } from "@/lib/db";
import { engineStatus } from "@/lib/engine";

export const dynamic = "force-dynamic";

type RuntimeState = {
  restoreOk?: boolean;
  engineOk?: boolean;
  ready?: boolean;
};

export async function GET() {
  try {
    const row = one<{ ok: number }>("SELECT 1 AS ok");
    if (!row || Number(row.ok) !== 1) throw new Error("database check failed");

    // During `next build` or `next dev` there is no custom-server state; treat
    // those as ready so local tooling and background startup checks still work.
    const runtime = (globalThis as any).__mtm_runtime as RuntimeState | undefined;
    const restoreOk = runtime?.restoreOk ?? true;
    const engineOk = runtime?.engineOk ?? true;
    const ready = runtime?.ready ?? true;
    const db = "ok";

    return NextResponse.json(
      {
        ok: ready && restoreOk && engineOk,
        db,
        ready,
        restore: restoreOk ? "ok" : "failed",
        engine: engineStatus(),
        uptime: Math.round(process.uptime()),
      },
      {
        status: ready && restoreOk && engineOk ? 200 : 503,
        headers: { "cache-control": "no-store" },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        db: "error",
        ready: false,
        error: err instanceof Error ? err.message : "unknown error",
      },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }
}
