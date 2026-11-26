"use client";

import { useCallback, useEffect, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Chess, type Color, type Move, type Piece, type PieceSymbol, type Square } from "chess.js";
import { SKILLS, type SkillLevel } from "../lib/chess-ai";
import type { WorkerResponse } from "../workers/chess.worker";

type Result = { kind: "win" | "loss" | "draw"; reason: string };

type Promotion = { from: string; to: string; color: Color };
type Premove = { from: string; to: string; promotion?: PieceSymbol };
type Arrow = { from: string; to: string; color: string };

const ARROW_COLORS = [
  { name: "Yellow", value: "#ffd400" },
  { name: "Green", value: "#4ade80" },
  { name: "Blue", value: "#60a5fa" },
  { name: "Red", value: "#fb7185" },
];

const GLYPH: Record<PieceSymbol, string> = {
  k: "♚",
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
  p: "♟",
};

const PROMOTION_PIECES: Array<{ type: PieceSymbol; name: string }> = [
  { type: "q", name: "Queen" },
  { type: "r", name: "Rook" },
  { type: "b", name: "Bishop" },
  { type: "n", name: "Knight" },
];

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

function otherColor(color: Color): Color {
  return color === "w" ? "b" : "w";
}

function squareCenter(square: string, boardSize: number, flipped: boolean, cell: number) {
  const fileIndex = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  const col = flipped ? 7 - fileIndex : fileIndex;
  const row = flipped ? rank - 1 : 8 - rank;
  return { x: (col + 0.5) * cell, y: (row + 0.5) * cell };
}

function getResult(game: Chess, playerColor: Color): Result | null {
  if (!game.isGameOver()) return null;

  if (game.isCheckmate()) {
    return game.turn() === playerColor
      ? { kind: "loss", reason: "Checkmate. The bot cornered your king." }
      : { kind: "win", reason: "Checkmate. You cornered the bot's king." };
  }
  if (game.isStalemate()) {
    return { kind: "draw", reason: "Stalemate. The side to move has no legal moves and is not in check." };
  }
  if (game.isInsufficientMaterial()) {
    return { kind: "draw", reason: "Draw by insufficient material. Neither side can checkmate." };
  }
  if (game.isThreefoldRepetition()) {
    return { kind: "draw", reason: "Draw by threefold repetition." };
  }
  if (game.isDrawByFiftyMoves()) {
    return { kind: "draw", reason: "Draw by the fifty-move rule." };
  }
  return { kind: "draw", reason: "The game ended in a draw." };
}

function setupWorker(
  onMessage: (event: MessageEvent<WorkerResponse>) => void,
  onError: () => void,
): Worker | null {
  try {
    const worker = new Worker(new URL("../workers/chess.worker.ts", import.meta.url));
    worker.onmessage = onMessage;
    worker.onerror = (event) => {
      event.preventDefault();
      onError();
    };
    return worker;
  } catch {
    return null;
  }
}

