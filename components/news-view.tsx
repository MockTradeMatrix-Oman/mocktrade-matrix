"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight, ArrowUpRight, Check, ChevronRight, Highlighter, Newspaper, Radar, Search,
  TrendingDown, TrendingUp, Zap,
} from "lucide-react";
import { cn } from "./ui";
import { useMarket } from "./socket";
import { useLang } from "./language-provider";
import { ArticleReader } from "./article-reader";
import { RelativeTime } from "./relative-time";
import { buildSignalSet } from "@/lib/media-literacy";
import type { NewsFeed, NewsItem } from "@/lib/news-types";

type Research = { done: string[]; count: number; xpToday: number; universe: number };
type ScopeFilter = "all" | "briefing" | "sector" | "alert" | "asset";

function biasLabel(bias: number) {
  if (bias >= 0.2) return "favoured";
  if (bias <= -0.2) return "pressured";
  return "neutral";
}

function toneLabel(value: number, t: (key: string) => string) {
  if (value >= 0.25) return t("Positive");
  if (value <= -0.25) return t("Negative");
  return t("Neutral");
}

function scopeLabel(scope: NewsItem["scope"], t: (key: string) => string) {
  if (scope === "briefing") return t("Briefing");
  if (scope === "sector") return t("Sector");
  if (scope === "alert") return t("Research note");
  return t("Stock");
}

