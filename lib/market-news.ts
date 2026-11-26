import "server-only";
import { all, one, run, tx, type Asset } from "./db";
import type { NewsFeed, NewsItem, NewsScope, RegimeView } from "./news-types";

/**
 * Simulated newsroom.
 *
 * Every UTC day the engine picks one deterministic market regime from the date.
 * That regime both writes the day's research copy and nudges sector drift in
 * the price loop, so reading the briefing actually changes what a learner
 * should expect when they invest. All copy is derived from simulation data —
 * it is never real-world reporting and never claims to be.
 */

const REGIMES: Array<Omit<RegimeView, "dayKey" | "nextAt">> = [
  {
    key: "risk-on",
    label: "Risk-on tech rally",
    tone: "bull",
    summary:
      "Risk appetite returns to the simulated tape. Technology and semiconductors lead, and momentum names can move quickly. Read the stock note before you chase a green candle.",
    focusSectors: ["Technology", "Semiconductors"],
    sectorBias: { Technology: 0.8, Semiconductors: 1, "Digital asset": 0.4, Financials: 0.2 },
  },
  {
    key: "rate-jitters",
    label: "Rate jitters",
    tone: "bear",
    summary:
      "A hawkish simulated rate narrative presses on growth and banks. Debt and insurance screens turn defensive. Position sizing matters more than picking a favourite name today.",
    focusSectors: ["Financials", "Debt"],
    sectorBias: { Financials: -0.6, Technology: -0.5, Debt: 0.6, Life: 0.4, Term: 0.3 },
  },
  {
    key: "energy-shock",
    label: "Energy supply shock",
    tone: "shock",
    summary:
      "A simulated supply shock lifts energy and commodities while pressuring transport and consumer names. Check which side of the shock your instrument sits on before you trade.",
    focusSectors: ["Energy", "Commodity"],
    sectorBias: { Energy: 1, Commodity: 0.85, Automotive: -0.55, Consumer: -0.35, Conglomerate: 0.2 },
  },
  {
    key: "banks-lead",
    label: "Banks set the pace",
    tone: "bull",
    summary:
      "Financials lead the simulated session while large caps provide ballast. Mid caps lag. A good day to compare balance-sheet quality, not just price direction.",
    focusSectors: ["Financials"],
    sectorBias: { Financials: 0.9, "Large cap": 0.35, "Mid cap": -0.25, Consumer: 0.15 },
  },
  {
    key: "crypto-riskoff",
    label: "Crypto risk-off",
    tone: "bear",
    summary:
      "Digital assets are the weak link in today's simulated session. Volatility is elevated and sentiment can flip without warning. The research panel shows the risk profile before you commit.",
    focusSectors: ["Digital asset", "Smart contracts", "Meme"],
    sectorBias: { "Digital asset": -1, "Smart contracts": -0.9, Meme: -1, Technology: -0.2 },
  },
  {
    key: "defensive-rotation",
    label: "Defensive rotation",
    tone: "rotation",
    summary:
      "Money rotates into debt, health and insurance in the simulation. High-beta names cool off. This is a research day: the calm tape hides plenty of sector divergence.",
    focusSectors: ["Debt", "Health", "Life"],
    sectorBias: { Debt: 0.7, Health: 0.6, Life: 0.6, Consumer: 0.4, Technology: -0.45, "Digital asset": -0.6, Meme: -0.7 },
  },
  {
    key: "earnings-season",
    label: "Earnings season",
    tone: "rotation",
    summary:
      "Simulated results season spreads winners and laggards across technology, consumer and auto names. Headline direction is noisy — use the research file, not a single line in the feed.",
    focusSectors: ["Technology", "Consumer", "Automotive"],
    sectorBias: { Technology: 0.45, Consumer: -0.2, Automotive: 0.35, Semiconductors: 0.5, "Large cap": 0.1 },
  },
  {
    key: "steady-hand",
    label: "Steady hand",
    tone: "calm",
    summary:
      "A quiet simulated session with no dominant theme. Small drifts dominate, which makes it a good day to practise process rather than prediction. Research still pays.",
    focusSectors: [],
    sectorBias: {},
  },
];

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dayKeyFor(ts: number = Date.now()) {
  return new Date(ts).toISOString().slice(0, 10);
}

