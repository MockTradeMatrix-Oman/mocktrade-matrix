"use client";

import { useEffect, useState } from "react";
import { timeAgo } from "@/lib/finance";

/**
 * `timeAgo` reads Date.now(), so rendering it during SSR produces a different
 * string from the first client render and React reports a hydration mismatch.
 * Render a stable placeholder until the component is mounted on the client.
 */
export function RelativeTime({ ts, placeholder = "" }: { ts: number; placeholder?: string }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return <>{mounted ? timeAgo(ts) : placeholder}</>;
}