export function NewsView({ feed, research, region }: { feed: NewsFeed; research: Research; region: string }) {
  const { t } = useLang();
  const { headlines, lastTick, crash } = useMarket();
  const [scope, setScope] = useState<ScopeFilter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<NewsItem | null>(null);
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [mounted, setMounted] = useState(false);
  const [challengeRound, setChallengeRound] = useState(0);
  const [challengePick, setChallengePick] = useState<number | null>(null);

  useEffect(() => {
    setMounted(true);
    const id = setInterval(() => setNowTs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => setChallengePick(null), [challengeRound, feed.dayKey]);

  const symbols = useMemo(
    () => Array.from(new Set(feed.items.map((i) => i.symbol).filter((s): s is string => Boolean(s)))),
    [feed.items]
  );

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return feed.items.filter((item) => {
      if (scope !== "all" && item.scope !== scope) return false;
      if (!q) return true;
      return `${item.headline} ${item.body} ${item.symbol ?? ""} ${item.sector ?? ""}`.toLowerCase().includes(q);
    });
  }, [feed.items, scope, query]);

  const lead = feed.briefing ?? items[0] ?? null;
  const frontPageOnly = scope === "all" && !query.trim();
  const stories = frontPageOnly ? items.filter((item) => item.id !== lead?.id) : items;
  const signalSet = useMemo(
    () => buildSignalSet(feed.items.map((item) => item.body), challengeRound),
    [feed.items, challengeRound]
  );

  const hoursLeft = Math.max(0, Math.ceil((feed.regime.nextAt - nowTs) / 3_600_000));
  const doneSet = new Set(research.done);
  const live = Object.entries(headlines).slice(0, 4);
  const tense = crash.phase === "warning" || crash.phase === "recovery";
  const researchTotal = Math.max(1, symbols.length || research.universe);
  const researchPct = Math.min(100, (research.count / researchTotal) * 100);
  const editionNo = feed.dayKey.replace(/-/g, "");

  const tabs: Array<{ id: ScopeFilter; label: string }> = [
    { id: "all", label: t("All") },
    { id: "briefing", label: t("Briefing") },
    { id: "sector", label: t("Sectors") },
    { id: "alert", label: t("Notes") },
    { id: "asset", label: t("Stocks") },
  ];

  const showNext = () => {
    if (!selected || stories.length === 0) return;
    const index = stories.findIndex((item) => item.id === selected.id);
    setSelected(stories[(index + 1) % stories.length]);
  };

  return (
    <div className="space-y-4">
      {/* front page */}
      <article className={cn("paper overflow-hidden", tense && "glow-red")}>
        <div className="paper-topstrip flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-2">
            <span
              className={cn(
                "inline-block h-1.5 w-1.5 rounded-full bg-[#5beeb9] text-[#5beeb9] animate-live-pulse",
                tense && "bg-[#ffc061] text-[#ffc061]"
              )}
            />
            {t("MockTradeMagazine")} · {t("Simulated daily edition")}
          </span>
          <span>{t("Paper edition")}</span>
          <span className="ml-auto">{t("Zero real money")}</span>
        </div>

        <div className="px-5 py-6 sm:px-8 sm:py-7">
          <div className="text-center">
            <div className="paper-kicker">{t("Established in this simulation")}</div>
            <h1 className="paper-masthead mt-2">{t("MockTradeMagazine")}</h1>
            <div className="paper-rule my-4" />
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 paper-byline">
              <span>{t("{day} · UTC", { day: feed.dayKey })}</span>
              <span>{t("Edition No. {n}", { n: editionNo })}</span>
              <span>{mounted ? t("Next briefing in {count}h", { count: hoursLeft }) : "Next briefing in —"}</span>
            </div>
          </div>

          <div className="paper-rule my-5" />

          <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="paper-kicker">{t("Lead story")}</span>
                <span className="paper-chip">{t(feed.regime.label)}</span>
                <span className="paper-chip">{toneLabel(feed.regime.tone === "bull" ? 1 : feed.regime.tone === "bear" ? -1 : 0, t)}</span>
              </div>
              {lead && (
                <>
                  <h2 className="paper-headline mt-3 text-[27px] sm:text-[34px]">{lead.headline}</h2>
                  <div className="paper-byline mt-2">
                    {t("By the Market Desk")} · <RelativeTime ts={lead.created_at} /> · {region}
                  </div>
                  <p className="paper-deck mt-3">{feed.regime.summary}</p>
                  <p className="paper-body mt-3">{lead.body}</p>
                  <button onClick={() => setSelected(lead)} className="paper-link mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold">
                    {t("Read full briefing")} <ArrowRight size={12} />
                  </button>
                </>
              )}
            </div>

            <aside className="lg:border-l lg:border-[var(--paper-line)] lg:pl-6">
              <div className="paper-kicker">{t("Market at a glance")}</div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <div className="paper-byline">{t("Regime")}</div>
                  <div className="paper-body mt-0.5 font-semibold">{t(feed.regime.label)}</div>
                </div>
                <div>
                  <div className="paper-byline">{t("Research queue")}</div>
                  <div className="num paper-body mt-0.5 font-semibold">{research.count}/{symbols.length || research.universe}</div>
                </div>
              </div>
              <div className="paper-rule my-4" />
              <div className="paper-kicker">{t("Watch sectors")}</div>
              {feed.regime.focusSectors.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {feed.regime.focusSectors.map((sector) => {
                    const bias = feed.regime.sectorBias[sector] ?? 0;
                    return (
                      <span key={sector} className="paper-chip">
                        {bias >= 0 ? <TrendingUp size={9} /> : <TrendingDown size={9} />}
                        {sector} · {t(biasLabel(bias))}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="paper-body mt-2 text-[11px]">{t("No featured sector today")}</p>
              )}
              <div className="paper-rule my-4" />
              <div className="paper-kicker">{t("Live wire")}</div>
              {live.length ? (
                <div className="mt-2 space-y-2">
                  {live.map(([symbol, headline]) => (
                    <Link key={symbol} href={`/markets/${symbol}?tab=news`} className="group flex items-start gap-2">
                      <span className={cn("mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2f684a] text-[#2f684a] animate-live-pulse", tense && "bg-[#a63f30] text-[#a63f30]")} />
                      <span className="paper-body text-[11px] leading-relaxed group-hover:text-[var(--paper-accent)]">{headline}</span>
                      <span className="num ml-auto shrink-0 text-[9px] font-bold text-[var(--paper-accent)]">{symbol}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="paper-body mt-2 text-[11px]">{t("Headlines appear here as the simulation publishes them.")}</p>
              )}
              <div className="paper-byline mt-4 text-[8px]">
                {t("Market engine tick")} {mounted ? new Date(lastTick || nowTs).toLocaleTimeString() : "--:--"}
              </div>
            </aside>
          </div>
        </div>
      </article>

      {/* section columns */}
      <section className="paper p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="paper-kicker">{t("Today's editions")}</div>
            <h2 className="paper-masthead-sm mt-1">{t("Markets & Research")}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="paper-search">
              <Search size={12} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("Search stories")}
                aria-label={t("Search stories")}
              />
            </label>
          </div>
        </div>

        <div className="paper-rule my-4" />
        <div className="flex flex-wrap gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setScope(tab.id)}
              className={cn("paper-tab", scope === tab.id && "paper-tab-active")}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="paper-rule mt-1 mb-5" />

        {stories.length === 0 ? (
          <p className="paper-body py-6 text-center text-[12px]">{t("No stories match that filter.")}</p>
        ) : (
          <div className="paper-columns">
            {stories.map((item) => (
              <PaperStory
                key={item.id}
                item={item}
                done={item.symbol ? doneSet.has(item.symbol) : false}
                onOpen={() => setSelected(item)}
              />
            ))}
          </div>
        )}
      </section>

      {/* media literacy practice */}
      <section className="paper p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="paper-kicker">{t("Media literacy")}</div>
            <h2 className="paper-masthead-sm mt-1">{t("Signal or Noise?")}</h2>
          </div>
          <span className="paper-chip"><Highlighter size={9} /> {t("Practice only")}</span>
        </div>
        <div className="paper-rule my-4" />

        {signalSet ? (
          <>
            <p className="paper-body text-[12px]">{t("Which line is backed by a number from the engine?")}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {signalSet.options.map((option, index) => {
                const answered = challengePick !== null;
                const isAnswer = index === signalSet.answerIndex;
                const isPicked = challengePick === index;
                return (
                  <button
                    key={`${challengeRound}-${index}`}
                    onClick={() => { if (!answered) setChallengePick(index); }}
                    className={cn(
                      "paper-story text-left transition",
                      answered && isAnswer && "literacy-answer",
                      answered && isPicked && !isAnswer && "literacy-miss"
                    )}
                  >
                    <span className="paper-byline">{String.fromCharCode(65 + index)}</span>
                    <p className="paper-body mt-1 text-[11px]">{option}</p>
                    {answered && isAnswer && (
                      <span className="paper-link mt-2 inline-flex items-center gap-1 text-[10px] font-bold">
                        <Check size={10} /> {t("Engine data")}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {challengePick !== null && (
              <div className={cn("literacy-note mt-4", challengePick === signalSet.answerIndex ? "literacy-answer" : "literacy-miss")}>
                <Highlighter size={13} className="mt-0.5 shrink-0" />
                <span>
                  {challengePick === signalSet.answerIndex
                    ? t("Correct — that is engine data.")
                    : t("Not quite. Look for a number or a named engine metric.")}
                </span>
              </div>
            )}

            <button onClick={() => setChallengeRound((round) => round + 1)} className="paper-link mt-3 inline-flex items-center gap-1 text-[10px] font-semibold">
              {t("New set")} <ArrowRight size={11} />
            </button>
          </>
        ) : (
          <p className="paper-body text-[12px]">{t("Not enough engine copy for today's practice set.")}</p>
        )}

        <p className="paper-body mt-4 text-[10px]">
          {t("Practice only — no XP, no real money, and no claim about real markets.")}
        </p>
      </section>

      {/* research desk */}
      <section className="paper p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="paper-kicker">{t("Research desk")}</span>
          <span className="paper-chip">{research.count}/{researchTotal} {t("Researched today")}</span>
        </div>
        <h2 className="paper-masthead-sm mt-2">{t("Research queue")}</h2>
        <p className="paper-body mt-2 max-w-2xl text-[12px]">{t("Open a stock's news to log it for today")}</p>
        <div className="mt-3 h-1.5 w-full overflow-hidden bg-[rgba(78,64,41,.16)]">
          <div className="h-full bg-[#2f684a]" style={{ width: `${researchPct}%` }} />
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {symbols.slice(0, 16).map((symbol) => {
            const done = doneSet.has(symbol);
            return (
              <Link
                key={symbol}
                href={`/markets/${symbol}?tab=news`}
                className={cn("paper-chip transition", done && "paper-chip-done")}
              >
                {done ? <Check size={9} /> : <ChevronRight size={9} />}
                {symbol}
              </Link>
            );
          })}
        </div>
        <p className="paper-body mt-4 text-[11px]">
          {t("Research pays up to {xp} XP a day, 3 XP per instrument. Reading is free and never converts to cash.", { xp: 15 })}
        </p>
      </section>

      <div className="paper-note flex items-start gap-2">
        <Newspaper size={13} className="mt-0.5 shrink-0" />
        <span>
          {t("The newsroom, regime and research notes are produced by this simulation from live engine data. They are not real news, investment advice, or a signal to trade real capital.")}
        </span>
      </div>

      <div className="flex items-center justify-center gap-2 text-[9px] text-muted">
        <Radar size={10} /> {t("Reading room")} · {region}
      </div>

      <ArticleReader
        item={selected}
        onClose={() => setSelected(null)}
        onNext={selected && stories.length > 1 ? showNext : undefined}
        done={selected?.symbol ? doneSet.has(selected.symbol) : false}
      />

    </div>
  );
}

function PaperStory({
  item,
  done,
  onOpen,
}: {
  item: NewsItem;
  done: boolean;
  onOpen: () => void;
}) {
  const { t } = useLang();
  return (
    <article className="paper-story">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="paper-kicker">{scopeLabel(item.scope, t)}</span>
        {item.symbol && (
          <span className={cn("paper-chip", done && "paper-chip-done")}>
            {done ? <Check size={9} /> : <Zap size={9} />}
            {item.symbol}
          </span>
        )}
        {item.sector && <span className="paper-chip">{item.sector}</span>}
        <span className="paper-byline ml-auto text-[8px]"><RelativeTime ts={item.created_at} /></span>
      </div>
      <h3 className="mt-2">{item.headline}</h3>
      <p className="paper-body mt-1.5 text-[11.5px]">{item.body}</p>
      <div className="paper-byline mt-2">{t("By the Market Desk")} · {toneLabel(item.sentiment, t)}</div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button onClick={onOpen} className="paper-link inline-flex items-center gap-1 text-[10px] font-semibold">
          {t("Read article")} <ArrowRight size={11} />
        </button>
        {item.symbol && (
          <Link href={`/markets/${item.symbol}?tab=news`} className="paper-link inline-flex items-center gap-1 text-[10px] font-semibold">
            {item.symbol} <ArrowUpRight size={10} />
          </Link>
        )}
      </div>
    </article>
  );
}
