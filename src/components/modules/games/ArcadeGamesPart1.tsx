import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Compass,
  Feather,
  Globe,
  GraduationCap,
  Heart,
  Landmark,
  RotateCcw,
  Star,
  Undo2,
} from 'lucide-react';
import { gameSfx } from '../../../lib/gameAudio';

export interface GameComponentProps {
  onFinish: (score: number, mode?: 'high' | 'low') => void;
  bestScore?: number;
}

/* =========================================================
   1. ULAR KAMPUS (SNAKE)
   ========================================================= */
type Dir = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
type Pt = { x: number; y: number };
const SNAKE_GRID = 16;

function randomFood(snake: Pt[]): Pt {
  for (let tries = 0; tries < 200; tries++) {
    const p = {
      x: Math.floor(Math.random() * SNAKE_GRID),
      y: Math.floor(Math.random() * SNAKE_GRID),
    };
    if (!snake.some((s) => s.x === p.x && s.y === p.y)) return p;
  }
  return { x: 0, y: 0 };
}

export const SnakeGame: React.FC<GameComponentProps> = ({ onFinish, bestScore }) => {
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [snake, setSnake] = useState<Pt[]>([
    { x: 8, y: 8 },
    { x: 7, y: 8 },
    { x: 6, y: 8 },
  ]);
  const [food, setFood] = useState<Pt>({ x: 12, y: 8 });
  const [bonus, setBonus] = useState<Pt | null>(null);
  const [score, setScore] = useState(0);
  const dirRef = useRef<Dir>('RIGHT');
  const queuedDirRef = useRef<Dir>('RIGHT');
  const snakeRef = useRef<Pt[]>(snake);
  const foodRef = useRef<Pt>(food);
  const bonusRef = useRef<Pt | null>(null);
  const scoreRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const changeDir = useCallback((next: Dir) => {
    const cur = dirRef.current;
    if (
      (cur === 'UP' && next === 'DOWN') ||
      (cur === 'DOWN' && next === 'UP') ||
      (cur === 'LEFT' && next === 'RIGHT') ||
      (cur === 'RIGHT' && next === 'LEFT')
    ) {
      return;
    }
    queuedDirRef.current = next;
  }, []);

  const startGame = () => {
    const init: Pt[] = [
      { x: 8, y: 8 },
      { x: 7, y: 8 },
      { x: 6, y: 8 },
    ];
    const f = randomFood(init);
    dirRef.current = 'RIGHT';
    queuedDirRef.current = 'RIGHT';
    snakeRef.current = init;
    foodRef.current = f;
    bonusRef.current = null;
    scoreRef.current = 0;
    setSnake(init);
    setFood(f);
    setBonus(null);
    setScore(0);
    setStatus('playing');
    gameSfx.click();
  };

  useEffect(() => {
    if (status !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        changeDir('UP');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        changeDir('DOWN');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        changeDir('LEFT');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        changeDir('RIGHT');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status, changeDir]);

  useEffect(() => {
    if (status !== 'playing') return;
    const speed = Math.max(85, 165 - Math.floor(score / 40) * 10);
    const id = window.setInterval(() => {
      dirRef.current = queuedDirRef.current;
      const head = snakeRef.current[0];
      const next: Pt = { ...head };
      if (dirRef.current === 'UP') next.y -= 1;
      else if (dirRef.current === 'DOWN') next.y += 1;
      else if (dirRef.current === 'LEFT') next.x -= 1;
      else next.x += 1;

      const hitWall =
        next.x < 0 || next.x >= SNAKE_GRID || next.y < 0 || next.y >= SNAKE_GRID;
      const hitSelf = snakeRef.current.some((s) => s.x === next.x && s.y === next.y);
      if (hitWall || hitSelf) {
        gameSfx.fail();
        setStatus('over');
        onFinish(scoreRef.current, 'high');
        return;
      }

      const grown = [next, ...snakeRef.current];
      const ateFood = next.x === foodRef.current.x && next.y === foodRef.current.y;
      const ateBonus =
        bonusRef.current &&
        next.x === bonusRef.current.x &&
        next.y === bonusRef.current.y;

      if (ateFood) {
        scoreRef.current += 10;
        const nf = randomFood(grown);
        foodRef.current = nf;
        setFood(nf);
        setScore(scoreRef.current);
        gameSfx.score();
        if (!bonusRef.current && scoreRef.current % 50 === 0) {
          const nb = randomFood([...grown, nf]);
          bonusRef.current = nb;
          setBonus(nb);
        }
      } else if (ateBonus) {
        scoreRef.current += 25;
        bonusRef.current = null;
        setBonus(null);
        setScore(scoreRef.current);
        gameSfx.win();
      } else {
        grown.pop();
      }

      snakeRef.current = grown;
      setSnake(grown);
    }, speed);
    return () => window.clearInterval(id);
  }, [status, score, onFinish]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center gap-3 tabular-nums">
          <span className="font-bold text-slate-900 dark:text-white">Skor: {score}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-600 dark:text-slate-300">
            Terbaik: {Math.max(bestScore ?? 0, score)}
          </span>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Geser / Arrow / WASD
        </span>
      </div>

      <div
        className="relative mx-auto w-full max-w-[360px] aspect-square rounded-xl bg-[#0B1B34] border border-slate-700 overflow-hidden select-none touch-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const s = touchStartRef.current;
          if (!s) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - s.x;
          const dy = t.clientY - s.y;
          if (Math.abs(dx) < 16 && Math.abs(dy) < 16) return;
          if (Math.abs(dx) > Math.abs(dy)) changeDir(dx > 0 ? 'RIGHT' : 'LEFT');
          else changeDir(dy > 0 ? 'DOWN' : 'UP');
        }}
      >
        <div
          className="w-full h-full grid"
          style={{
            gridTemplateColumns: `repeat(${SNAKE_GRID}, 1fr)`,
            gridTemplateRows: `repeat(${SNAKE_GRID}, 1fr)`,
          }}
        >
          {Array.from({ length: SNAKE_GRID * SNAKE_GRID }).map((_, idx) => {
            const x = idx % SNAKE_GRID;
            const y = Math.floor(idx / SNAKE_GRID);
            const isHead = snake[0]?.x === x && snake[0]?.y === y;
            const isBody = !isHead && snake.some((s) => s.x === x && s.y === y);
            const isFood = food.x === x && food.y === y;
            const isBonus = bonus?.x === x && bonus?.y === y;
            return (
              <div
                key={idx}
                className="flex items-center justify-center border-[0.5px] border-white/[0.03]"
              >
                {isHead ? (
                  <div className="w-[88%] h-[88%] rounded-sm bg-[#D4B04C]" />
                ) : isBody ? (
                  <div className="w-[82%] h-[82%] rounded-sm bg-emerald-400" />
                ) : isFood ? (
                  <div className="w-[70%] h-[70%] rounded-full bg-rose-400" />
                ) : isBonus ? (
                  <div className="w-[78%] h-[78%] rounded-full bg-amber-300" />
                ) : null}
              </div>
            );
          })}
        </div>

        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#081224]/82 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <h3 className="text-xl font-bold text-white">
              {status === 'over' ? 'Permainan Selesai' : 'Ular Kampus'}
            </h3>
            <p className="text-xs text-slate-200 max-w-[240px]">
              {status === 'over'
                ? `Skor akhir kamu ${score}. Ambil buah merah (+10) dan bintang emas (+25).`
                : 'Arahkan ular untuk makan buah merah (+10) & emas (+25). Jangan nabrak dinding atau badan sendiri.'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="px-5 py-2.5 rounded-lg bg-[#D4B04C] hover:bg-[#c5a13d] text-[#081224] text-sm font-bold transition-colors whitespace-nowrap"
            >
              {status === 'over' ? 'Main Lagi' : 'Mulai Main'}
            </button>
          </div>
        )}
      </div>

      {/* Touch D-Pad */}
      <div className="mx-auto w-44 grid grid-cols-3 gap-2">
        <div />
        <button
          type="button"
          onClick={() => changeDir('UP')}
          aria-label="Atas"
          className="h-11 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white flex items-center justify-center"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <div />
        <button
          type="button"
          onClick={() => changeDir('LEFT')}
          aria-label="Kiri"
          className="h-11 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white flex items-center justify-center"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => changeDir('DOWN')}
          aria-label="Bawah"
          className="h-11 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white flex items-center justify-center"
        >
          <ArrowDown className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => changeDir('RIGHT')}
          aria-label="Kanan"
          className="h-11 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white flex items-center justify-center"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};