export function nextDayAt(ts: number = Date.now()) {
  const d = new Date(ts);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

export function getRegime(ts: number = Date.now()): RegimeView {
  const dayKey = dayKeyFor(ts);
  const rand = mulberry32(hash("mtm-regime-" + dayKey));
  const base = REGIMES[Math.floor(rand() * REGIMES.length)];
  // A mild daily wobble keeps the same regime from feeling identical twice,
  // while staying deterministic for everyone on the same UTC day.
  const wobble = 0.85 + rand() * 0.3;
  const sectorBias: Record<string, number> = {};
  for (const [sector, bias] of Object.entries(base.sectorBias)) {
    sectorBias[sector] = Math.max(-1, Math.min(1, bias * wobble));
  }
  return { ...base, sectorBias, dayKey, nextAt: nextDayAt(ts) };
}

/** Sector pull applied to the price loop. Zero means no regime influence. */
export function sectorDrift(regime: RegimeView, sector: string | null) {
  if (!sector) return 0;
  return regime.sectorBias[sector] ?? 0;
}

function biasWord(bias: number) {
  if (bias >= 0.6) return "firmly in focus";
  if (bias >= 0.2) return "slightly favoured";
  if (bias <= -0.6) return "under pressure";
  if (bias <= -0.2) return "slightly out of favour";
  return "on a neutral footing";
}

function sentimentFor(bias: number, vol: number, rand: () => number) {
  const base = bias * 0.65 + (rand() - 0.5) * 0.5;
  return Math.max(-1, Math.min(1, base + (vol > 0.03 ? (rand() - 0.5) * 0.25 : 0)));
}

function briefingItem(regime: RegimeView, t: number): NewsItem {
  return {
    id: 0,
    day_key: regime.dayKey,
    scope: "briefing",
    symbol: null,
    sector: null,
    headline: `Daily briefing · ${regime.label}`,
    body: `${regime.summary} Regime key: ${regime.key}. Simulated newsroom — generated from the MockTrade Matrix engine, not real-world reporting.`,
    sentiment: regime.tone === "bull" ? 0.7 : regime.tone === "bear" ? -0.7 : regime.tone === "shock" ? -0.5 : 0,
    created_at: t,
  };
}

function assetItems(asset: Asset, regime: RegimeView, rand: () => number, t: number): NewsItem[] {
  const sector = asset.sector ?? "Unclassified";
  const bias = sectorDrift(regime, asset.sector);
  const sentiment = sentimentFor(bias, asset.volatility, rand);
  const price = asset.price < 10 ? asset.price.toFixed(3) : asset.price.toFixed(2);

  const lead =
    sentiment >= 0.45
      ? `${asset.name} firms up in the simulated session`
      : sentiment <= -0.45
        ? `${asset.name} cools as ${regime.label.toLowerCase()} bites`
        : `${asset.name} trades in a tight simulated range`;
  const second =
    bias >= 0.2
      ? `${sector} is ${biasWord(bias)} in today's briefing.`
      : bias <= -0.2
        ? `${sector} is ${biasWord(bias)} in today's briefing.`
        : `${sector} has no strong daily theme; the instrument's own profile matters more.`;

  const items: NewsItem[] = [
    {
      id: 0,
      day_key: regime.dayKey,
      scope: "asset",
      symbol: asset.symbol,
      sector: asset.sector,
      headline: lead,
      body: `${asset.symbol} last printed ${price} simulated USD. ${second} Volatility is ${(asset.volatility * 100).toFixed(2)}% per tick and the ESG score is ${asset.esg}/100. ${asset.about ?? ""} Simulated research copy from the engine — not real news.`,
      sentiment,
      created_at: t,
    },
  ];

  if (Math.abs(bias) >= 0.5 || asset.volatility >= 0.024 || rand() < 0.25) {
    const risk = asset.volatility >= 0.03 ? "very high" : asset.volatility >= 0.018 ? "elevated" : "moderate";
    items.push({
      id: 0,
      day_key: regime.dayKey,
      scope: "alert",
      symbol: asset.symbol,
      sector: asset.sector,
      headline: `Research note · ${asset.symbol} ${risk} volatility`,
      body: `Today's ${regime.label.toLowerCase()} theme leaves ${asset.symbol} ${biasWord(bias)}. Simulated tick volatility is ${risk} (${(asset.volatility * 100).toFixed(2)}%). ${bias < 0 ? "A research-first approach is wise before adding exposure." : "Confirm the move with price action before you size a position."} This is simulation guidance, not investment advice.`,
      sentiment: Math.max(-1, Math.min(1, bias * 0.5)),
      created_at: t + 1,
    });
  }
  return items;
}

function sectorItems(regime: RegimeView, assets: Asset[], rand: () => number, t: number): NewsItem[] {
  const groups = new Map<string, Asset[]>();
  for (const a of assets) {
    const sector = a.sector ?? "Unclassified";
    groups.set(sector, [...(groups.get(sector) ?? []), a]);
  }
  const focus = new Set(regime.focusSectors);
  const ordered = [...groups.entries()].sort(
    (x, y) => Number(focus.has(y[0])) - Number(focus.has(x[0])) || y[1].length - x[1].length
  );

  return ordered.slice(0, 6).map(([sector, members], index) => {
    const bias = sectorDrift(regime, sector);
    const avg = members.reduce((s, a) => s + a.volatility, 0) / Math.max(1, members.length);
    return {
      id: 0,
      day_key: regime.dayKey,
      scope: "sector" as NewsScope,
      symbol: null,
      sector,
      headline: `${sector} sector · ${biasWord(bias)}`,
      body: `${members.length} simulated instruments sit in ${sector}. Today's ${regime.label.toLowerCase()} briefing puts the group ${biasWord(bias)}; average simulated volatility is ${(avg * 100).toFixed(2)}% per tick. Members: ${members.map((m) => m.symbol).join(", ")}. Generated from simulation data only.`,
      sentiment: Math.max(-1, Math.min(1, bias)),
      created_at: t + 2 + index,
    };
  });
}

/** Idempotent: builds the day's articles once, including after a server restart. */
export function ensureDailyNews(ts: number = Date.now()) {
  const regime = getRegime(ts);
  const existing = one<{ c: number }>("SELECT COUNT(*) AS c FROM news_items WHERE day_key = ?", regime.dayKey)?.c ?? 0;
  if (existing > 0) return regime;

  const assets = all<Asset>("SELECT * FROM assets");
  const rand = mulberry32(hash("mtm-news-" + regime.dayKey));
  const t = Date.now();
  tx(() => {
    // Recheck inside the write transaction. Two workers can pass the first
    // check together; only one gets to insert the day's feed.
    const count = one<{ c: number }>("SELECT COUNT(*) AS c FROM news_items WHERE day_key = ?", regime.dayKey)?.c ?? 0;
    if (count > 0) return;
    const insert = (item: NewsItem) =>
      run(
        `INSERT INTO news_items (day_key, scope, symbol, sector, headline, body, sentiment, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        item.day_key, item.scope, item.symbol, item.sector, item.headline, item.body, item.sentiment, item.created_at
      );
    insert(briefingItem(regime, t));
    for (const sector of sectorItems(regime, assets, rand, t)) insert(sector);
    for (const asset of assets) for (const item of assetItems(asset, regime, rand, t)) insert(item);
  });
  return regime;
}

export function getNewsFeed(ts: number = Date.now()): NewsFeed {
  const regime = ensureDailyNews(ts);
  const items = all<NewsItem>(
    `SELECT * FROM news_items WHERE day_key = ?
     ORDER BY CASE scope WHEN 'briefing' THEN 0 WHEN 'alert' THEN 1 WHEN 'sector' THEN 2 ELSE 3 END,
              created_at DESC, id DESC`,
    regime.dayKey
  );
  return {
    dayKey: regime.dayKey,
    regime,
    briefing: items.find((i) => i.scope === "briefing") ?? null,
    items,
  };
}

export function getAssetNews(symbol: string, ts: number = Date.now()): NewsItem[] {
  const regime = ensureDailyNews(ts);
  return all<NewsItem>(
    `SELECT * FROM news_items WHERE day_key = ? AND (symbol = ? OR scope = 'briefing' OR scope = 'sector')
     ORDER BY CASE scope WHEN 'briefing' THEN 0 WHEN 'alert' THEN 1 WHEN 'sector' THEN 2 ELSE 3 END,
              created_at DESC, id DESC`,
    regime.dayKey,
    symbol
  );
}

const RESEARCH_XP_PER_SYMBOL = 3;
const RESEARCH_XP_DAILY_CAP = 15;

export function researchStatus(userId: number, ts: number = Date.now()) {
  const dayKey = dayKeyFor(ts);
  const rows = all<{ symbol: string }>("SELECT symbol FROM research_visits WHERE user_id = ? AND day_key = ?", userId, dayKey);
  return {
    dayKey,
    done: rows.map((r) => r.symbol),
    count: rows.length,
    xpToday: one<{ x: number }>("SELECT COALESCE(SUM(xp), 0) AS x FROM research_visits WHERE user_id = ? AND day_key = ?", userId, dayKey)?.x ?? 0,
    universe: one<{ c: number }>("SELECT COUNT(*) AS c FROM assets")?.c ?? 0,
  };
}

/** Marks one instrument as researched today. First open per symbol pays a
 *  small capped XP amount; repeat opens are free and never farm XP. */
export function markResearch(userId: number, symbol: string, ts: number = Date.now()) {
  const dayKey = dayKeyFor(ts);
  const asset = one<Asset>("SELECT * FROM assets WHERE symbol = ?", symbol);
  if (!asset) throw new Error("That instrument does not exist.");

  const prior = one<{ xp: number }>(
    "SELECT xp FROM research_visits WHERE user_id = ? AND day_key = ? AND symbol = ?",
    userId, dayKey, symbol
  );
  if (prior) {
    return { first: false, xp: 0, ...researchStatus(userId, ts) };
  }

  const xpToday = one<{ x: number }>(
    "SELECT COALESCE(SUM(xp), 0) AS x FROM research_visits WHERE user_id = ? AND day_key = ?",
    userId, dayKey
  )?.x ?? 0;
  const xp = Math.min(RESEARCH_XP_PER_SYMBOL, Math.max(0, RESEARCH_XP_DAILY_CAP - xpToday));
  tx(() => {
    run(
      `INSERT OR IGNORE INTO research_visits (user_id, day_key, symbol, xp, opened_at) VALUES (?, ?, ?, ?, ?)`,
      userId, dayKey, symbol, xp, Date.now()
    );
    if (xp > 0) run("UPDATE users SET xp = xp + ? WHERE id = ?", xp, userId);
  });
  return { first: true, xp, ...researchStatus(userId, ts) };
}
