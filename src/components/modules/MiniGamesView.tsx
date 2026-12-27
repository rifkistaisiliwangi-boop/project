import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Calculator,
  Gamepad2,
  Grid3X3,
  Hash,
  Layers,
  Palette,
  Sparkles,
  Trophy,
  Type,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { isGameSoundMuted, setGameSoundMuted } from '../../lib/gameAudio';
import { loadGameScores, saveGameScore, type GameScoresMap } from '../../lib/gameScores';
import {
  Game2048,
  MemoryMatchGame,
  NumberGuessGame,
  SnakeGame,
  TicTacToeGame,
  type GameComponentProps,
} from './games/ArcadeGamesPart1';
import {
  CatchStarGame,
  MathRushGame,
  SimonGame,
  TriviaQuizGame,
  WordGuessGame,
} from './games/ArcadeGamesPart2';

type GameCategory = 'semua' | 'aksi' | 'puzzle' | 'klasik' | 'edukasi';

interface GameMeta {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<GameCategory, 'semua'>;
  categoryLabel: string;
  controlHint: string;
  Icon: React.FC<{ className?: string }>;
  accent: string;
  Component: React.FC<GameComponentProps>;
}

const GAMES: GameMeta[] = [
  {
    id: 'ular',
    title: 'Ular Kampus',
    subtitle: 'Kumpulkan buah merah & bintang emas tanpa menabrak dinding.',
    category: 'aksi',
    categoryLabel: 'Aksi',
    controlHint: 'Swipe / Panah',
    Icon: Gamepad2,
    accent: 'bg-emerald-600 text-white',
    Component: SnakeGame,
  },
  {
    id: 'tictactoe',
    title: 'Tic-Tac-Toe AI',
    subtitle: 'Duel klasik 3×3 lawan Bot Mudah, Bot Sulit, atau 2 Pemain.',
    category: 'klasik',
    categoryLabel: 'Klasik',
    controlHint: 'Ketuk Kotak',
    Icon: Grid3X3,
    accent: 'bg-[#0F2342] text-[#D4B04C]',
    Component: TicTacToeGame,
  },
  {
    id: 'memori',
    title: 'Memori Kartu',
    subtitle: 'Cari 8 pasangan ikon kampus dengan langkah & waktu tercepat.',
    category: 'puzzle',
    categoryLabel: 'Otak & Puzzle',
    controlHint: 'Ketuk Kartu',
    Icon: Layers,
    accent: 'bg-sky-600 text-white',
    Component: MemoryMatchGame,
  },
  {
    id: 'g2048',
    title: '2048 Kampus',
    subtitle: 'Geser dan gabungkan ubin angka hingga mencapai 2048.',
    category: 'puzzle',
    categoryLabel: 'Otak & Puzzle',
    controlHint: 'Swipe / Panah',
    Icon: Zap,
    accent: 'bg-amber-600 text-white',
    Component: Game2048,
  },
  {
    id: 'tebak_angka',
    title: 'Tebak Angka',
    subtitle: 'Tebak angka rahasia menggunakan petunjuk rentang & logika.',
    category: 'klasik',
    categoryLabel: 'Klasik',
    controlHint: 'Ketik Angka',
    Icon: Hash,
    accent: 'bg-indigo-600 text-white',
    Component: NumberGuessGame,
  },
  {
    id: 'kuis_pai',
    title: 'Kuis PAI & Umum',
    subtitle: 'Uji wawasan keislaman & pengetahuan umum dengan timer 15 detik.',
    category: 'edukasi',
    categoryLabel: 'Edukasi',
    controlHint: 'Pilihan Ganda',
    Icon: Brain,
    accent: 'bg-teal-600 text-white',
    Component: TriviaQuizGame,
  },
  {
    id: 'tebak_kata',
    title: 'Tebak Kata',
    subtitle: 'Susun kata 5 huruf bertema kampus & PAI dalam 6 percobaan.',
    category: 'edukasi',
    categoryLabel: 'Edukasi',
    controlHint: 'Keyboard Huruf',
    Icon: Type,
    accent: 'bg-rose-600 text-white',
    Component: WordGuessGame,
  },
  {
    id: 'hitung_cepat',
    title: 'Hitung Cepat',
    subtitle: 'Sprint berhitung 60 detik untuk melatih kecepatan & fokus.',
    category: 'edukasi',
    categoryLabel: 'Edukasi',
    controlHint: 'Ketuk Jawaban',
    Icon: Calculator,
    accent: 'bg-orange-600 text-white',
    Component: MathRushGame,
  },
  {
    id: 'tangkap_bintang',
    title: 'Tangkap Bintang',
    subtitle: 'Tangkap bintang emas & permata, hindari bola merah.',
    category: 'aksi',
    categoryLabel: 'Aksi',
    controlHint: 'Geser Keranjang',
    Icon: Sparkles,
    accent: 'bg-[#B8922E] text-[#081224]',
    Component: CatchStarGame,
  },
  {
    id: 'pola_warna',
    title: 'Pola Warna',
    subtitle: 'Hafalkan urutan nada & warna yang makin panjang setiap level.',
    category: 'puzzle',
    categoryLabel: 'Otak & Puzzle',
    controlHint: 'Ketuk Urutan',
    Icon: Palette,
    accent: 'bg-cyan-700 text-white',
    Component: SimonGame,
  },
];