/* =========================================================
   2. TIC-TAC-TOE AI
   ========================================================= */
type Cell = 'X' | 'O' | null;
const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: Cell[]): { winner: 'X' | 'O' | 'draw' | null; line: number[] } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every(Boolean)) return { winner: 'draw', line: [] };
  return { winner: null, line: [] };
}

function minimax(board: Cell[], isMax: boolean): number {
  const { winner } = checkWinner(board);
  if (winner === 'O') return 10;
  if (winner === 'X') return -10;
  if (winner === 'draw') return 0;

  let best = isMax ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (board[i]) continue;
    board[i] = isMax ? 'O' : 'X';
    const score = minimax(board, !isMax);
    board[i] = null;
    best = isMax ? Math.max(best, score) : Math.min(best, score);
  }
  return best;
}

function pickAiMove(board: Cell[], hard: boolean): number {
  const empty = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  if (empty.length === 0) return -1;
  if (!hard && Math.random() < 0.45) {
    return empty[Math.floor(Math.random() * empty.length)];
  }
  let bestScore = -Infinity;
  let bestIdx = empty[0];
  for (const i of empty) {
    board[i] = 'O';
    const s = minimax(board, false);
    board[i] = null;
    if (s > bestScore) {
      bestScore = s;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export const TicTacToeGame: React.FC<GameComponentProps> = ({ onFinish, bestScore }) => {
  const [mode, setMode] = useState<'ai-easy' | 'ai-hard' | 'pvp'>('ai-hard');
  const [board, setBoard] = useState<Cell[]>(Array(9).fill(null));
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [wins, setWins] = useState(0);
  const [aiThinking, setAiThinking] = useState(false);

  const { winner, line } = checkWinner(board);

  const reset = () => {
    setBoard(Array(9).fill(null));
    setTurn('X');
    setAiThinking(false);
    gameSfx.click();
  };

  useEffect(() => {
    if (mode === 'pvp' || turn !== 'O' || winner) return;
    setAiThinking(true);
    const t = window.setTimeout(() => {
      const next = [...board];
      const idx = pickAiMove(next, mode === 'ai-hard');
      if (idx >= 0) {
        next[idx] = 'O';
        setBoard(next);
        const res = checkWinner(next);
        if (res.winner) {
          gameSfx.fail();
        } else {
          gameSfx.click();
          setTurn('X');
        }
      }
      setAiThinking(false);
    }, 450);
    return () => window.clearTimeout(t);
  }, [board, mode, turn, winner]);

  const playCell = (idx: number) => {
    if (board[idx] || winner || aiThinking) return;
    if (mode !== 'pvp' && turn === 'O') return;
    const next = [...board];
    next[idx] = turn;
    setBoard(next);
    const res = checkWinner(next);
    if (res.winner === 'X') {
      const newWins = wins + 1;
      setWins(newWins);
      gameSfx.win();
      onFinish(newWins, 'high');
    } else if (res.winner === 'O') {
      gameSfx.win();
    } else if (res.winner === 'draw') {
      gameSfx.click();
    } else {
      gameSfx.click();
      setTurn(turn === 'X' ? 'O' : 'X');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {(
            [
              ['ai-easy', 'Bot Mudah'],
              ['ai-hard', 'Bot Sulit'],
              ['pvp', '2 Pemain'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMode(id);
                setBoard(Array(9).fill(null));
                setTurn('X');
                setAiThinking(false);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === id
                  ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="text-sm tabular-nums flex items-center gap-2">
          <span className="font-bold text-slate-900 dark:text-white">Menang: {wins}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-600 dark:text-slate-300">
            Terbaik: {Math.max(bestScore ?? 0, wins)}
          </span>
        </div>
      </div>

      <p className="text-center text-sm font-semibold text-slate-700 dark:text-slate-200">
        {winner === 'draw'
          ? 'Hasil Seri!'
          : winner
            ? `Pemenang: ${winner === 'X' ? 'Pemain X' : mode === 'pvp' ? 'Pemain O' : 'Komputer (O)'}`
            : aiThinking
              ? 'Komputer sedang berpikir...'
              : `Giliran: ${turn === 'X' ? 'Pemain X' : mode === 'pvp' ? 'Pemain O' : 'Komputer (O)'}`}
      </p>

      <div className="mx-auto w-full max-w-[300px] grid grid-cols-3 gap-2.5">
        {board.map((val, idx) => {
          const isWinCell = line.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => playCell(idx)}
              disabled={Boolean(val) || Boolean(winner) || aiThinking}
              className={`aspect-square rounded-xl border text-4xl font-extrabold flex items-center justify-center transition-all ${
                isWinCell
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              } ${val === 'X' ? 'text-[#0F2342] dark:text-[#D4B04C]' : 'text-rose-600 dark:text-rose-400'}`}
            >
              {val}
            </button>
          );
        })}
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-semibold whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" />
          Ulangi Papan
        </button>
      </div>
    </div>
  );
};

/* =========================================================
   3. MEMORI KARTU (MEMORY MATCH)
   ========================================================= */
const MEMORY_ICONS = [
  { id: 'book', label: 'Buku', Icon: BookOpen, color: 'text-sky-600 dark:text-sky-400' },
  { id: 'grad', label: 'Toga', Icon: GraduationCap, color: 'text-[#0F2342] dark:text-[#D4B04C]' },
  { id: 'compass', label: 'Kompas', Icon: Compass, color: 'text-emerald-600 dark:text-emerald-400' },
  { id: 'feather', label: 'Pena', Icon: Feather, color: 'text-amber-600 dark:text-amber-400' },
  { id: 'globe', label: 'Dunia', Icon: Globe, color: 'text-indigo-600 dark:text-indigo-400' },
  { id: 'heart', label: 'Hati', Icon: Heart, color: 'text-rose-600 dark:text-rose-400' },
  { id: 'landmark', label: 'Kampus', Icon: Landmark, color: 'text-teal-600 dark:text-teal-400' },
  { id: 'star', label: 'Bintang', Icon: Star, color: 'text-yellow-600 dark:text-yellow-400' },
];

function createMemoryDeck() {
  const doubled = [...MEMORY_ICONS, ...MEMORY_ICONS].map((item, idx) => ({
    uid: `${item.id}_${idx}`,
    pairId: item.id,
    label: item.label,
    Icon: item.Icon,
    color: item.color,
    matched: false,
  }));
  for (let i = doubled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled;
}

export const MemoryMatchGame: React.FC<GameComponentProps> = ({ onFinish, bestScore }) => {
  const [deck, setDeck] = useState(() => createMemoryDeck());
  const [flipped, setFlipped] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const [locked, setLocked] = useState(false);

  const allMatched = deck.every((c) => c.matched);

  useEffect(() => {
    if (!running || allMatched) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [running, allMatched]);

  const restart = () => {
    setDeck(createMemoryDeck());
    setFlipped([]);
    setMoves(0);
    setSeconds(0);
    setRunning(false);
    setLocked(false);
    gameSfx.click();
  };

  const handleCard = (idx: number) => {
    if (locked || flipped.includes(idx) || deck[idx].matched) return;
    if (!running) setRunning(true);
    gameSfx.flip();
    const nextFlip = [...flipped, idx];
    setFlipped(nextFlip);

    if (nextFlip.length === 2) {
      setLocked(true);
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [a, b] = nextFlip;
      if (deck[a].pairId === deck[b].pairId) {
        window.setTimeout(() => {
          setDeck((prev) => {
            const updated = prev.map((c, i) =>
              i === a || i === b ? { ...c, matched: true } : c
            );
            if (updated.every((c) => c.matched)) {
              const pts = Math.max(100, 1000 - nextMoves * 25 - seconds * 3);
              gameSfx.win();
              onFinish(pts, 'high');
            } else {
              gameSfx.score();
            }
            return updated;
          });
          setFlipped([]);
          setLocked(false);
        }, 280);
      } else {
        window.setTimeout(() => {
          setFlipped([]);
          setLocked(false);
        }, 650);
      }
    }
  };

  const scoreNow = allMatched ? Math.max(100, 1000 - moves * 25 - seconds * 3) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
        <div className="flex items-center gap-3">
          <span className="font-bold text-slate-900 dark:text-white">Langkah: {moves}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-600 dark:text-slate-300">Waktu: {seconds}d</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-600 dark:text-slate-300">Terbaik: {bestScore ?? 0}</span>
        </div>
        <button
          type="button"
          onClick={restart}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Acak Ulang
        </button>
      </div>

      <div className="mx-auto w-full max-w-[360px] grid grid-cols-4 gap-2.5">
        {deck.map((card, idx) => {
          const open = flipped.includes(idx) || card.matched;
          const Icon = card.Icon;
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleCard(idx)}
              aria-label={open ? card.label : 'Kartu tertutup'}
              className={`aspect-square rounded-xl border flex flex-col items-center justify-center gap-1 transition-all duration-150 ${
                card.matched
                  ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-700'
                  : open
                    ? 'bg-white dark:bg-[#0F1A2E] border-[#D4B04C]'
                    : 'bg-[#0F2342] hover:bg-[#16315A] border-[#0F2342] text-[#D4B04C]'
              }`}
            >
              {open ? (
                <>
                  <Icon className={`w-7 h-7 ${card.color}`} />
                  <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300">
                    {card.label}
                  </span>
                </>
              ) : (
                <span className="text-lg font-bold">?</span>
              )}
            </button>
          );
        })}
      </div>

      {allMatched && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-center space-y-2">
          <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
            Selamat! Semua 8 pasangan ditemukan ({moves} langkah, {seconds} detik) — Skor {scoreNow}
          </p>
          <button
            type="button"
            onClick={restart}
            className="px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold"
          >
            Main Lagi
          </button>
        </div>
      )}
    </div>
  );
};

/* =========================================================
   4. 2048 KAMPUS
   ========================================================= */
type Board2048 = number[][];

function emptyBoard2048(): Board2048 {
  return Array.from({ length: 4 }, () => Array(4).fill(0));
}

function addRandomTile(board: Board2048): Board2048 {
  const copy = board.map((r) => [...r]);
  const empties: [number, number][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (copy[r][c] === 0) empties.push([r, c]);
    }
  }
  if (empties.length === 0) return copy;
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  copy[r][c] = Math.random() < 0.9 ? 2 : 4;
  return copy;
}

function slideRowLeft(row: number[]): { next: number[]; gained: number; moved: boolean } {
  const nums = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < nums.length; i++) {
    if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
      const merged = nums[i] * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(nums[i]);
    }
  }
  while (out.length < 4) out.push(0);
  const moved = row.some((v, i) => v !== out[i]);
  return { next: out, gained, moved };
}

function rotateRight(b: Board2048): Board2048 {
  const res = emptyBoard2048();
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      res[c][3 - r] = b[r][c];
    }
  }
  return res;
}

