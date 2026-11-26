/** Plain shared types for the simulated newsroom. Kept free of server imports so
 *  client components can import them without pulling in the database. */

export type RegimeTone = "bull" | "bear" | "rotation" | "shock" | "calm";

export type RegimeView = {
  key: string;
  label: string;
  tone: RegimeTone;
  summary: string;
  focusSectors: string[];
  sectorBias: Record<string, number>;
  dayKey: string;
  nextAt: number;
};

export type NewsScope = "briefing" | "sector" | "asset" | "alert";

export type NewsItem = {
  id: number;
  day_key: string;
  scope: NewsScope;
  symbol: string | null;
  sector: string | null;
  headline: string;
  body: string;
  sentiment: number;
  created_at: number;
};

export type NewsFeed = {
  dayKey: string;
  regime: RegimeView;
  briefing: NewsItem | null;
  items: NewsItem[];
};
