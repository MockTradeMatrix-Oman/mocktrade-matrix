"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, ArrowUpRight, BookOpen, Check, CheckCircle2, ChevronRight, Info,
  Newspaper, ShieldCheck, Sparkles,
} from "lucide-react";
import { Card, SectionHead, cn } from "./ui";
import { ArticleReader } from "./article-reader";
import { useLang } from "./language-provider";
import { useToast } from "./toast";
import { useMarket } from "./socket";
import { RelativeTime } from "./relative-time";
import type { NewsItem, RegimeView } from "@/lib/news-types";

export type AssetSnapshot = {
  symbol: string;
  name: string;
  sector: string | null;
  priceLabel: string;
  changePct: number;
  sentiment: number;
  volatility: number;
  esg: number;
  bias: number;
  about: string | null;
};

type Related = Array<{
  symbol: string; name: string; class: string;
  price: number; prev_close: number; spark: number[];
}>;

export function AssetNews({
  snapshot,
  news,
  regime,
  researched,
  related,
  region,
}: {
  snapshot: AssetSnapshot;
  news: NewsItem[];
  regime: RegimeView;
  researched: boolean;
  related: Related;
  region: string;
}) {
  const { t } = useLang();
  const { push } = useToast();
  const router = useRouter();
  const { headlines, crash } = useMarket();
  const [logged, setLogged] = useState(researched);
  const [xp, setXp] = useState(0);
  const [selected, setSelected] = useState<NewsItem | null>(null);
  const started = useRef(false);

  // Opening a stock's news tab is the research action. The API is idempotent:
  // repeat opens never pay twice and the daily XP is capped server-side.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetch("/api/news/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbol: snapshot.symbol }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setLogged(true);
        setXp(Number(d.xp) || 0);
        if (d.first && d.xp > 0) {
          push({
            tone: "reward",
            title: t("Research logged"),
            body: t("+{xp} XP for reading {symbol}'s briefing today.", { xp: d.xp, symbol: snapshot.symbol }),
          });
        }
        router.refresh();
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.symbol]);

  const bias = snapshot.bias;
  const sentimentWord =
    snapshot.sentiment >= 0.35
      ? t("very positive")
      : snapshot.sentiment >= 0.1
        ? t("positive")
        : snapshot.sentiment <= -0.35
          ? t("very negative")
          : snapshot.sentiment <= -0.1
            ? t("negative")
            : t("neutral");

  const metrics: Array<{ label: string; value: string; tone?: string }> = [
    { label: t("Live price"), value: snapshot.priceLabel },
    {
      label: t("Today"),
      value: `${snapshot.changePct >= 0 ? "+" : ""}${snapshot.changePct.toFixed(2)}%`,
      tone: snapshot.changePct >= 0 ? "text-[#2f684a]" : "text-[#a63f30]",
    },
    {
      label: t("News sentiment"),
      value: sentimentWord,
      tone: snapshot.sentiment >= 0.1 ? "text-[#2f684a]" : snapshot.sentiment <= -0.1 ? "text-[#a63f30]" : undefined,
    },
    { label: t("Volatility"), value: `${(snapshot.volatility * 100).toFixed(2)}%` },
    {
      label: t("ESG score"),
      value: `${snapshot.esg}/100`,
      tone: snapshot.esg >= 75 ? "text-[#2f684a]" : snapshot.esg >= 55 ? "text-[#8a6a2f]" : "text-[#a63f30]",
    },
    {
      label: t("Regime pull"),
      value: `${bias >= 0 ? "+" : ""}${bias.toFixed(2)}`,
      tone: bias >= 0.2 ? "text-[#2f684a]" : bias <= -0.2 ? "text-[#a63f30]" : undefined,
    },
  ];

  const peers = related.filter((r) => r.symbol !== snapshot.symbol).slice(0, 5);
  const live = headlines[snapshot.symbol];
  const tense = crash.phase === "warning" || crash.phase === "recovery";
  const briefing = news.find((item) => item.scope === "briefing") ?? null;
  const notes = news.filter((item) => item.scope !== "briefing");
  const allArticles = briefing ? [briefing, ...notes] : notes;

  const showNext = () => {
    if (!selected || allArticles.length < 2) return;
    const index = allArticles.findIndex((item) => item.id === selected.id);
    setSelected(allArticles[(index + 1) % allArticles.length]);
  };

  return (
    <>
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <article className="paper overflow-hidden">
            <div className="paper-topstrip flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{t("MockTradeMagazine")}</span>
              <span>{t("Stock desk")} · {snapshot.symbol}</span>
              <span className="ml-auto">{t("Simulated edition")}</span>
            </div>
            <div className="px-5 py-5 sm:px-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="paper-kicker">{t("Research file")}</span>
                <span className="paper-chip">{t(regime.label)}</span>
                <span className="paper-chip">{t("simulated data")}</span>
              </div>
              <h1 className="paper-masthead-sm mt-3 text-center">{snapshot.name}</h1>
              <div className="paper-byline mt-1 text-center">
                {snapshot.symbol} · {snapshot.sector ?? t("this sector")} · {region}
              </div>

              <div className="paper-rule my-4" />

              <div className="grid grid-cols-2 gap-px bg-[var(--paper-line)] sm:grid-cols-3">
                {metrics.map((m) => (
                  <div key={m.label} className="bg-[#f3ebd6] px-3 py-2.5">
                    <div className="paper-byline text-[8px]">{m.label}</div>
                    <div className={cn("num paper-body mt-1 text-[12px] font-semibold", m.tone)}>{m.value}</div>
                  </div>
                ))}
              </div>

              <div className="paper-rule my-4" />

              <p className="paper-body text-[12px]">{snapshot.about ?? t("A simulated instrument in the MockTrade Matrix universe.")}</p>
              <div className="paper-note mt-3 flex items-start gap-2">
                <Sparkles size={12} className="mt-0.5 shrink-0 text-[#8a6a2f]" />
                <p className="paper-body text-[11px]">
                  {t("Today's {theme} theme puts {sector} {direction}. Use the articles below and the price chart together — neither alone is a decision.", {
                    theme: t(regime.label),
                    sector: snapshot.sector ?? t("this sector"),
                    direction: bias >= 0.2 ? t("in focus") : bias <= -0.2 ? t("under pressure") : t("on neutral footing"),
                  })}
                </p>
              </div>
              {live && (
                <div className="paper-note mt-2 flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2f684a] text-[#2f684a] animate-live-pulse",
                      tense && "bg-[#a63f30] text-[#a63f30]"
                    )}
                  />
                  <div>
                    <div className="paper-byline text-[8px]">{t("Live wire")}</div>
                    <div className="paper-body text-[11px]">{live}</div>
                  </div>
                </div>
              )}

              {briefing && (
                <div className="mt-5">
                  <span className="paper-kicker">{t("Lead story")}</span>
                  <h2 className="paper-headline mt-2 text-[21px] sm:text-[25px]">{briefing.headline}</h2>
                  <div className="paper-byline mt-1">{t("By the Market Desk")} · <RelativeTime ts={briefing.created_at} /></div>
                  <p className="paper-body mt-2 text-[12px]">{briefing.body}</p>
                  <button onClick={() => setSelected(briefing)} className="paper-link mt-2 inline-flex items-center gap-1 text-[10px] font-semibold">
                    {t("Read full briefing")} <ArrowRight size={11} />
                  </button>
                </div>
              )}
            </div>
          </article>

          <section className="paper p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className="paper-kicker">{t("Stock desk")}</div>
                <h2 className="paper-masthead-sm mt-1">{t("News & research notes")}</h2>
              </div>
              <span className="paper-chip">{notes.length} {t("Notes")}</span>
            </div>
            <div className="paper-rule my-4" />
            {notes.length === 0 ? (
              <p className="paper-body py-5 text-center text-[12px]">{t("No notes for this instrument today.")}</p>
            ) : (
              <div className="paper-columns">
                {notes.map((item) => (
                  <article key={item.id} className="paper-story">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="paper-kicker">
                        {t(item.scope === "alert" ? "Research note" : item.scope === "sector" ? "Sector" : "Stock")}
                      </span>
                      {item.sector && <span className="paper-chip">{item.sector}</span>}
                      <span className="paper-byline ml-auto text-[8px]"><RelativeTime ts={item.created_at} /></span>
                    </div>
                    <h3 className="mt-2 text-[15px]">{item.headline}</h3>
                    <p className="paper-body mt-1.5 text-[11px]">{item.body}</p>
                    <div className="paper-byline mt-2">
                      {t("By the Market Desk")} · {item.sentiment >= 0.25 ? t("Positive") : item.sentiment <= -0.25 ? t("Negative") : t("Neutral")}
                    </div>
                    <button
                      onClick={() => setSelected(item)}
                      className="paper-link mt-2 inline-flex items-center gap-1 text-[10px] font-semibold"
                    >
                      {t("Read article")} <ArrowRight size={11} />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4">
          <Card className={cn("p-4", logged ? "glow-green" : "")}>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[rgba(47,227,160,.25)] bg-[rgba(47,227,160,.08)] text-[#5beeb9]">
                {logged ? <CheckCircle2 size={15} /> : <BookOpen size={15} />}
              </span>
              <div>
                <div className="text-[12.5px] font-semibold">{logged ? t("Researched today") : t("Research this stock")}</div>
                <div className="text-[9px] uppercase tracking-[0.1em] text-muted">{t("one instrument · once per day")}</div>
              </div>
            </div>
            <p className="mt-3 text-[10.5px] leading-relaxed text-muted">
              {logged
                ? xp > 0
                  ? t("Logged. +{xp} XP added for today's research.", { xp })
                  : t("Already logged today. Repeat reading stays free.")
                : t("Opening this log automatically records your research.")}
            </p>
            <div className="mt-3 space-y-1.5">
              {[
                t("Read the daily briefing"),
                t("Compare the news with the price chart"),
                t("Check volatility and ESG before sizing"),
              ].map((line) => (
                <div key={line} className="flex items-center gap-2 text-[10.5px] text-[#b9c2d2]">
                  <Check size={10} className="text-[#5beeb9]" /> {line}
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] p-2.5">
              <Info size={11} className="mt-0.5 shrink-0 text-muted" />
              <p className="text-[9.5px] leading-relaxed text-muted">
                {t("Simulation research only. No real asset changes hands and credits never convert to money.")}
              </p>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-white/[0.06] p-4">
              <SectionHead title={t("Keep researching")} subtitle={t("More instruments in the universe")} />
            </div>
            <div className="divide-y divide-white/[0.05]">
              {peers.map((peer) => (
                <Link key={peer.symbol} href={`/markets/${peer.symbol}?tab=news`} className="flex items-center gap-2 p-3 hover:bg-white/[0.02]">
                  <Newspaper size={12} className="text-[#7fdcff]" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold">{peer.symbol}</div>
                    <div className="truncate text-[9.5px] text-muted">{peer.name}</div>
                  </div>
                  <ChevronRight size={12} className="ml-auto text-muted" />
                </Link>
              ))}
            </div>
            <Link href="/news" className="btn btn-dark btn-sm m-3 w-[calc(100%-1.5rem)] justify-center">
              {t("Open daily briefing")} <ArrowUpRight size={12} />
            </Link>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 text-[10.5px] text-muted">
              <ShieldCheck size={13} className="text-[#5beeb9]" />
              {t("Zero real money")}
            </div>
            <p className="mt-2 text-[9.5px] leading-relaxed text-muted">
              {t("News, briefings and research notes describe a simulated market driven by this app's engine. They are not real reporting or investment advice.", { region })}
            </p>
          </Card>
        </div>
      </div>

      <ArticleReader
        item={selected}
        onClose={() => setSelected(null)}
        onNext={selected && allArticles.length > 1 ? showNext : undefined}
        done={selected?.symbol ? logged : false}
      />
    </>
  );
}