function move2048(board: Board2048, dir: Dir): { next: Board2048; gained: number; moved: boolean } {
  // Rotate so desired move becomes LEFT
  const rotations = dir === 'LEFT' ? 0 : dir === 'DOWN' ? 1 : dir === 'RIGHT' ? 2 : 3;
  let b = board.map((r) => [...r]);
  for (let i = 0; i < rotations; i++) b = rotateRight(b);
  let gained = 0;
  let moved = false;
  const slid = b.map((row) => {
    const r = slideRowLeft(row);
    gained += r.gained;
    if (r.moved) moved = true;
    return r.next;
  });
  let res = slid;
  for (let i = 0; i < (4 - rotations) % 4; i++) res = rotateRight(res);
  return { next: res, gained, moved };
}

function canMove2048(board: Board2048): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] === 0) return true;
      if (c + 1 < 4 && board[r][c] === board[r][c + 1]) return true;
      if (r + 1 < 4 && board[r][c] === board[r + 1][c]) return true;
    }
  }
  return false;
}

const TILE_COLORS: Record<number, string> = {
  0: 'bg-slate-200/70 dark:bg-slate-800/80 text-transparent',
  2: 'bg-slate-50 dark:bg-slate-700 text-slate-800 dark:text-white',
  4: 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-100',
  8: 'bg-amber-200 dark:bg-amber-800 text-amber-950 dark:text-white',
  16: 'bg-orange-300 dark:bg-orange-700 text-white',
  32: 'bg-orange-500 text-white',
  64: 'bg-rose-500 text-white',
  128: 'bg-[#D4B04C] text-[#081224]',
  256: 'bg-[#B8922E] text-white',
  512: 'bg-emerald-500 text-white',
  1024: 'bg-sky-600 text-white',
  2048: 'bg-[#0F2342] text-[#D4B04C]',
};

