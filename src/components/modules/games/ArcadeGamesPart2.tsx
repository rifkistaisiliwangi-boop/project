import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, CheckCircle2, Delete, Flame, Moon, RotateCcw, Sparkles, Star, Sun } from 'lucide-react';
import { gameSfx, playTone } from '../../../lib/gameAudio';
import type { GameComponentProps } from './ArcadeGamesPart1';

/* =========================================================
   6. KUIS PAI & UMUM (TRIVIA)
   ========================================================= */
interface QuizQ {
  q: string;
  options: string[];
  answer: number;
  note: string;
}

const QUIZ_BANK: QuizQ[] = [
  {
    q: 'Rukun Islam yang ketiga adalah...',
    options: ['Syahadat', 'Shalat', 'Zakat', 'Puasa'],
    answer: 2,
    note: 'Urutan Rukun Islam: Syahadat, Shalat, Zakat, Puasa, dan Haji bagi yang mampu.',
  },
  {
    q: 'Surah pertama dalam mushaf Al-Qur’an adalah...',
    options: ['Al-Baqarah', 'Al-Fatihah', 'Al-Ikhlas', 'Al-Alaq'],
    answer: 1,
    note: 'Al-Fatihah terdiri dari 7 ayat dan juga disebut Ummul Kitab.',
  },
  {
    q: 'Wahyu pertama yang diturunkan kepada Nabi Muhammad SAW adalah surah...',
    options: ['Al-Fatihah 1-7', 'Al-Muddatstsir 1-5', 'Al-Alaq 1-5', 'Al-Ikhlas 1-4'],
    answer: 2,
    note: 'Surah Al-Alaq ayat 1-5 diturunkan di Gua Hira.',
  },
  {
    q: 'Jumlah huruf hijaiyah dasar menurut mayoritas ulama adalah...',
    options: ['26', '28', '29', '30'],
    answer: 2,
    note: 'Sebagian besar ulama menyebut 29 huruf (termasuk Lam-Alif atau Hamzah terpisah) dan sebagian 28.',
  },
  {
    q: 'Malaikat yang bertugas menyampaikan wahyu adalah...',
    options: ['Mikail', 'Israfil', 'Jibril', 'Izrail'],
    answer: 2,
    note: 'Malaikat Jibril AS bertugas menyampaikan wahyu kepada para nabi dan rasul.',
  },
  {
    q: 'Ilmu yang mempelajari cara membaca Al-Qur’an dengan baik dan benar disebut...',
    options: ['Fiqih', 'Tajwid', 'Tafsir', 'Balaghah'],
    answer: 1,
    note: 'Tajwid mengatur makhraj, sifat huruf, mad, ghunnah, dan hukum bacaan.',
  },
  {
    q: 'Ibu kota Provinsi Jawa Barat adalah...',
    options: ['Bogor', 'Bekasi', 'Bandung', 'Cirebon'],
    answer: 2,
    note: 'Bandung juga dijuluki Kota Kembang dan Paris van Java.',
  },
  {
    q: 'Hukum bacaan apabila nun sukun (نْ) bertemu huruf باء (ب) adalah...',
    options: ['Izhar', 'Idgham', 'Iqlab', 'Ikhfa'],
    answer: 2,
    note: 'Iqlab hanya memiliki satu huruf, yaitu Ba (ب).',
  },
  {
    q: 'Peristiwa Isra’ Mi’raj terjadi pada tanggal...',
    options: ['12 Rabiul Awal', '27 Rajab', '17 Ramadhan', '10 Dzulhijjah'],
    answer: 1,
    note: 'Dalam peristiwa ini turun perintah shalat lima waktu.',
  },
  {
    q: 'Kitab suci yang diturunkan kepada Nabi Dawud AS adalah...',
    options: ['Taurat', 'Zabur', 'Injil', 'Al-Qur’an'],
    answer: 1,
    note: 'Taurat (Musa), Zabur (Dawud), Injil (Isa), Al-Qur’an (Muhammad SAW).',
  },
  {
    q: 'Metode penelitian yang berfokus pada angka dan analisis statistik disebut...',
    options: ['Kualitatif', 'Kuantitatif', 'Etnografi', 'Deskriptif murni'],
    answer: 1,
    note: 'Penelitian kuantitatif menguji hipotesis dengan data numerik.',
  },
  {
    q: 'Bapak Pendidikan Nasional Indonesia adalah...',
    options: ['Ir. Soekarno', 'Ki Hajar Dewantara', 'R.A. Kartini', 'Mohammad Hatta'],
    answer: 1,
    note: 'Semboyan terkenalnya: Tut Wuri Handayani.',
  },
  {
    q: 'Shalat sunnah yang dikerjakan di sepertiga malam setelah tidur disebut...',
    options: ['Dhuha', 'Tahajud', 'Rawatib', 'Istisqa'],
    answer: 1,
    note: 'Shalat Tahajud sangat dianjurkan dan dilakukan setelah bangun tidur di malam hari.',
  },
  {
    q: 'Sifat wajib bagi Rasul yang berarti "dapat dipercaya" adalah...',
    options: ['Shiddiq', 'Amanah', 'Tabligh', 'Fathanah'],
    answer: 1,
    note: 'Shiddiq (jujur), Amanah (terpercaya), Tabligh (menyampaikan), Fathanah (cerdas).',
  },
  {
    q: 'Zakat yang wajib dikeluarkan menjelang Hari Raya Idul Fitri adalah...',
    options: ['Zakat Mal', 'Zakat Fitrah', 'Zakat Profesi', 'Zakat Rikaz'],
    answer: 1,
    note: 'Zakat Fitrah ditunaikan berupa makanan pokok atau nilai setaranya.',
  },
];

