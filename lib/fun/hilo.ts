/**
 * HiLo, the MockTrade Matrix mascot.
 *
 * HiLo is deliberately rule-based. Every line below is chosen from real
 * learner state passed in by the server: quests actually ready to claim,
 * modules actually finished, a real league rank, a real boss window. There
 * is no language model and no invented progress. Keeping the module pure
 * means the same function can render on the server or in a client card.
 *
 * Copy is returned as template keys plus parameters. The dictionary is keyed
 * by English source text, so the client card can translate live even after
 * the learner switches language without a reload.
 */
export type HiloMood = "happy" | "hyped" | "focused" | "proud" | "sleepy" | "concerned";

export type HiloInput = {
  name: string;
  hour: number;
  streak: number;
  freezeUnused: number;
  questsClaimable: number;
  questsDone: number;
  modulesDone: number;
  modulesTotal: number;
  nextModuleTitle: string | null;
  lightningBest: number;
  lightningRuns: number;
  hasTraded: boolean;
  certificateReady: boolean;
  certificates: number;
  premium: boolean;
  league: { tierLabel: string; rank: number | null; size: number; daysLeft: number } | null;
  boss: { name: string; daysLeft: number; passed: boolean; premium: boolean } | null;
};

export type HiloText = {
  key: string;
  params?: Record<string, string | number>;
};

export type HiloCard = {
  mood: HiloMood;
  headline: HiloText;
  message: HiloText[];
  tip: HiloText;
  cta: { label: string; href: string } | null;
  chips: HiloText[];
};

const TIPS = [
  "Position size is a risk decision, not an afterthought.",
  "A stop-loss is only useful if you place it before you need it.",
  "Diversification works because you cannot predict which holding wins.",
  "Fees are certain. Returns are not. Count the fees first.",
  "If you cannot explain a trade in one sentence, it is probably too complicated.",
  "Cash is a position. Holding it is a decision, not a failure.",
  "Read the balance sheet before the headline.",
  "The market can stay irrational longer than a leveraged account can stay solvent.",
  "Small losses are tuition. Large losses are eviction.",
  "Compounding rewards time in the market, not timing the market.",
];

function firstName(name: string) {
  const clean = name.trim().split(/\s+/)[0];
  return clean || "there";
}