export default function ChessGame() {
  // The authoritative game object lives in a ref so history/repetition data survives renders.
  const gameRef = useRef<Chess>(new Chess());
  const [, render] = useReducer((n: number) => n + 1, 0);

  const [selectedColor, setSelectedColor] = useState<Color>("w");
  const [selectedLevel, setSelectedLevel] = useState<SkillLevel>("medium");
  const [started, setStarted] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [thinking, setThinking] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [promotion, setPromotion] = useState<Promotion | null>(null);
  const [premove, setPremove] = useState<Premove | null>(null);
  const [dragging, setDragging] = useState<{ from: string; type: PieceSymbol; color: Color } | null>(null);
  const [boardSize, setBoardSize] = useState(0);
  const [arrowMode, setArrowMode] = useState(false);
  const [arrowColorIndex, setArrowColorIndex] = useState(0);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [squareHighlights, setSquareHighlights] = useState<Record<string, string>>({});
  const [arrowPreview, setArrowPreview] = useState<Arrow | null>(null);

  const playerColorRef = useRef<Color>("w");
  const levelRef = useRef<SkillLevel>("medium");
  const startedRef = useRef(false);
  const resultRef = useRef<Result | null>(null);
  const soundRef = useRef(true);
  const requestRef = useRef(0);
  const workerRef = useRef<Worker | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const moveListRef = useRef<HTMLDivElement | null>(null);
  const boardElRef = useRef<HTMLDivElement | null>(null);
  const floatingRef = useRef<HTMLSpanElement | null>(null);
  const didDragRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef<{
    from: string;
    type: PieceSymbol;
    color: Color;
    startX: number;
    startY: number;
    active: boolean;
    pointerId: number;
  } | null>(null);
  const arrowDragRef = useRef<{ from: string; pointerId: number; moved: boolean } | null>(null);
  const premoveRef = useRef<Premove | null>(null);
  const askBotRef = useRef<(fen: string, level: SkillLevel) => void>(() => {});

  const playSound = useCallback((kind: "move" | "capture" | "check" | "end") => {
    if (!soundRef.current || typeof window === "undefined") return;
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = audioRef.current ?? new Ctx();
      audioRef.current = ctx;
      if (ctx.state === "suspended") void ctx.resume();

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "capture" || kind === "end" ? "triangle" : "sine";
      const base = kind === "capture" ? 190 : kind === "check" ? 660 : kind === "end" ? 520 : 360;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.09);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    } catch {
      // Sound is a nice-to-have; never let it break gameplay.
    }
  }, []);

  const handleEngineResult = useCallback(
    (res: WorkerResponse) => {
      if (res.id !== requestRef.current) return;

      setThinking(false);
      const game = gameRef.current;
      if (!startedRef.current || resultRef.current || game.isGameOver()) return;

      let move: Move | null = null;
      if (res.uci) {
        move =
          game
            .moves({ verbose: true })
            .find((m) => `${m.from}${m.to}${m.promotion ?? ""}` === res.uci) ?? null;
      }
      if (!move) {
        const legal = game.moves({ verbose: true });
        move = legal.length ? legal[Math.floor(Math.random() * legal.length)] : null;
      }
      if (!move) return;

      const wasCapture = Boolean(move.captured);
      game.move(move);
      const end = getResult(game, playerColorRef.current);
      playSound(end ? "end" : game.isCheck() ? "check" : wasCapture ? "capture" : "move");

      if (end) {
        resultRef.current = end;
        setResult(end);
        render();
        return;
      }

      // If the player queued a premove, play it as soon as it becomes legal.
      const queued = premoveRef.current;
      if (queued) {
        premoveRef.current = null;
        setPremove(null);
        const premoveMove = game
          .moves({ verbose: true })
          .find(
            (m) =>
              m.from === queued.from &&
              m.to === queued.to &&
              (m.promotion ?? undefined) === queued.promotion,
          );
        if (premoveMove) {
          const wasPremoveCapture = Boolean(premoveMove.captured);
          game.move(premoveMove);
          const afterPremove = getResult(game, playerColorRef.current);
          playSound(
            afterPremove
              ? "end"
              : game.isCheck()
                ? "check"
                : wasPremoveCapture
                  ? "capture"
                  : "move",
          );
          if (afterPremove) {
            resultRef.current = afterPremove;
            setResult(afterPremove);
            render();
            return;
          }
          render();
          askBotRef.current(game.fen(), levelRef.current);
          return;
        }
      }

      render();
    },
    [playSound],
  );

  const askBot = useCallback(
    (fen: string, level: SkillLevel) => {
      const id = ++requestRef.current;
      setThinking(true);

      const payload = { type: "move" as const, id, fen, level };
      if (workerRef.current) {
        workerRef.current.postMessage(payload);
        return;
      }

      // Fallback for browsers/environments where workers are unavailable.
      window.setTimeout(async () => {
        try {
          const { findBestMove } = await import("../lib/chess-ai");
          const found = findBestMove(fen, level);
          handleEngineResult({
            type: "result",
            id,
            uci: found.move ? `${found.move.from}${found.move.to}${found.move.promotion ?? ""}` : null,
            score: found.score,
            depth: found.depth,
            elapsed: found.elapsed,
          });
        } catch {
          handleEngineResult({ type: "result", id, uci: null, score: 0, depth: 0, elapsed: 0 });
        }
      }, 80);
    },
    [handleEngineResult],
  );
  askBotRef.current = askBot;

  useEffect(() => {
    const worker = setupWorker(
      (event) => handleEngineResult(event.data),
      () => {
        workerRef.current = null;
        const game = gameRef.current;
        if (startedRef.current && !resultRef.current && game.turn() !== playerColorRef.current) {
          askBot(game.fen(), levelRef.current);
        }
      },
    );
    workerRef.current = worker;

    return () => {
      worker?.terminate();
      if (workerRef.current === worker) workerRef.current = null;
    };
  }, [handleEngineResult, askBot]);

  useEffect(() => {
    if (moveListRef.current) {
      moveListRef.current.scrollTop = moveListRef.current.scrollHeight;
    }
  });

  useEffect(() => {
    const element = boardElRef.current;
    if (!element) return;
    const update = () => setBoardSize(element.getBoundingClientRect().width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [started]);

  useEffect(() => {
    if (dragging && floatingRef.current) {
      floatingRef.current.style.left = `${lastPointerRef.current.x}px`;
      floatingRef.current.style.top = `${lastPointerRef.current.y}px`;
    }
  }, [dragging]);

  useEffect(() => {
    return () => {
      try {
        void audioRef.current?.close();
      } catch {
        // ignore
      }
    };
  }, []);

  const game = gameRef.current;
  const board = game.board();
  const history = game.history({ verbose: true });
  const turn = game.turn();
  const lastMove = history.length ? history[history.length - 1] : null;
  const inCheck = game.isCheck();
  const isYourTurn = turn === playerColorRef.current;
  const legalMap = new Map<string, string[]>();
  if (started && !result && !thinking && isYourTurn) {
    for (const move of game.moves({ verbose: true })) {
      const targets = legalMap.get(move.from) ?? [];
      targets.push(move.to);
      legalMap.set(move.from, targets);
    }
  }

  // Preview where the player's pieces could go after the bot's reply.
  const premoveMap = new Map<string, string[]>();
  if (started && !result && !isYourTurn) {
    try {
      const parts = game.fen().split(" ");
      parts[1] = playerColorRef.current;
      const preview = new Chess(parts.join(" "));
      for (const move of preview.moves({ verbose: true })) {
        const targets = premoveMap.get(move.from) ?? [];
        targets.push(move.to);
        premoveMap.set(move.from, targets);
      }
    } catch {
      // Ignore malformed preview positions.
    }
  }

  let checkSquare: string | null = null;
  if (inCheck) {
    for (const row of board) {
      for (const piece of row) {
        if (piece?.type === "k" && piece.color === turn) {
          const r = board.indexOf(row);
          checkSquare = `${FILES[row.indexOf(piece)]}${8 - r}`;
        }
      }
    }
  }

  const capturedByPlayer = history
    .filter((m) => m.color === playerColorRef.current && m.captured)
    .map((m) => ({ type: m.captured as PieceSymbol, color: otherColor(playerColorRef.current) }));
  const capturedByBot = history
    .filter((m) => m.color !== playerColorRef.current && m.captured)
    .map((m) => ({ type: m.captured as PieceSymbol, color: playerColorRef.current }));

  function resetGame(color: Color, level: SkillLevel, play: boolean) {
    requestRef.current += 1;
    setThinking(false);
    setSelected(null);
    setPromotion(null);
    setResult(null);
    setDragging(null);
    premoveRef.current = null;
    setPremove(null);
    setArrows([]);
    setSquareHighlights({});
    setArrowPreview(null);
    setArrowMode(false);
    dragRef.current = null;
    arrowDragRef.current = null;

    const fresh = new Chess();
    gameRef.current = fresh;
    playerColorRef.current = color;
    levelRef.current = level;
    resultRef.current = null;
    startedRef.current = play;

    setFlipped(color === "b");
    setStarted(play);
    render();

    if (play && color === "b") askBot(fresh.fen(), level);
  }

  function startGame() {
    resetGame(selectedColor, selectedLevel, true);
    playSound("move");
  }

  function beginPieceDrag(event: ReactPointerEvent<HTMLSpanElement>, sq: string, piece: Piece) {
    if (event.button !== 0 || arrowMode) return;
    if (!started || result || piece.color !== playerColorRef.current) {
      return;
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or unsupported pointers still work through elementFromPoint.
    }
    lastPointerRef.current = { x: event.clientX, y: event.clientY };
    dragRef.current = {
      from: sq,
      type: piece.type,
      color: piece.color,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      pointerId: event.pointerId,
    };
  }

  function movePieceDrag(event: ReactPointerEvent<HTMLSpanElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    lastPointerRef.current = { x: event.clientX, y: event.clientY };
    if (!drag.active && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6) {
      drag.active = true;
      setDragging({ from: drag.from, type: drag.type, color: drag.color });
      setSelected(drag.from);
    }
    if (drag.active && floatingRef.current) {
      floatingRef.current.style.left = `${event.clientX}px`;
      floatingRef.current.style.top = `${event.clientY}px`;
    }
  }

  function endPieceDrag(event: ReactPointerEvent<HTMLSpanElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.active) return;

    // Suppress the click that follows a drag, then allow clicks again next tick.
    didDragRef.current = true;
    window.setTimeout(() => {
      didDragRef.current = false;
    }, 0);

    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-square]");
    const to = target?.dataset.square;
    setDragging(null);
    if (to && to !== drag.from) attemptMove(drag.from, to);
    else setSelected(null);
  }

  function squareUnderPointer(event: ReactPointerEvent<HTMLElement>): string | null {
    return (
      document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-square]")?.dataset.square ?? null
    );
  }

  function beginArrow(event: ReactPointerEvent<HTMLDivElement>, sq: string) {
    const wantsArrow = arrowMode || event.button === 2;
    if (!wantsArrow) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    arrowDragRef.current = { from: sq, pointerId: event.pointerId, moved: false };
    setArrowPreview({ from: sq, to: sq, color: ARROW_COLORS[arrowColorIndex].value });
  }

  function moveArrow(event: ReactPointerEvent<HTMLDivElement>) {
    const active = arrowDragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const to = squareUnderPointer(event) ?? active.from;
    if (to !== active.from) active.moved = true;
    setArrowPreview({ from: active.from, to, color: ARROW_COLORS[arrowColorIndex].value });
  }

  function endArrow(event: ReactPointerEvent<HTMLDivElement>) {
    const active = arrowDragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    arrowDragRef.current = null;

    const to = squareUnderPointer(event) ?? active.from;
    const color = ARROW_COLORS[arrowColorIndex].value;
    setArrowPreview(null);

    if (active.moved && to !== active.from) {
      setArrows((current) => [
        ...current.filter((arrow) => !(arrow.from === active.from && arrow.to === to)),
        { from: active.from, to, color },
      ]);
      return;
    }

    setSquareHighlights((current) => {
      const next = { ...current };
      if (next[active.from] === color) delete next[active.from];
      else next[active.from] = color;
      return next;
    });
  }

  function handleSquareClick(sq: string) {
    if (didDragRef.current || arrowMode) return;
    if (!started || result || game.isGameOver()) return;

    if (selected && legalMap.get(selected)?.includes(sq)) {
      attemptMove(selected, sq);
      return;
    }

    const piece = game.get(sq as Square);
    if (piece && piece.color === playerColorRef.current) {
      setSelected(sq);
    } else if (selected && isYourTurn) {
      setSelected(null);
    } else if (selected && premoveMap.get(selected)?.includes(sq)) {
      commitMove(selected, sq);
    } else {
      setSelected(null);
    }
  }

  function attemptMove(from: string, to: string) {
    const current = gameRef.current;
    const moving = current.get(from as Square);
    setSelected(null);

    if (moving?.type === "p" && (to.endsWith("8") || to.endsWith("1"))) {
      setPromotion({ from, to, color: moving.color });
      return;
    }
    commitMove(from, to);
  }

  function commitMove(from: string, to: string, promo?: PieceSymbol) {
    const current = gameRef.current;
    const move = current
      .moves({ verbose: true })
      .find((m) => m.from === from && m.to === to && (m.promotion ?? undefined) === promo);

    if (!move) {
      // Not the player's turn yet: remember the move and play it after the bot replies.
      if (started && !result && current.turn() !== playerColorRef.current) {
        const queued: Premove = { from, to };
        if (promo) queued.promotion = promo;
        premoveRef.current = queued;
        setPremove(queued);
      }
      setPromotion(null);
      setSelected(null);
      return;
    }

    current.move(move);
    const end = getResult(current, playerColorRef.current);
    playSound(end ? "end" : current.isCheck() ? "check" : move.captured ? "capture" : "move");

    setPromotion(null);
    render();

    if (end) {
      resultRef.current = end;
      setResult(end);
      return;
    }
    askBot(current.fen(), levelRef.current);
  }

  function resign() {
    const end: Result = { kind: "loss", reason: "You resigned the game." };
    resultRef.current = end;
    setResult(end);
    setSelected(null);
    setPromotion(null);
  }

  function toggleSound() {
    soundRef.current = !soundRef.current;
    setSoundOn(soundRef.current);
  }

  const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const displayFiles = flipped ? [...FILES].reverse() : FILES;
  const bottomRank = ranks[ranks.length - 1];

  const config = SKILLS[levelRef.current] ?? SKILLS.medium;
  const botColor = otherColor(playerColorRef.current);
  const botName = `Bot · ${config.label}`;
  const playerName = `You · ${playerColorRef.current === "w" ? "White" : "Black"}`;

  let statusTitle = "Your move";
  let statusSub = "Click a piece, then a highlighted square.";
  let statusClass = "ch-status";
  if (result) {
    statusTitle = result.kind === "win" ? "You won" : result.kind === "loss" ? "You lost" : "Draw";
    statusSub = result.reason;
    statusClass += result.kind === "loss" ? " danger" : "";
  } else if (premove) {
    statusTitle = "Premove queued";
    statusSub = `${premove.from} → ${premove.to} will play after the bot's reply.`;
    statusClass += " premove-status";
  } else if (thinking) {
    statusTitle = "Bot's move";
    statusSub = "Drag or click now to queue a premove.";
  } else if (inCheck) {
    statusTitle = "Check!";
    statusSub = "Your king is under attack.";
    statusClass += " danger";
  } else if (!isYourTurn) {
    statusTitle = "Bot's move";
    statusSub = "Waiting for the bot to reply.";
  }

  if (!started) {
    return (
      <main className="chess-app">
        <div className="chess-shell">
          <header className="ch-topbar">
            <div className="ch-brand">
              <div className="ch-brand-mark" aria-hidden>♞</div>
              <div>
                <h1 className="ch-brand-title">Chess</h1>
                <p className="ch-brand-sub">Play a smart, responsive game against the bot</p>
              </div>
            </div>
          </header>

          <section className="ch-setup">
            <div className="ch-setup-icon" aria-hidden>♟</div>
            <h2>Set up your game</h2>
            <p className="ch-setup-lead">
              Pick your side and how strong you want the bot to be. You can change everything later.
            </p>

            <div className="ch-section">
              <h3 className="ch-section-label"><span>1</span> Play as</h3>
              <div className="ch-colors">
                {(["w", "b"] as Color[]).map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`ch-color${selectedColor === color ? " active" : ""}`}
                    onClick={() => setSelectedColor(color)}
                    aria-pressed={selectedColor === color}
                  >
                    <span className={`ch-color-icon ${color === "w" ? "white" : "black"}`} aria-hidden>
                      {GLYPH.k}
                    </span>
                    <span>
                      <span className="ch-color-title">{color === "w" ? "White" : "Black"}</span>
                      <span className="ch-color-blurb">
                        {color === "w" ? "Move first" : "Bot moves first"}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="ch-section">
              <h3 className="ch-section-label"><span>2</span> Bot strength</h3>
              <div className="ch-levels">
                {(Object.keys(SKILLS) as SkillLevel[]).map((level, index) => {
                  const skill = SKILLS[level];
                  return (
                    <button
                      key={level}
                      type="button"
                      className={`ch-level${selectedLevel === level ? " active" : ""}`}
                      onClick={() => setSelectedLevel(level)}
                      aria-pressed={selectedLevel === level}
                    >
                      <span className="ch-level-top">
                        <span className="ch-level-title">{skill.label}</span>
                        <span className="ch-level-dots" aria-hidden>
                          {Array.from({ length: 5 }, (_, i) => (
                            <span key={i} className={`ch-level-dot${i <= index ? " on" : ""}`} />
                          ))}
                        </span>
                      </span>
                      <span className="ch-level-blurb" style={{ display: "block" }}>{skill.blurb}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button type="button" className="ch-btn primary ch-start" onClick={startGame}>
              Start game <span aria-hidden>→</span>
            </button>
            <p className="ch-hint">Tip: drag pieces to move, right-drag draws arrows, and you can premove while the bot plays.</p>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="chess-app">
      <div className="chess-shell">
        <header className="ch-topbar">
          <div className="ch-brand">
            <div className="ch-brand-mark" aria-hidden>♞</div>
            <div>
              <h1 className="ch-brand-title">Chess</h1>
              <p className="ch-brand-sub">You vs {botName}</p>
            </div>
          </div>
          <div className="ch-top-actions">
            <span className="ch-badge"><span className="ch-badge-dot" /> {config.label} bot</span>
            <button
              type="button"
              className="ch-btn"
              onClick={() => resetGame(selectedColor, selectedLevel, false)}
            >
              New game
            </button>
          </div>
        </header>

        <div className="ch-layout">
          <div className="ch-board-wrap">
            <div
              ref={boardElRef}
              className="ch-board"
              role="grid"
              aria-label="Chess board"
              style={{ touchAction: arrowMode ? "none" : undefined }}
              onContextMenu={(event) => event.preventDefault()}
              onPointerMove={moveArrow}
              onPointerUp={endArrow}
              onPointerCancel={endArrow}
            >
              {ranks.map((rank) =>
                displayFiles.map((file, fileIndex) => {
                  const sq = `${file}${rank}`;
                  const piece = game.get(sq as Square);
                  const isLight = (FILES.indexOf(file) + rank) % 2 === 0;
                  const targets = selected
                    ? legalMap.get(selected) ?? premoveMap.get(selected) ?? []
                    : [];
                  const isTarget = targets.includes(sq);
                  const isPremoveTarget = !isYourTurn && targets.includes(sq);
                  const classes = [
                    "ch-square",
                    isLight ? "light" : "dark",
                    lastMove && (lastMove.from === sq || lastMove.to === sq) ? "last" : "",
                    selected === sq ? "selected" : "",
                    checkSquare === sq ? "check" : "",
                    premove && (premove.from === sq || premove.to === sq) ? "premove" : "",
                  ]
                    .filter(Boolean)
                    .join(" ");

                  return (
                    <div
                      key={sq}
                      className={classes}
                      role="gridcell"
                      data-square={sq}
                      aria-label={`${file}${rank}${piece ? ` ${piece.color === "w" ? "white" : "black"} ${piece.type}` : ""}`}
                      onClick={() => handleSquareClick(sq)}
                      onPointerDown={(event) => beginArrow(event, sq)}
                    >
                      {isTarget && !piece && <span className={`ch-dot${isPremoveTarget ? " premove-dot" : ""}`} aria-hidden />}
                      {isTarget && piece && <span className={`ch-capture-ring${isPremoveTarget ? " premove-ring" : ""}`} aria-hidden />}
                      {piece && (
                        <span
                          className={`ch-piece ${piece.color === "w" ? "white" : "black"}${dragging?.from === sq ? " dragging-from" : ""}`}
                          onPointerDown={(event) => beginPieceDrag(event, sq, piece)}
                          onPointerMove={movePieceDrag}
                          onPointerUp={endPieceDrag}
                          onPointerCancel={endPieceDrag}
                          aria-hidden
                        >
                          {GLYPH[piece.type]}
                        </span>
                      )}
                      {rank === bottomRank && <span className="ch-coord file" aria-hidden>{file}</span>}
                      {fileIndex === 0 && <span className="ch-coord rank" aria-hidden>{rank}</span>}
                    </div>
                  );
                }),
              )}
            </div>

            {boardSize > 0 && (
              <svg className="ch-arrows" viewBox={`0 0 ${boardSize} ${boardSize}`} aria-hidden>
                <defs>
                  {ARROW_COLORS.map((color) => (
                    <marker
                      key={color.value}
                      id={`ch-head-${color.value.slice(1)}`}
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="4.5"
                      markerHeight="4.5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 0 L 10 5 L 0 10 z" fill={color.value} />
                    </marker>
                  ))}
                </defs>
                {Object.entries(squareHighlights).map(([sq, color]) => {
                  const cell = boardSize / 8;
                  const center = squareCenter(sq, boardSize, flipped, cell);
                  return (
                    <rect
                      key={sq}
                      x={center.x - cell / 2}
                      y={center.y - cell / 2}
                      width={cell}
                      height={cell}
                      fill={color}
                      opacity="0.45"
                    />
                  );
                })}
                {[...arrows, ...(arrowPreview && arrowPreview.to !== arrowPreview.from ? [arrowPreview] : [])].map(
                  (arrow, index) => {
                    const cell = boardSize / 8;
                    const start = squareCenter(arrow.from, boardSize, flipped, cell);
                    const end = squareCenter(arrow.to, boardSize, flipped, cell);
                    const dx = end.x - start.x;
                    const dy = end.y - start.y;
                    const length = Math.hypot(dx, dy) || 1;
                    const ux = dx / length;
                    const uy = dy / length;
                    return (
                      <line
                        key={`${arrow.from}-${arrow.to}-${index}`}
                        x1={start.x + ux * cell * 0.3}
                        y1={start.y + uy * cell * 0.3}
                        x2={end.x - ux * cell * 0.22}
                        y2={end.y - uy * cell * 0.22}
                        stroke={arrow.color}
                        strokeWidth={cell * 0.17}
                        strokeLinecap="round"
                        opacity={arrowPreview === arrow ? 0.75 : 0.85}
                        markerEnd={`url(#ch-head-${arrow.color.slice(1)})`}
                      />
                    );
                  },
                )}
              </svg>
            )}

            {dragging && (
              <span
                ref={floatingRef}
                className={`ch-piece floating ${dragging.color === "w" ? "white" : "black"}`}
                style={{ fontSize: `${(boardSize / 8) * 0.92}px` }}
                aria-hidden
              >
                {GLYPH[dragging.type]}
              </span>
            )}

            {promotion && (
              <div className="ch-overlay">
                <div className="ch-modal" style={{ width: "min(100%, 320px)" }}>
                  <h3 className="ch-promotion-title">Choose your promotion</h3>
                  <div className="ch-promotion-options">
                    {PROMOTION_PIECES.map((option) => (
                      <button
                        key={option.type}
                        type="button"
                        className="ch-promotion-option"
                        title={option.name}
                        aria-label={`Promote to ${option.name}`}
                        onClick={() => commitMove(promotion.from, promotion.to, option.type)}
                      >
                        {GLYPH[option.type]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {result && (
              <div className="ch-overlay">
                <div className="ch-modal" role="dialog" aria-modal="true" aria-label="Game result">
                  <div className={`ch-result-icon ${result.kind}`} aria-hidden>
                    {result.kind === "win" ? "🏆" : result.kind === "loss" ? "♚" : "½"}
                  </div>
                  <h2 className={`ch-result-title ${result.kind}`}>
                    {result.kind === "win" ? "You Win!" : result.kind === "loss" ? "You Lose" : "Draw"}
                  </h2>
                  <p className="ch-result-reason">{result.reason}</p>
                  <div className="ch-result-actions">
                    <button
                      type="button"
                      className="ch-btn primary"
                      onClick={() => resetGame(selectedColor, selectedLevel, true)}
                    >
                      Play again
                    </button>
                    <button
                      type="button"
                      className="ch-btn"
                      onClick={() => resetGame(selectedColor, selectedLevel, false)}
                    >
                      Change settings
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <aside className="ch-panel">
            <div className="ch-card">
              <div className="ch-player">
                <div className={`ch-avatar ${botColor === "w" ? "white" : "black"}${!isYourTurn && !result ? " active" : ""}`} aria-hidden>
                  {GLYPH.k}
                </div>
                <div>
                  <div className="ch-player-name">{botName}</div>
                  <div className="ch-player-meta">Opponent · {botColor === "w" ? "White" : "Black"}</div>
                </div>
              </div>
              <div className="ch-captures" aria-label="Pieces captured by the bot">
                {capturedByBot.length === 0 ? (
                  <span className="ch-capture-none">No captures yet</span>
                ) : (
                  capturedByBot.map((c, i) => (
                    <span key={`${c.type}-${i}`} className={`ch-capture ${c.color}`} title={`${c.color === "w" ? "White" : "Black"} ${c.type}`}>
                      {GLYPH[c.type]}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className={`${statusClass} status-card`} style={{ padding: 0 }}>
              <div style={{ padding: "12px 14px", display: "flex", alignItems: "center", gap: 10 }}>
                <span className="ch-status-dot" />
                <div>
                  <div className="ch-status-text">{statusTitle}</div>
                  <div className="ch-status-sub">{statusSub}</div>
                </div>
              </div>
              {premove && !result && (
                <div className="ch-premove-row">
                  <span>{premove.from} → {premove.to}{premove.promotion ? ` =${premove.promotion.toUpperCase()}` : ""}</span>
                  <button
                    type="button"
                    onClick={() => {
                      premoveRef.current = null;
                      setPremove(null);
                      setSelected(null);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <div className="ch-card">
              <div className="ch-card-head">
                <span className="ch-card-title">Moves</span>
                <span className="ch-move-count">{Math.ceil(history.length / 2)} moves</span>
              </div>
              <div className="ch-moves" ref={moveListRef}>
                {history.length === 0 ? (
                  <div className="ch-empty">Your moves will appear here</div>
                ) : (
                  Array.from({ length: Math.ceil(history.length / 2) }, (_, i) => (
                    <div className="ch-move-row" key={i}>
                      <span className="ch-move-no">{i + 1}.</span>
                      <span className={`ch-san${history[i * 2] && i * 2 === history.length - 1 ? " last" : ""}`}>
                        {history[i * 2]?.san ?? ""}
                      </span>
                      <span className={`ch-san${history[i * 2 + 1] && i * 2 + 1 === history.length - 1 ? " last" : ""}`}>
                        {history[i * 2 + 1]?.san ?? ""}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="ch-card">
              <div className="ch-player">
                <div className={`ch-avatar ${playerColorRef.current === "w" ? "white" : "black"}${isYourTurn && !result ? " active" : ""}`} aria-hidden>
                  {GLYPH.k}
                </div>
                <div>
                  <div className="ch-player-name">{playerName}</div>
                  <div className="ch-player-meta">You · {playerColorRef.current === "w" ? "White" : "Black"}</div>
                </div>
              </div>
              <div className="ch-captures" aria-label="Pieces you captured">
                {capturedByPlayer.length === 0 ? (
                  <span className="ch-capture-none">No captures yet</span>
                ) : (
                  capturedByPlayer.map((c, i) => (
                    <span key={`${c.type}-${i}`} className={`ch-capture ${c.color}`} title={`${c.color === "w" ? "White" : "Black"} ${c.type}`}>
                      {GLYPH[c.type]}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="ch-card">
              <div className="ch-card-head">
                <span className="ch-card-title">Annotations</span>
              </div>
              <div className="ch-annotate-row">
                <button
                  type="button"
                  className={`ch-btn${arrowMode ? " active" : ""}`}
                  onClick={() => setArrowMode((value) => !value)}
                  aria-pressed={arrowMode}
                >
                  ↗ Arrows {arrowMode ? "on" : "off"}
                </button>
                <button
                  type="button"
                  className="ch-btn"
                  title={`Arrow color: ${ARROW_COLORS[arrowColorIndex].name}`}
                  aria-label={`Arrow color: ${ARROW_COLORS[arrowColorIndex].name}`}
                  onClick={() => setArrowColorIndex((i) => (i + 1) % ARROW_COLORS.length)}
                >
                  <span className="ch-swatch" style={{ background: ARROW_COLORS[arrowColorIndex].value }} />
                </button>
                <button
                  type="button"
                  className="ch-btn"
                  onClick={() => {
                    setArrows([]);
                    setSquareHighlights({});
                  }}
                >
                  Clear
                </button>
              </div>
              <p className="ch-annotate-hint">
                Right-drag to draw arrows, right-click a square to highlight it. On touch screens, switch arrows on and drag.
              </p>
            </div>

            <div className="ch-card">
              <div className="ch-controls">
                <button type="button" className="ch-btn" onClick={() => setFlipped((f) => !f)}>
                  ⇅ Flip board
                </button>
                <button type="button" className="ch-btn" onClick={toggleSound}>
                  {soundOn ? "🔊 Sound" : "🔇 Muted"}
                </button>
                <button
                  type="button"
                  className="ch-btn danger"
                  onClick={resign}
                  disabled={Boolean(result)}
                >
                  Resign
                </button>
                <button type="button" className="ch-btn" onClick={() => resetGame(selectedColor, selectedLevel, false)}>
                  ⚙ Settings
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
