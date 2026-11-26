"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Highlighter, ShieldCheck, X } from "lucide-react";
import { Modal, cn } from "./ui";
import { useLang } from "./language-provider";
import { RelativeTime } from "./relative-time";
import { annotateCopy, type LiteracyKind } from "@/lib/media-literacy";
import type { NewsItem } from "@/lib/news-types";

/** Break engine copy into readable newspaper paragraphs. */
function paragraphs(body: string): string[] {
  const clean = body.trim();
  if (!clean) return [];
  const blocked = clean.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  if (blocked.length > 1) return blocked;
  if (clean.length < 240) return [clean];
  const sentences = clean.match(/[^.!?]+[.!?]+(?:\s|$)/g) ?? [clean];
  if (sentences.length < 2) return [clean];
  const midpoint = Math.ceil(sentences.length / 2);
  return [
    sentences.slice(0, midpoint).join(" ").trim(),
    sentences.slice(midpoint).join(" ").trim(),
  ].filter(Boolean);
}

const legend: Array<{ kind: LiteracyKind; label: string; color: string }> = [
  { kind: "data", label: "Engine data", color: "#2f6f9e" },
  { kind: "interpretation", label: "Editor's reading", color: "#2f684a" },
  { kind: "caution", label: "Caution", color: "#9a6b1f" },
];

/** Full-page MockTradeMagazine reader for one simulated article. */
export function ArticleReader({
  item,
  onClose,
  onNext,
  done,
}: {
  item: NewsItem | null;
  onClose: () => void;
  onNext?: () => void;
  done?: boolean;
}) {
  const { t } = useLang();
  const [markup, setMarkup] = useState(false);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => setActive(null), [item?.id]);

  if (!item) return null;

  const scopeLabel =
    item.scope === "briefing"
      ? t("Briefing")
      : item.scope === "sector"
        ? t("Sector")
        : item.scope === "alert"
          ? t("Research note")
          : t("Stock");
  const tone =
    item.sentiment >= 0.25
      ? t("Positive")
      : item.sentiment <= -0.25
        ? t("Negative")
        : t("Neutral");

  const labelFor = (kind: LiteracyKind) =>
    kind === "data" ? t("Engine data") : kind === "caution" ? t("Caution") : t("Editor's reading");
  const noteFor = (kind: LiteracyKind) =>
    kind === "data"
      ? t("This line is anchored in numbers produced by the simulation's engine — price, volatility, sentiment, ESG or regime bias.")
      : kind === "caution"
        ? t("This line is a caution. It tells you what to check next, but it does not predict what will happen.")
        : t("This line is the editor's reading of today's simulated theme. It connects data to a view; it is not a fact about the real world.");

  const lines = annotateCopy(item.body);

  return (
    <Modal open onClose={onClose} width={780}>
      <article className="paper paper-reader animate-fade-in">
        <div className="paper-topstrip flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{t("MockTradeMagazine")}</span>
          <span>{t("Simulated edition")}</span>
          <button
            onClick={onClose}
            className="ml-auto inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 transition hover:bg-white/10"
            aria-label={t("Close")}
          >
            <X size={12} /> {t("Close")}
          </button>
        </div>
        <div className="px-5 py-6 sm:px-8 sm:py-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="paper-kicker">{scopeLabel}</span>
            <span className="paper-chip">{tone}</span>
            {item.sector && <span className="paper-chip">{item.sector}</span>}
            {item.symbol && (
              <span className="paper-chip">
                {done ? <Check size={9} /> : null} {item.symbol}
              </span>
            )}
            <button
              onClick={() => setMarkup((value) => !value)}
              className={cn(
                "paper-chip transition",
                markup && "border-[#2f684a] bg-[#2f684a] text-[#f3ebd6]"
              )}
              aria-pressed={markup}
            >
              <Highlighter size={9} /> {markup ? t("Hide mark-up") : t("Mark-up mode")}
            </button>
            <span className="ml-auto text-[10px] text-[#6b6252]"><RelativeTime ts={item.created_at} /></span>
          </div>

          <h2 className="paper-headline mt-3 text-[26px] leading-[1.1] sm:text-[34px]">{item.headline}</h2>
          <div className="paper-byline mt-3">
            {t("By the Market Desk")} · {t("Zero real money")}
          </div>

          <div className="paper-rule mt-5" />

          <div className={cn("paper-body mt-5", !markup && "article-body")}>
            {markup ? (
              <div>
                <p className="paper-byline mb-2">{t("Tap any colored line to see why it is tagged.")}</p>
                <div className="mb-4 flex flex-wrap gap-3">
                  {legend.map((item) => (
                    <span key={item.kind} className="inline-flex items-center gap-1.5 text-[9px] font-semibold text-[#6b6252]">
                      <span className="h-2 w-4 rounded-sm" style={{ background: item.color }} />
                      {t(item.label)}
                    </span>
                  ))}
                </div>
                {lines.map((line, index) => (
                  <div key={index}>
                    <button
                      onClick={() => setActive(active === index ? null : index)}
                      className={cn("literacy-line", `literacy-${line.kind}`)}
                      aria-expanded={active === index}
                    >
                      {line.text}
                    </button>
                    {active === index && (
                      <div className={cn("literacy-note", `literacy-note-${line.kind}`)}>
                        <Highlighter size={12} className="mt-0.5 shrink-0" />
                        <div>
                          <div className="font-bold uppercase tracking-[0.08em]">{labelFor(line.kind)}</div>
                          <div className="mt-0.5">{noteFor(line.kind)}</div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              paragraphs(item.body).map((paragraph, index) => <p key={index}>{paragraph}</p>)
            )}
          </div>

          <div className="paper-note mt-6 flex items-start gap-2">
            <ShieldCheck size={13} className="mt-0.5 shrink-0" />
            <span>
              {t("This is generated copy from the simulation, not a real news report or investment advice.")}
            </span>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <button onClick={onClose} className="btn btn-dark btn-sm">
              <ArrowLeft size={12} /> {t("Back to front page")}
            </button>
            {onNext && (
              <button onClick={onNext} className="btn btn-dark btn-sm">
                {t("Next article")} <ArrowRight size={12} />
              </button>
            )}
            {item.symbol && (
              <Link href={`/markets/${item.symbol}?tab=news`} onClick={onClose} className="paper-link ml-auto inline-flex items-center gap-1 text-[11px] font-semibold">
                {t("Open stock research")} <ArrowUpRight size={12} />
              </Link>
            )}
          </div>
        </div>
      </article>
    </Modal>
  );
}