function tipFor(dayKey: string) {
  let h = 2166136261;
  for (let i = 0; i < dayKey.length; i += 1) {
    h ^= dayKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return TIPS[(h >>> 0) % TIPS.length];
}

function text(key: string, params?: Record<string, string | number>): HiloText {
  return params ? { key, params } : { key };
}

export function hiloFor(input: HiloInput, dayKey: string): HiloCard {
  const name = firstName(input.name);
  const tip = text(tipFor(dayKey));
  const chips: HiloText[] = [];
  if (input.streak > 0) chips.push(text("{count}-day streak", { count: input.streak }));
  if (input.freezeUnused > 0) {
    chips.push(
      input.freezeUnused === 1
        ? text("{count} freeze held", { count: input.freezeUnused })
        : text("{count} freezes held", { count: input.freezeUnused })
    );
  }
  if (input.league?.rank && input.league.size > 1) {
    chips.push(text("{tier} #{rank}", { tier: input.league.tierLabel, rank: input.league.rank }));
  }

  if (input.questsClaimable > 0) {
    return {
      mood: "hyped",
      headline: text("{name}, your quests are ready.", { name }),
      message: [
        input.questsClaimable === 1
          ? text("One daily quest is finished and its reward is sitting unclaimed.")
          : text("{count} daily quests are finished and their rewards are unclaimed.", {
              count: input.questsClaimable,
            }),
      ],
      tip,
      cta: { label: "Claim rewards", href: "/quests" },
      chips,
    };
  }

  if (input.certificateReady) {
    return {
      mood: "proud",
      headline: text("The final gate is open."),
      message: [
        text("Every module is complete. The final assessment is the last step before your certificate."),
      ],
      tip: text("The paper is 50 questions with a 90-minute limit. Read each prompt twice."),
      cta: { label: "Open final assessment", href: "/exam" },
      chips,
    };
  }

  if (input.certificates > 0) {
    return {
      mood: "proud",
      headline: text("Certified and still sharp."),
      message: [
        text("You already hold the Completion Merit Certificate. Keep the streak alive and defend your league spot."),
      ],
      tip,
      cta: { label: "View certificate", href: "/certificate" },
      chips,
    };
  }

  if (input.boss && input.boss.premium && !input.boss.passed && input.boss.daysLeft <= 3) {
    return {
      mood: "focused",
      headline: text("{boss} closes soon.", { boss: input.boss.name }),
      message: [
        input.boss.daysLeft === 0
          ? text("The window closes today.")
          : input.boss.daysLeft === 1
            ? text("{count} day left.", { count: input.boss.daysLeft })
            : text("{count} days left.", { count: input.boss.daysLeft }),
        input.boss.name.includes("Rate")
          ? text("Hard questions, fast moves.")
          : text("Hard questions, no warm-up."),
      ],
      tip: text("A boss rewards calm reading more than speed. You have eight minutes."),
      cta: { label: "Face the boss", href: "/bosses" },
      chips,
    };
  }

  if (input.modulesDone === 0) {
    return {
      mood: "happy",
      headline: text("First lesson first."),
      message: [
        text("Pick the foundation module, finish the video, then pass the quiz. That is the whole loop."),
      ],
      tip,
      cta: { label: "Start learning", href: "/learn" },
      chips,
    };
  }

  if (input.modulesDone >= input.modulesTotal && input.modulesTotal > 0 && !input.certificateReady) {
    return {
      mood: "proud",
      headline: text("Curriculum cleared."),
      message: [
        text("All eight modules are complete. The certificate is issued through the final assessment."),
      ],
      tip,
      cta: { label: "Check eligibility", href: "/certificate" },
      chips,
    };
  }

  if (input.streak >= 7) {
    return {
      mood: "proud",
      headline: text("{count} days. No gaps.", { count: input.streak }),
      message: [
        text("Your streak is doing the hard part for you — showing up."),
        input.nextModuleTitle
          ? text("Next up: {title}.", { title: input.nextModuleTitle })
          : text("Keep the habit moving."),
      ],
      tip,
      cta: { label: "Continue learning", href: "/learn" },
      chips,
    };
  }

  if (input.league?.rank && input.league.size >= 5 && input.league.rank <= 5) {
    return {
      mood: "hyped",
      headline: text("Top five in {tier}.", { tier: input.league.tierLabel }),
      message: [
        text("You are #{rank} of {size} this week. Promotion is within reach.", {
          rank: input.league.rank,
          size: input.league.size,
        }),
      ],
      tip,
      cta: { label: "See your league", href: "/leagues" },
      chips,
    };
  }

  if (input.lightningRuns > 0) {
    return {
      mood: "focused",
      headline:
        input.lightningBest > 0
          ? text("Personal best: {best}/12.", { best: input.lightningBest })
          : text("Beat your first round."),
      message: [
        text("Sixty seconds, twelve questions. It is the fastest way to find the gaps you did not know you had."),
      ],
      tip,
      cta: { label: "Run a Lightning Round", href: "/lightning" },
      chips,
    };
  }

  if (!input.hasTraded) {
    return {
      mood: "concerned",
      headline: text("The simulator is still untouched."),
      message: [
        text("Learning sticks when you use it. Place one small sandbox trade and watch the position update."),
      ],
      tip,
      cta: { label: "Open the terminal", href: "/trade" },
      chips,
    };
  }

  if (input.hour < 6) {
    return {
      mood: "sleepy",
      headline: text("Late session, {name}?", { name }),
      message: [text("The market will still be here after sleep. Rest is part of a durable process.")],
      tip,
      cta: { label: "Review your portfolio", href: "/portfolio" },
      chips,
    };
  }

  const tail: HiloText[] = [];
  if (input.nextModuleTitle) tail.push(text("Next lesson: {title}.", { title: input.nextModuleTitle }));
  if (input.questsDone > 0) {
    tail.push(
      input.questsDone === 1
        ? text("{count} quest claimed today.", { count: input.questsDone })
        : text("{count} quests claimed today.", { count: input.questsDone })
    );
  }
  tail.push(text("One lesson, one quiz, one small trade — that is enough."));

  return {
    mood: "happy",
    headline: text("{name}, keep the loop tight.", { name }),
    message: tail,
    tip,
    cta: { label: "Continue learning", href: "/learn" },
    chips,
  };
}