function shuffleQuiz(): QuizQ[] {
  const arr = [...QUIZ_BANK];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, 8);
}

export const TriviaQuizGame: React.FC<GameComponentProps> = ({ onFinish, bestScore }) => {
  const [questions, setQuestions] = useState<QuizQ[]>(() => shuffleQuiz());
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(15);
  const [phase, setPhase] = useState<'playing' | 'done'>('playing');

  const current = questions[idx];

  useEffect(() => {
    if (phase !== 'playing' || picked !== null) return;
    if (timeLeft <= 0) {
      setPicked(-1);
      setStreak(0);
      gameSfx.fail();
      return;
    }
    const t = window.setTimeout(() => setTimeLeft((v) => v - 1), 1000);
    return () => window.clearTimeout(t);
  }, [timeLeft, phase, picked]);

  const choose = (optIdx: number) => {
    if (picked !== null) return;
    setPicked(optIdx);
    if (optIdx === current.answer) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setScore((s) => s + 100 + timeLeft * 5 + (nextStreak >= 2 ? 25 : 0));
      gameSfx.score();
    } else {
      setStreak(0);
      gameSfx.fail();
    }
  };

  const nextQ = () => {
    if (idx + 1 >= questions.length) {
      setPhase('done');
      gameSfx.win();
      onFinish(score, 'high');
    } else {
      setIdx((i) => i + 1);
      setPicked(null);
      setTimeLeft(15);
    }
  };

  const restart = () => {
    setQuestions(shuffleQuiz());
    setIdx(0);
    setPicked(null);
    setScore(0);
    setStreak(0);
    setTimeLeft(15);
    setPhase('playing');
    gameSfx.click();
  };

  if (phase === 'done') {
    return (
      <div className="max-w-md mx-auto text-center space-y-4 py-6">
        <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
        <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Kuis Selesai!</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
          Skor kamu <strong>{score}</strong> · Terbaik: {Math.max(bestScore ?? 0, score)}
        </p>
        <button
          type="button"
          onClick={restart}
          className="px-5 py-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-bold"
        >
          Main Ronde Baru
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto space-y-4">
      <div className="flex items-center justify-between text-xs sm:text-sm tabular-nums">
        <span className="font-semibold text-slate-600 dark:text-slate-300">
          Soal {idx + 1}/{questions.length}
        </span>
        <div className="flex items-center gap-3">
          <span className="font-bold text-slate-900 dark:text-white">Skor: {score}</span>
          <span className="text-slate-400">·</span>
          <span className={`font-bold ${timeLeft <= 5 ? 'text-rose-600' : 'text-[#9F7C1F] dark:text-[#D4B04C]'}`}>
            {timeLeft}d
          </span>
        </div>
      </div>

      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${timeLeft <= 5 ? 'bg-rose-500' : 'bg-[#D4B04C]'}`}
          style={{ width: `${(timeLeft / 15) * 100}%` }}
        />
      </div>

      <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
        {current.q}
      </p>

      <div className="grid grid-cols-1 gap-2.5">
        {current.options.map((opt, i) => {
          const isAns = i === current.answer;
          const isPick = i === picked;
          let cls =
            'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800';
          if (picked !== null) {
            if (isAns) cls = 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-800 dark:text-emerald-200';
            else if (isPick) cls = 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-800 dark:text-rose-200';
            else cls = 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200 dark:border-slate-800 text-slate-400';
          }
          return (
            <button
              key={i}
              type="button"
              onClick={() => choose(i)}
              disabled={picked !== null}
              className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-semibold transition-colors ${cls}`}
            >
              {String.fromCharCode(65 + i)}. {opt}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
          <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
            <strong>Penjelasan:</strong> {current.note}
          </p>
          <button
            type="button"
            onClick={nextQ}
            className="w-full py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-bold"
          >
            {idx + 1 >= questions.length ? 'Lihat Hasil' : 'Soal Berikutnya'}
          </button>
        </div>
      )}
    </div>
  );
};