export const Game2048: React.FC<GameComponentProps> = ({ onFinish, bestScore }) => {
  const [board, setBoard] = useState<Board2048>(() =>
    addRandomTile(addRandomTile(emptyBoard2048()))
  );
  const [prevState, setPrevState] = useState<{ board: Board2048; score: number } | null>(null);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const doMove = useCallback(
    (dir: Dir) => {
      if (over) return;
      const { next, gained, moved } = move2048(board, dir);
      if (!moved) return;
      setPrevState({ board, score });
      const withTile = addRandomTile(next);
      const nextScore = score + gained;
      setBoard(withTile);
      setScore(nextScore);
      if (gained > 0) gameSfx.score();
      else gameSfx.click();
      if (!canMove2048(withTile)) {
        setOver(true);
        gameSfx.fail();
        onFinish(nextScore, 'high');
      } else if (nextScore > (bestScore ?? 0)) {
        onFinish(nextScore, 'high');
      }
    },
    [board, score, over, onFinish, bestScore]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        doMove('UP');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        doMove('DOWN');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        doMove('LEFT');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        doMove('RIGHT');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doMove]);

  const restart = () => {
    setBoard(addRandomTile(addRandomTile(emptyBoard2048())));
    setPrevState(null);
    setScore(0);
    setOver(false);
    gameSfx.click();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-sm tabular-nums">
          <span className="font-bold text-slate-900 dark:text-white">Skor: {score}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-600 dark:text-slate-300">
            Terbaik: {Math.max(bestScore ?? 0, score)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!prevState}
            onClick={() => {
              if (!prevState) return;
              setBoard(prevState.board);
              setScore(prevState.score);
              setOver(false);
              setPrevState(null);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={restart}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F2342] text-white text-xs font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Baru
          </button>
        </div>
      </div>

      <div
        className="relative mx-auto w-full max-w-[340px] aspect-square p-2.5 rounded-xl bg-slate-300 dark:bg-slate-900 grid grid-cols-4 gap-2 select-none touch-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const s = touchRef.current;
          if (!s) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - s.x;
          const dy = t.clientY - s.y;
          if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
          if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 'RIGHT' : 'LEFT');
          else doMove(dy > 0 ? 'DOWN' : 'UP');
        }}
      >
        {board.flat().map((val, idx) => (
          <div
            key={idx}
            className={`rounded-lg flex items-center justify-center font-extrabold tabular-nums transition-colors ${
              val >= 1024 ? 'text-lg' : val >= 128 ? 'text-xl' : 'text-2xl'
            } ${TILE_COLORS[val] ?? 'bg-[#0F2342] text-[#D4B04C]'}`}
          >
            {val || ''}
          </div>
        ))}

        {over && (
          <div className="absolute inset-0 rounded-xl bg-[#081224]/80 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="text-lg font-bold text-white">Papan Penuh!</p>
            <p className="text-xs text-slate-200">Skor akhir: {score}</p>
            <button
              type="button"
              onClick={restart}
              className="px-4 py-2 rounded-lg bg-[#D4B04C] text-[#081224] text-sm font-bold"
            >
              Main Lagi
            </button>
          </div>
        )}
      </div>

      <div className="mx-auto w-44 grid grid-cols-3 gap-2">
        <div />
        <button
          type="button"
          onClick={() => doMove('UP')}
          aria-label="Geser atas"
          className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white flex items-center justify-center"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <div />
        <button
          type="button"
          onClick={() => doMove('LEFT')}
          aria-label="Geser kiri"
          className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white flex items-center justify-center"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => doMove('DOWN')}
          aria-label="Geser bawah"
          className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white flex items-center justify-center"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => doMove('RIGHT')}
          aria-label="Geser kanan"
          className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white flex items-center justify-center"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

