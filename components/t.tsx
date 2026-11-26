"use client";

import type { TemplateParams } from "@/lib/i18n";
import { useLang } from "./language-provider";

/**
 * Translate a single dynamic string inside a server-rendered page.
 *
 * The language provider rewrites literal text nodes, but it cannot reconstruct
 * interpolated copy such as "Best 9/12". Server pages use this component for
 * those few spots so the translated template stays live when the learner
 * switches language without a reload.
 */
export function T({ k, p }: { k: string; p?: TemplateParams }) {
  const { t } = useLang();
  return <>{t(k, p)}</>;
}
