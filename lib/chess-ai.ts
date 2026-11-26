import { Chess, type Move, type PieceSymbol } from "chess.js";

export type SkillLevel = "beginner" | "easy" | "medium" | "hard" | "expert";

export interface SkillConfig {
  label: string;
  blurb: string;
  depth: number;
  /** How far (in centipawns) a move may be from the best move and still be picked. */
  randomness: number;
  /** Maximum thinking time in milliseconds. */
  timeMs: number;
}

export const SKILLS: Record<SkillLevel, SkillConfig> = {
  beginner: {
    label: "Beginner",
    blurb: "Relaxed and forgiving. Great for learning.",
    depth: 1,
    randomness: 350,
    timeMs: 250,
  },
  easy: {
    label: "Easy",
    blurb: "Plays sensible moves, misses some tactics.",
    depth: 2,
    randomness: 180,
    timeMs: 400,
  },
  medium: {
    label: "Medium",
    blurb: "A steady opponent that punishes blunders.",
    depth: 3,
    randomness: 70,
    timeMs: 900,
  },
  hard: {
    label: "Hard",
    blurb: "Looks ahead several moves. A real challenge.",
    depth: 4,
    randomness: 0,
    timeMs: 1800,
  },
  expert: {
    label: "Expert",
    blurb: "Deep search and sharp tactical play.",
    depth: 5,
    randomness: 0,
    timeMs: 3200,
  },
};

export interface EngineResult {
  move: Move | null;
  score: number;
  depth: number;
  elapsed: number;
}

const VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 950,
  k: 20000,
};

type Table = number[];

// Tables are written from rank 8 to rank 1 (the same order as chess.js board()).
const PAWN: Table = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 27, 27, 10, 5, 5,
  0, 0, 0, 22, 22, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT: Table = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP: Table = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK: Table = [
  0, 0, 0, 5, 5, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const QUEEN: Table = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MID: Table = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const KING_END: Table = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

const TABLES: Record<PieceSymbol, Table> = {
  p: PAWN,
  n: KNIGHT,
  b: BISHOP,
  r: ROOK,
  q: QUEEN,
  k: KING_MID,
};

const MATE = 100000;
const TIMEOUT = Symbol("search-timeout");

interface SearchContext {
  deadline: number;
  nodes: number;
}

function evaluate(game: Chess): number {
  const board = game.board();
  let nonPawnMaterial = 0;
  let score = 0;

  for (const row of board) {
    for (const piece of row) {
      if (piece && piece.type !== "p" && piece.type !== "k") {
        nonPawnMaterial += VALUES[piece.type];
      }
    }
  }
  const endgame = nonPawnMaterial < 1900;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;

      const isWhite = piece.color === "w";
      const table = piece.type === "k" && endgame ? KING_END : TABLES[piece.type];
      const index = isWhite ? r * 8 + c : (7 - r) * 8 + c;
      const value = VALUES[piece.type] + table[index];

      score += isWhite ? value : -value;
    }
  }

  return game.turn() === "w" ? score : -score;
}

function orderMoves(game: Chess, moves: Move[]): Move[] {
  const scored = moves.map((move) => {
    let s = 0;
    if (move.captured) s += 10000 + VALUES[move.captured] * 10 - VALUES[move.piece];
    if (move.promotion) s += 9000 + VALUES[move.promotion];
    if (move.san.includes("+")) s += 400;
    if (move.flags.includes("k") || move.flags.includes("q")) s += 200;
    return { move, s };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored.map((x) => x.move);
}

function checkTime(ctx: SearchContext): void {
  ctx.nodes++;
  if ((ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) {
    throw TIMEOUT;
  }
}

function quiescence(game: Chess, alpha: number, beta: number, ply: number, ctx: SearchContext): number {
  checkTime(ctx);

  const stand = evaluate(game);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (ply >= 12) return alpha;

  const captures = orderMoves(
    game,
    game.moves({ verbose: true }).filter((m) => Boolean(m.captured) || Boolean(m.promotion)),
  );

  for (const move of captures) {
    game.move(move);
    const score = -quiescence(game, -beta, -alpha, ply + 1, ctx);
    game.undo();

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

function negamax(game: Chess, depth: number, alpha: number, beta: number, ply: number, ctx: SearchContext): number {
  checkTime(ctx);

  if (game.isCheckmate()) return -MATE + ply;
  if (game.isStalemate() || game.isDraw() || game.isInsufficientMaterial() || game.isThreefoldRepetition()) return 0;
  if (depth <= 0) return quiescence(game, alpha, beta, ply, ctx);

  let best = -Infinity;
  const moves = orderMoves(game, game.moves({ verbose: true }));

  for (const move of moves) {
    game.move(move);
    const score = -negamax(game, depth - 1, -beta, -alpha, ply + 1, ctx);
    game.undo();

    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  return best;
}

/**
 * Finds a move for the side to move. Uses iterative deepening so a strong
 * engine still returns a good move when its time budget runs out.
 */
export function findBestMove(fen: string, level: SkillLevel): EngineResult {
  const start = Date.now();
  const game = new Chess(fen);
  const cfg = SKILLS[level] ?? SKILLS.medium;
  const legal = game.moves({ verbose: true });

  if (legal.length === 0) {
    return { move: null, score: 0, depth: 0, elapsed: 0 };
  }

  const deadline = start + cfg.timeMs;
  const ctx: SearchContext = { deadline, nodes: 0 };
  let ordered = orderMoves(game, legal);
  let bestMove: Move = ordered[0];
  let bestScore = 0;
  let completedDepth = 0;
  let scored: Array<{ move: Move; score: number }> = [{ move: bestMove, score: 0 }];

  for (let depth = 1; depth <= cfg.depth; depth++) {
    const roundResults: Array<{ move: Move; score: number }> = [];
    let roundBest = ordered[0];
    let roundBestScore = -Infinity;

    try {
      for (const move of ordered) {
        game.move(move);
        // Full window at the root keeps scores comparable for the randomness filter.
        const score = -negamax(game, depth - 1, -Infinity, Infinity, 1, ctx);
        game.undo();

        roundResults.push({ move, score });
        if (score > roundBestScore) {
          roundBestScore = score;
          roundBest = move;
        }
      }
    } catch (error) {
      if (error !== TIMEOUT) throw error;
      break;
    }

    bestMove = roundBest;
    bestScore = roundBestScore;
    completedDepth = depth;
    scored = roundResults;
    ordered = roundResults.slice().sort((a, b) => b.score - a.score).map((x) => x.move);

    if (Date.now() >= deadline) break;
  }

  let chosen = bestMove;
  if (cfg.randomness > 0 && scored.length > 0) {
    const candidates = scored.filter((x) => x.score >= bestScore - cfg.randomness);
    if (candidates.length > 0) {
      chosen = candidates[Math.floor(Math.random() * candidates.length)].move;
    }
  }

  return {
    move: chosen,
    score: bestScore,
    depth: completedDepth,
    elapsed: Date.now() - start,
  };
}