/* =========================================================
   5. TEBAK ANGKA (NUMBER GUESS)
   ========================================================= */
export const NumberGuessGame: React.FC<GameComponentProps> = ({ onFinish, bestScore }) => {
  const [maxNum, setMaxNum] = useState(100);
  const [target, setTarget] = useState(() => Math.floor(Math.random() * 100) + 1);
  const [guess, setGuess] = useState('');
  const [low, setLow] = useState(1);
  const [high, setHigh] = useState(100);
  const [history, setHistory] = useState<{ val: number; hint: string }[]>([]);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const maxTries = maxNum === 50 ? 6 : maxNum === 100 ? 7 : 8;

  const startNew = (limit = maxNum) => {
    setMaxNum(limit);
    setTarget(Math.floor(Math.random() * limit) + 1);
    setGuess('');
    setLow(1);
    setHigh(limit);
    setHistory([]);
    setStatus('playing');
    gameSfx.click();
  };

  const submitGuess = (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== 'playing') return;
    const n = Number(guess);
    if (!Number.isInteger(n) || n < 1 || n > maxNum) return;
    setGuess('');

    if (n === target) {
      const tries = history.length + 1;
      const pts = Math.max(100, (maxTries - tries + 1) * 100 + (maxNum === 200 ? 150 : maxNum === 100 ? 50 : 0));
      setHistory((prev) => [{ val: n, hint: 'Tepat!' }, ...prev]);
      setStatus('won');
      gameSfx.win();
      onFinish(pts, 'high');
      return;
    }

    const hint = n < target ? 'Terlalu kecil' : 'Terlalu besar';
    if (n < target) setLow((l) => Math.max(l, n + 1));
    else setHigh((h) => Math.min(h, n - 1));

    const nextHist = [{ val: n, hint }, ...history];
    setHistory(nextHist);
    if (nextHist.length >= maxTries) {
      setStatus('lost');
      gameSfx.fail();
    } else {
      gameSfx.click();
    }
  };

  return (
    <div className="space-y-4 max-w-md mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {[50, 100, 200].map((lim) => (
            <button
              key={lim}
              type="button"
              onClick={() => startNew(lim)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                maxNum === lim
                  ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              1–{lim}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          Terbaik: {bestScore ?? 0}
        </span>
      </div>

      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          <span>Rentang aktif: {low} – {high}</span>
          <span>Sisa kesempatan: {maxTries - history.length}/{maxTries}</span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 relative overflow-hidden">
          <div
            className="absolute top-0 bottom-0 bg-[#D4B04C]"
            style={{
              left: `${((low - 1) / maxNum) * 100}%`,
              width: `${Math.max(2, ((high - low + 1) / maxNum) * 100)}%`,
            }}
          />
        </div>

        {status === 'playing' ? (
          <form onSubmit={submitGuess} className="flex gap-2">
            <input
              type="number"
              min={1}
              max={maxNum}
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              placeholder={`Tebak angka ${low}–${high}`}
              className="flex-1 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-sm text-slate-900 dark:text-white tabular-nums"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-bold whitespace-nowrap"
            >
              Tebak
            </button>
          </form>
        ) : (
          <div className="text-center space-y-2 py-2">
            <p className="text-base font-bold text-slate-900 dark:text-white">
              {status === 'won'
                ? `Hebat! Angkanya ${target} (${history.length} tebakan).`
                : `Kesempatan habis! Angka rahasianya ${target}.`}
            </p>
            <button
              type="button"
              onClick={() => startNew(maxNum)}
              className="px-4 py-2 rounded-lg bg-[#D4B04C] text-[#081224] text-sm font-bold"
            >
              Main Lagi
            </button>
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
          {history.map((h, i) => (
            <div key={i} className="flex items-center justify-between py-2 text-sm tabular-nums">
              <span className="font-bold text-slate-900 dark:text-white">#{history.length - i} · {h.val}</span>
              <span
                className={`text-xs font-semibold ${
                  h.hint === 'Tepat!'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : h.hint === 'Terlalu kecil'
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {h.hint}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
