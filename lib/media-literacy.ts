/** Deterministic, client-safe media-literacy tagging for simulated magazine copy.
 *  It never claims to judge real-world news — only how this engine built a line. */

export type LiteracyKind = "data" | "interpretation" | "caution";

export type LiteracyLine = {
  text: string;
  kind: LiteracyKind;
};

const DATA_HINT =
  /(\d|%|\bESG\b|\bvolatility\b|\bsentiment\b|\bbias\b|per tick|\bscore\b|last printed|members:|simulated instruments|out of 100)/i;
const CAUTION_HINT =
  /(should|could|may|might|watch|before|use the|matters|never|not real|no real|advice|uncertain|alone|careful|slow|research|check|neither|instead)/i;

function splitSentences(body: string): string[] {
  const clean = body.trim();
  if (!clean) return [];
  const matches = clean.match(/[^.!?]+[.!?]+(?:\s|$)/g);
  const parts = (matches ?? [clean]).map((part) => part.trim()).filter(Boolean);
  return parts.length ? parts : [clean];
}

/** Split article copy into sentences and tag each one by what it actually is. */
export function annotateCopy(body: string): LiteracyLine[] {
  return splitSentences(body).map((text) => {
    if (DATA_HINT.test(text)) return { text, kind: "data" };
    if (CAUTION_HINT.test(text)) return { text, kind: "caution" };
    return { text, kind: "interpretation" };
  });
}

/** Pick one data-backed line and two non-data lines for the daily practice set. */
export function buildSignalSet(
  bodies: string[],
  round = 0
): { data: string; options: string[]; answerIndex: number } | null {
  const lines = bodies.flatMap(annotateCopy);
  const dataLines = lines.filter((line) => line.kind === "data");
  const otherLines = lines.filter((line) => line.kind !== "data");
  if (!dataLines.length || otherLines.length < 2) return null;

  const data = dataLines[round % dataLines.length];
  const offset = round % otherLines.length;
  const decoys = [
    otherLines[offset % otherLines.length],
    otherLines[(offset + 1) % otherLines.length],
  ];

  const options = [data, ...decoys].sort((a, b) => a.text.length - b.text.length);
  return {
    data: data.text,
    options: options.map((line) => line.text),
    answerIndex: options.findIndex((line) => line.kind === "data"),
  };
}