const CATEGORIES: { id: GameCategory; label: string }[] = [
  { id: 'semua', label: 'Semua (10)' },
  { id: 'aksi', label: 'Aksi' },
  { id: 'puzzle', label: 'Otak & Puzzle' },
  { id: 'klasik', label: 'Klasik' },
  { id: 'edukasi', label: 'Edukasi' },
];

export const MiniGamesView: React.FC = () => {
  const [scores, setScores] = useState<GameScoresMap>(() => loadGameScores());
  const [muted, setMuted] = useState<boolean>(() => isGameSoundMuted());
  const [category, setCategory] = useState<GameCategory>('semua');
  const [activeId, setActiveId] = useState<string | null>(null);

  const activeGame = useMemo(
    () => GAMES.find((g) => g.id === activeId) ?? null,
    [activeId]
  );

  const filteredGames = useMemo(
    () =>
      category === 'semua'
        ? GAMES
        : GAMES.filter((g) => g.category === category),
    [category]
  );

  const totalPlays = useMemo(
    () => Object.values(scores).reduce((acc, s) => acc + (s?.plays ?? 0), 0),
    [scores]
  );

  const playedCount = useMemo(
    () => GAMES.filter((g) => (scores[g.id]?.plays ?? 0) > 0).length,
    [scores]
  );

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setGameSoundMuted(next);
  };

  const handleFinish = (gameId: string, score: number, mode: 'high' | 'low' = 'high') => {
    setScores(saveGameScore(gameId, score, mode));
  };

  if (activeGame) {
    const ActiveComponent = activeGame.Component;
    const Icon = activeGame.Icon;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveId(null)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Daftar Game
            </button>
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${activeGame.accent}`}>
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {activeGame.title}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeGame.categoryLabel} · {activeGame.controlHint}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            {muted ? 'Suara Mati' : 'Suara Aktif'}
          </button>
        </div>

        <section className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 shadow-sm">
          <ActiveComponent
            bestScore={scores[activeGame.id]?.best}
            onFinish={(s, m) => handleFinish(activeGame.id, s, m)}
          />
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-[#9F7C1F] dark:text-[#D4B04C]">
            Hiburan &amp; Asah Otak Mahasiswa
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5 tracking-tight">
            Mini Game Kampus
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            10 game ringan siap dimainkan kapan saja saat jeda kuliah, bisa dimainkan offline di HP &amp; laptop.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right tabular-nums">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {playedCount}/10 game dicoba · {totalPlays}× main
            </p>
          </div>
          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            {muted ? 'Suara Mati' : 'Suara Aktif'}
          </button>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/70 overflow-x-auto">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategory(c.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              category === c.id
                ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* 10 Games Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredGames.map((game) => {
          const Icon = game.Icon;
          const rec = scores[game.id];
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => setActiveId(game.id)}
              className="group text-left p-4 rounded-2xl bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 hover:border-[#D4B04C] dark:hover:border-[#D4B04C] transition-colors flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${game.accent}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {game.categoryLabel}
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-[#0F2342] dark:group-hover:text-[#D4B04C] transition-colors">
                    {game.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {game.subtitle}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs tabular-nums">
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <Trophy className="w-3.5 h-3.5 text-[#D4B04C]" />
                  {rec && rec.plays > 0 ? `Terbaik ${rec.best}` : 'Belum ada skor'}
                </span>
                <span className="font-bold text-[#0F2342] dark:text-[#D4B04C] whitespace-nowrap">
                  Mainkan →
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
