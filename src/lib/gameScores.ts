export interface GameScoreRecord {
  best: number;
  plays: number;
  lastPlayed: number;
}

export type GameScoresMap = Record<string, GameScoreRecord>;

const SCORES_KEY = 'stai_minigame_scores_v1';

export function loadGameScores(): GameScoresMap {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as GameScoresMap;
  } catch {
    return {};
  }
}

export function saveGameScore(
  gameId: string,
  score: number,
  mode: 'high' | 'low' = 'high'
): GameScoresMap {
  const map = loadGameScores();
  const prev = map[gameId];
  const isBetter =
    !prev || prev.plays === 0
      ? true
      : mode === 'high'
        ? score > prev.best
        : score < prev.best;

  map[gameId] = {
    best: isBetter ? score : prev.best,
    plays: (prev?.plays ?? 0) + 1,
    lastPlayed: Date.now(),
  };

  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
  return map;
}