/* =========================================================
   7. TEBAK KATA (WORD GUESS 5 HURUF)
   ========================================================= */
const WORDS_5 = [
  'KITAB', 'SURAH', 'FIQIH', 'HADIS', 'ZAKAT', 'PUASA', 'TAKWA', 'SABAR',
  'DOSEN', 'KELAS', 'TUGAS', 'UJIAN', 'NILAI', 'MODUL', 'BUKTI', 'KARYA',
  'WAKTU', 'SUNAH', 'WAJIB', 'HALAL', 'HARAM',
];

type LetterMark = 'correct' | 'present' | 'absent';

function evaluateGuess(guess: string, target: string): LetterMark[] {
  const res: LetterMark[] = Array(5).fill('absent');
  const pool = target.split('');
  for (let i = 0; i < 5; i++) {
    if (guess[i] === pool[i]) {
      res[i] = 'correct';
      pool[i] = '*';
    }
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] === 'correct') continue;
    const found = pool.indexOf(guess[i]);
    if (found >= 0) {
      res[i] = 'present';
      pool[found] = '*';
    }
  }
  return res;
}

const KB_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

export const WordGuessGame: React.FC<GameComponentProps> = ({ onFinish, bestScore }) => {
  const [target, setTarget] = useState(
    () => WORDS_5[Math.floor(Math.random() * WORDS_5.length)]
  );
  const [rows, setRows] = useState<string[]>([]);
  const [current, setCurrent] = useState('');
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const keyMarks = useMemo(() => {
    const map: Record<string, LetterMark> = {};
    for (const r of rows) {
      const ev = evaluateGuess(r, target);
      r.split('').forEach((ch, i) => {
        const prev = map[ch];
        if (ev[i] === 'correct') map[ch] = 'correct';
        else if (ev[i] === 'present' && prev !== 'correct') map[ch] = 'present';
        else if (!prev) map[ch] = 'absent';
      });
    }
    return map;
  }, [rows, target]);

  const submitWord = useCallback(() => {
    if (status !== 'playing' || current.length !== 5) return;
    const nextRows = [...rows, current];
    setRows(nextRows);
    setCurrent('');
    if (current === target) {
      const pts = Math.max(100, (7 - nextRows.length) * 150);
      setStatus('won');
      gameSfx.win();
      onFinish(pts, 'high');
    } else if (nextRows.length >= 6) {
      setStatus('lost');
      gameSfx.fail();
    } else {
      gameSfx.click();
    }
  }, [status, current, rows, target, onFinish]);

  const pressKey = useCallback(
    (k: string) => {
      if (status !== 'playing') return;
      if (k === 'ENTER') submitWord();
      else if (k === 'BACK') setCurrent((c) => c.slice(0, -1));
      else if (/^[A-Z]$/.test(k) && current.length < 5) setCurrent((c) => c + k);
    },
    [status, current, submitWord]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') pressKey('ENTER');
      else if (e.key === 'Backspace') pressKey('BACK');
      else if (/^[a-zA-Z]$/.test(e.key)) pressKey(e.key.toUpperCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pressKey]);

  const restart = () => {
    setTarget(WORDS_5[Math.floor(Math.random() * WORDS_5.length)]);
    setRows([]);
    setCurrent('');
    setStatus('playing');
    gameSfx.click();
  };

  return (
    <div className="space-y-4 max-w-md mx-auto">
      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
        <span>Tebak kata 5 huruf (Kampus &amp; PAI)</span>
        <span>Terbaik: {bestScore ?? 0}</span>
      </div>

      <div className="grid gap-1.5 w-[270px] mx-auto">
        {Array.from({ length: 6 }).map((_, rIdx) => {
          const submitted = rows[rIdx];
          const isCurrent = rIdx === rows.length && status === 'playing';
          const marks = submitted ? evaluateGuess(submitted, target) : null;
          return (
            <div key={rIdx} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }).map((_, cIdx) => {
                const ch = submitted ? submitted[cIdx] : isCurrent ? current[cIdx] ?? '' : '';
                const m = marks?.[cIdx];
                const cls =
                  m === 'correct'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : m === 'present'
                      ? 'bg-amber-500 border-amber-500 text-white'
                      : m === 'absent'
                        ? 'bg-slate-500 border-slate-500 text-white'
                        : 'bg-white dark:bg-[#0F1A2E] border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white';
                return (
                  <div
                    key={cIdx}
                    className={`aspect-square rounded-lg border text-xl font-extrabold flex items-center justify-center relative ${cls}`}
                  >
                    {ch}
                    {m && (
                      <span className="absolute bottom-0.5 right-1 text-[8px] opacity-90">
                        {m === 'correct' ? '✓' : m === 'present' ? '?' : '×'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {status !== 'playing' && (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            {status === 'won'
              ? `Tepat! Katanya "${target}" (${rows.length}/6).`
              : `Jawabannya adalah "${target}".`}
          </p>
          <button
            type="button"
            onClick={restart}
            className="px-4 py-1.5 rounded-lg bg-[#D4B04C] text-[#081224] text-xs font-bold"
          >
            Kata Baru
          </button>
        </div>
      )}

      <div className="space-y-1.5 select-none">
        {KB_ROWS.map((row, ri) => (
          <div key={ri} className="flex justify-center gap-1">
            {ri === 2 && (
              <button
                type="button"
                onClick={() => pressKey('ENTER')}
                className="px-2.5 h-10 rounded-md bg-[#0F2342] text-white text-[11px] font-bold"
              >
                OK
              </button>
            )}
            {row.split('').map((k) => {
              const m = keyMarks[k];
              const cls =
                m === 'correct'
                  ? 'bg-emerald-600 text-white'
                  : m === 'present'
                    ? 'bg-amber-500 text-white'
                    : m === 'absent'
                      ? 'bg-slate-400 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100';
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => pressKey(k)}
                  className={`w-7 sm:w-8 h-10 rounded-md text-xs font-bold ${cls}`}
                >
                  {k}
                </button>
              );
            })}
            {ri === 2 && (
              <button
                type="button"
                onClick={() => pressKey('BACK')}
                aria-label="Hapus huruf"
                className="px-2.5 h-10 rounded-md bg-slate-300 dark:bg-slate-700 text-slate-900 dark:text-white flex items-center justify-center"
              >
                <Delete className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

/* =========================================================
   8. HITUNG CEPAT (MATH RUSH 60 DETIK)
   ========================================================= */
function makeMathProblem(level: number): { prompt: string; answer: number; choices: number[] } {
  const ops = ['+', '-', '×'];
  const op = ops[Math.floor(Math.random() * ops.length)];
  const max = Math.min(25, 9 + level * 2);
  let a = Math.floor(Math.random() * max) + 2;
  let b = Math.floor(Math.random() * max) + 2;
  if (op === '-' && b > a) [a, b] = [b, a];
  if (op === '×') {
    a = Math.floor(Math.random() * Math.min(12, 6 + level)) + 2;
    b = Math.floor(Math.random() * 10) + 2;
  }
  const answer = op === '+' ? a + b : op === '-' ? a - b : a * b;
  const set = new Set<number>([answer]);
  while (set.size < 4) {
    const delta = (Math.floor(Math.random() * 7) + 1) * (Math.random() < 0.5 ? -1 : 1);
    const cand = answer + delta;
    if (cand >= 0) set.add(cand);
  }
  const choices = Array.from(set).sort(() => Math.random() - 0.5);
  return { prompt: `${a} ${op} ${b} = ?`, answer, choices };
}

export const MathRushGame: React.FC<GameComponentProps> = ({ onFinish, bestScore }) => {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'over'>('idle');
  const [timeLeft, setTimeLeft] = useState(60);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [problem, setProblem] = useState(() => makeMathProblem(0));

  useEffect(() => {
    if (phase !== 'playing') return;
    if (timeLeft <= 0) {
      setPhase('over');
      gameSfx.win();
      onFinish(score, 'high');
      return;
    }
    const t = window.setTimeout(() => setTimeLeft((v) => v - 1), 1000);
    return () => window.clearTimeout(t);
  }, [phase, timeLeft, score, onFinish]);

  const start = () => {
    setPhase('playing');
    setTimeLeft(60);
    setScore(0);
    setStreak(0);
    setProblem(makeMathProblem(0));
    gameSfx.click();
  };

  const pick = (val: number) => {
    if (phase !== 'playing') return;
    if (val === problem.answer) {
      const ns = streak + 1;
      const pts = 10 + Math.min(20, ns * 2);
      setStreak(ns);
      setScore((s) => s + pts);
      setProblem(makeMathProblem(Math.floor((score + pts) / 60)));
      gameSfx.score();
    } else {
      setStreak(0);
      setTimeLeft((t) => Math.max(0, t - 2));
      setProblem(makeMathProblem(Math.floor(score / 60)));
      gameSfx.fail();
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-5 text-center">
      {phase === 'idle' && (
        <div className="py-6 space-y-3">
          <h3 className="text-xl font-bold text-slate-900 dark:text-white">Hitung Cepat 60 Detik</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Jawab sebanyak mungkin soal matematika dalam 60 detik. Salah mengurangi 2 detik.
          </p>
          <p className="text-xs text-slate-500 tabular-nums">Terbaik: {bestScore ?? 0}</p>
          <button
            type="button"
            onClick={start}
            className="px-6 py-2.5 rounded-lg bg-[#D4B04C] hover:bg-[#c5a13d] text-[#081224] text-sm font-bold"
          >
            Mulai Sprint
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <>
          <div className="flex items-center justify-between text-sm tabular-nums">
            <span className="font-bold text-slate-900 dark:text-white">Skor: {score}</span>
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
              <Flame className="w-4 h-4" /> {streak}x
            </span>
            <span className={`font-bold ${timeLeft <= 10 ? 'text-rose-600' : 'text-slate-700 dark:text-slate-200'}`}>
              {timeLeft}d
            </span>
          </div>
          <div className="py-8 rounded-2xl bg-[#0F2342] text-white text-4xl font-extrabold tabular-nums">
            {problem.prompt}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {problem.choices.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => pick(c)}
                className="py-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-2xl font-bold text-slate-900 dark:text-white tabular-nums transition-colors"
              >
                {c}
              </button>
            ))}
          </div>
        </>
      )}

      {phase === 'over' && (
        <div className="py-6 space-y-3">
          <Sparkles className="w-10 h-10 text-[#D4B04C] mx-auto" />
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Waktu Habis!</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
            Skor akhir: <strong>{score}</strong> · Terbaik: {Math.max(bestScore ?? 0, score)}
          </p>
          <button
            type="button"
            onClick={start}
            className="px-6 py-2.5 rounded-lg bg-[#0F2342] text-white text-sm font-bold"
          >
            Main Lagi
          </button>
        </div>
      )}
    </div>
  );
};

/* =========================================================
   9. TANGKAP BINTANG (REFLEX CATCH CANVAS)
   ========================================================= */
export const CatchStarGame: React.FC<GameComponentProps> = ({ onFinish, bestScore }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const stateRef = useRef({
    basketX: 160,
    items: [] as { x: number; y: number; speed: number; kind: 'star' | 'gem' | 'bomb' }[],
    spawnTimer: 0,
    score: 0,
    lives: 3,
    keys: { left: false, right: false },
  });

  const start = () => {
    stateRef.current = {
      basketX: 160,
      items: [],
      spawnTimer: 0,
      score: 0,
      lives: 3,
      keys: { left: false, right: false },
    };
    setScore(0);
    setLives(3);
    setPhase('playing');
    gameSfx.click();
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') stateRef.current.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd') stateRef.current.keys.right = true;
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') stateRef.current.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd') stateRef.current.keys.right = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    let raf = 0;
    let last = performance.now();
    const W = 320;
    const H = 360;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;

      if (st.keys.left) st.basketX -= 260 * dt;
      if (st.keys.right) st.basketX += 260 * dt;
      st.basketX = Math.max(28, Math.min(W - 28, st.basketX));

      st.spawnTimer -= dt;
      if (st.spawnTimer <= 0) {
        const r = Math.random();
        const kind = r < 0.25 ? 'bomb' : r < 0.4 ? 'gem' : 'star';
        st.items.push({
          x: 20 + Math.random() * (W - 40),
          y: -14,
          speed: 110 + Math.min(140, st.score * 0.6) + Math.random() * 40,
          kind,
        });
        st.spawnTimer = Math.max(0.38, 0.85 - st.score * 0.002);
      }

      const nextItems: typeof st.items = [];
      let ended = false;
      for (const it of st.items) {
        it.y += it.speed * dt;
        const caught =
          it.y >= H - 46 && it.y <= H - 16 && Math.abs(it.x - st.basketX) <= 34;
        if (caught) {
          if (it.kind === 'bomb') {
            st.lives -= 1;
            setLives(st.lives);
            gameSfx.fail();
            if (st.lives <= 0) ended = true;
          } else {
            st.score += it.kind === 'gem' ? 25 : 10;
            setScore(st.score);
            gameSfx.score();
          }
          continue;
        }
        if (it.y > H + 20) continue;
        nextItems.push(it);
      }
      st.items = nextItems;

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0B1B34';
        ctx.fillRect(0, 0, W, H);

        // Basket
        ctx.fillStyle = '#D4B04C';
        ctx.beginPath();
        ctx.roundRect(st.basketX - 28, H - 36, 56, 16, 6);
        ctx.fill();

        for (const it of st.items) {
          ctx.beginPath();
          if (it.kind === 'bomb') {
            ctx.fillStyle = '#EF4444';
            ctx.arc(it.x, it.y, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 12px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('×', it.x, it.y);
          } else if (it.kind === 'gem') {
            ctx.fillStyle = '#34D399';
            ctx.moveTo(it.x, it.y - 12);
            ctx.lineTo(it.x + 10, it.y);
            ctx.lineTo(it.x, it.y + 12);
            ctx.lineTo(it.x - 10, it.y);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = '#FBBF24';
            ctx.arc(it.x, it.y, 10, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      if (ended) {
        setPhase('over');
        onFinish(st.score, 'high');
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [phase, onFinish]);

  const movePointer = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((clientX - rect.left) / rect.width) * 320;
    stateRef.current.basketX = Math.max(28, Math.min(292, x));
  };

  return (
    <div className="space-y-3 max-w-[340px] mx-auto">
      <div className="flex items-center justify-between text-sm tabular-nums">
        <span className="font-bold text-slate-900 dark:text-white">Skor: {score}</span>
        <span className="text-rose-500 font-bold">Nyawa: {'♥'.repeat(Math.max(0, lives))}</span>
        <span className="text-xs text-slate-500">Terbaik: {Math.max(bestScore ?? 0, score)}</span>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-slate-700">
        <canvas
          ref={canvasRef}
          width={320}
          height={360}
          onMouseMove={(e) => movePointer(e.clientX)}
          onTouchMove={(e) => movePointer(e.touches[0].clientX)}
          className="w-full h-auto block touch-none bg-[#0B1B34]"
        />
        {phase !== 'playing' && (
          <div className="absolute inset-0 bg-[#081224]/82 flex flex-col items-center justify-center p-5 text-center gap-3">
            <h3 className="text-xl font-bold text-white">
              {phase === 'over' ? 'Game Over' : 'Tangkap Bintang'}
            </h3>
            <p className="text-xs text-slate-200 max-w-[230px]">
              {phase === 'over'
                ? `Skor akhir: ${score}. Hindari bola merah (×).`
                : 'Geser keranjang (sentuh atau panah kiri/kanan). Tangkap emas (+10) & permata (+25), hindari merah (×).'}
            </p>
            <button
              type="button"
              onClick={start}
              className="px-5 py-2.5 rounded-lg bg-[#D4B04C] text-[#081224] text-sm font-bold"
            >
              {phase === 'over' ? 'Main Lagi' : 'Mulai Main'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* =========================================================
   10. POLA WARNA (SIMON SEQUENCE)
   ========================================================= */
const SIMON_PADS = [
  { id: 0, label: 'Emas', freq: 329.63, Icon: Sun, base: 'bg-amber-500', lit: 'bg-amber-200 scale-95 ring-4 ring-amber-300' },
  { id: 1, label: 'Hijau', freq: 440, Icon: Star, base: 'bg-emerald-600', lit: 'bg-emerald-300 scale-95 ring-4 ring-emerald-300' },
  { id: 2, label: 'Biru', freq: 523.25, Icon: Moon, base: 'bg-sky-600', lit: 'bg-sky-300 scale-95 ring-4 ring-sky-300' },
  { id: 3, label: 'Merah', freq: 659.25, Icon: Bell, base: 'bg-rose-600', lit: 'bg-rose-300 scale-95 ring-4 ring-rose-300' },
];

export const SimonGame: React.FC<GameComponentProps> = ({ onFinish, bestScore }) => {
  const [phase, setPhase] = useState<'idle' | 'showing' | 'input' | 'over'>('idle');
  const [seq, setSeq] = useState<number[]>([]);
  const [inputIdx, setInputIdx] = useState(0);
  const [activePad, setActivePad] = useState<number | null>(null);
  const timeoutsRef = useRef<number[]>([]);

  const clearTimers = () => {
    timeoutsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutsRef.current = [];
  };

  useEffect(() => clearTimers, []);

  const flashSequence = (sequence: number[]) => {
    clearTimers();
    setPhase('showing');
    sequence.forEach((padId, i) => {
      const t1 = window.setTimeout(() => {
        setActivePad(padId);
        playTone(SIMON_PADS[padId].freq, 0.22, 'triangle', 0.08);
      }, 450 + i * 580);
      const t2 = window.setTimeout(() => setActivePad(null), 450 + i * 580 + 340);
      timeoutsRef.current.push(t1, t2);
    });
    const doneT = window.setTimeout(() => {
      setInputIdx(0);
      setPhase('input');
    }, 450 + sequence.length * 580 + 120);
    timeoutsRef.current.push(doneT);
  };

  const start = () => {
    const first = [Math.floor(Math.random() * 4)];
    setSeq(first);
    flashSequence(first);
  };

  const tapPad = (padId: number) => {
    if (phase !== 'input') return;
    setActivePad(padId);
    playTone(SIMON_PADS[padId].freq, 0.16, 'triangle', 0.08);
    const t = window.setTimeout(() => setActivePad(null), 180);
    timeoutsRef.current.push(t);

    if (padId !== seq[inputIdx]) {
      setPhase('over');
      gameSfx.fail();
      onFinish(Math.max(0, seq.length - 1), 'high');
      return;
    }

    if (inputIdx + 1 >= seq.length) {
      const nextSeq = [...seq, Math.floor(Math.random() * 4)];
      setSeq(nextSeq);
      const nt = window.setTimeout(() => flashSequence(nextSeq), 450);
      timeoutsRef.current.push(nt);
    } else {
      setInputIdx((v) => v + 1);
    }
  };

  const level = Math.max(0, seq.length - (phase === 'over' ? 1 : 0));

  return (
    <div className="max-w-[340px] mx-auto space-y-4 text-center">
      <div className="flex items-center justify-between text-sm tabular-nums">
        <span className="font-bold text-slate-900 dark:text-white">Level: {level}</span>
        <span className="text-slate-600 dark:text-slate-300">
          Terbaik: {Math.max(bestScore ?? 0, level)}
        </span>
      </div>

      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
        {phase === 'idle'
          ? 'Ikuti urutan tombol yang menyala & berbunyi.'
          : phase === 'showing'
            ? 'Perhatikan urutan...'
            : phase === 'input'
              ? `Giliranmu! (${inputIdx}/${seq.length})`
              : `Salah urutan! Kamu bertahan sampai level ${level}.`}
      </p>

      <div className="grid grid-cols-2 gap-3">
        {SIMON_PADS.map((p) => {
          const Icon = p.Icon;
          const lit = activePad === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => tapPad(p.id)}
              disabled={phase !== 'input'}
              className={`aspect-square rounded-2xl text-white flex flex-col items-center justify-center gap-2 transition-all duration-150 ${
                lit ? p.lit : p.base
              } ${phase === 'input' ? 'hover:opacity-95 cursor-pointer' : 'opacity-90'}`}
            >
              <Icon className="w-8 h-8" />
              <span className="text-xs font-bold">{p.label}</span>
            </button>
          );
        })}
      </div>

      {(phase === 'idle' || phase === 'over') && (
        <button
          type="button"
          onClick={start}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-bold"
        >
          <RotateCcw className="w-4 h-4" />
          {phase === 'over' ? 'Ulangi Permainan' : 'Mulai Pola'}
        </button>
      )}
    </div>
  );
};
