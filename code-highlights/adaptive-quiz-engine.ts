// adaptive-quiz-engine.ts — the adaptive-difficulty core of KaTrainer's quiz.
//
// Extracted from the private KaTrainer codebase and published under MIT.
// Self-contained: pure logic, no DOM, no storage, no globals. Feed it your
// own cards and stats and it will pick what to ask next.
//
// How it adapts:
//   · every card accumulates stats (correct/incorrect, response times, streak)
//   · getCardWeight() turns those into a weight in [0.05, 1.0]
//   · pickWeightedCard() does weighted-random selection with an anti-repeat
//     penalty, so struggling cards appear more often
//   · buildSessionPool() assembles sessions as ~70% new / 20% recent mistakes
//     / 10% mastered, backfilling between buckets when one runs short.

// ── Types ──────────────────────────────────────────────────────────────────

/** A quiz card: a prompt and its expected answer. */
export interface QuizCard {
  kana: string;     // the prompt (character, word, meaning — whatever you quiz on)
  reading: string;  // the expected answer
}

/** Per-card statistics accumulated while the user plays. */
export interface CardStats {
  correct: number;
  incorrect: number;
  times: number[];        // recent response times in ms
  hoveredCorrect: number; // times the user needed the hint/hover help
  streak: number;         // current correct streak
}

export type StoredStatsMap = Record<string, Partial<CardStats>>;

// ── Internal helpers ───────────────────────────────────────────────────────

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ── Adaptive difficulty ────────────────────────────────────────────────────

/**
 * Returns a weight in [0.05, 1.0] for a card.
 * High weight → card appears more often (needs more practice).
 * Low weight → card is well-mastered (shown less frequently).
 *
 * Error rate dominates (60%), response time refines (40%), hint usage adds a
 * penalty and streaks add a discount. Cards failed 5+ times short-circuit to
 * their raw error rate so chronic problems stay on top.
 */
export function getCardWeight(stats: Partial<CardStats> | undefined): number {
  if (!stats) return 1.0;

  const { incorrect = 0, correct = 0 } = stats;
  const total = correct + incorrect;
  if (total === 0) return 1.0;

  const errorRate  = incorrect / total;
  const errorScore = 1 - errorRate;

  if (incorrect >= 5) return Math.max(0.05, errorRate);

  let timeScore = 0.5;
  if (stats.times && stats.times.length > 0) {
    const recent = stats.times.slice(-8);
    const avgMs  = recent.reduce((a, b) => a + b, 0) / recent.length;
    // 3s or faster → 1.0, 12s or slower → 0.0
    timeScore    = Math.max(0, Math.min(1, 1 - (avgMs - 3000) / 9000));
  }

  const hoverPenalty = Math.min(0.25, (stats.hoveredCorrect || 0) * 0.08);
  const streakBonus  = Math.min(0.15, (stats.streak || 0) * 0.05);
  const combined     = errorScore * 0.6 + timeScore * 0.4 - hoverPenalty + streakBonus;

  return Math.max(0.05, 1 - Math.max(0, Math.min(1, combined)));
}

/**
 * Builds a session of N cards from the full pool, mixing ~70% new / ~20% wrong
 * / ~10% already-mastered, backfilling from other buckets when one runs short.
 * Wrong/mastered buckets are ordered hardest-first; new cards are shuffled.
 */
export function buildSessionPool(fullPool: QuizCard[], stats: StoredStatsMap, N: number): QuizCard[] {
  N = Math.min(N, fullPool.length);
  if (N < 2) return shuffle(fullPool).slice(0, N);

  const bucketNew: QuizCard[] = [];
  const bucketWrong: QuizCard[] = [];
  const bucketRight: QuizCard[] = [];

  for (const card of fullPool) {
    const s = stats[card.kana];
    if (!s || (s.correct || 0) + (s.incorrect || 0) === 0) {
      bucketNew.push(card);
    } else {
      const c = s.correct  || 0;
      const e = s.incorrect || 0;
      if (c >= 2 && c > e) {
        bucketRight.push(card);
      } else {
        bucketWrong.push(card);
      }
    }
  }

  const wantNew   = Math.round(N * 0.70);
  const wantWrong = Math.round(N * 0.20);
  const wantRight = N - wantNew - wantWrong;

  let takeNew   = Math.min(wantNew,   bucketNew.length);
  let takeWrong = Math.min(wantWrong, bucketWrong.length);
  let takeRight = Math.min(wantRight, bucketRight.length);

  let deficit = N - takeNew - takeWrong - takeRight;
  if (deficit > 0) {
    const extraWrong = Math.min(deficit, bucketWrong.length - takeWrong);
    takeWrong += extraWrong;
    deficit   -= extraWrong;
  }
  if (deficit > 0) {
    const extraNew = Math.min(deficit, bucketNew.length - takeNew);
    takeNew += extraNew;
    deficit -= extraNew;
  }
  if (deficit > 0) {
    takeRight += Math.min(deficit, bucketRight.length - takeRight);
  }

  const byDifficulty = (arr: QuizCard[]): QuizCard[] =>
    arr.slice().sort((a, b) => {
      const wa = stats[a.kana] ? getCardWeight(stats[a.kana]) : 0.5;
      const wb = stats[b.kana] ? getCardWeight(stats[b.kana]) : 0.5;
      return wb - wa;
    });

  const orderedWrong = byDifficulty(bucketWrong).slice(0, takeWrong);
  const orderedNew   = shuffle(bucketNew).slice(0, takeNew);
  const orderedRight = byDifficulty(bucketRight).slice(0, takeRight);

  return orderedWrong.concat(orderedNew).concat(orderedRight);
}

// ── Question selection ─────────────────────────────────────────────────────

/**
 * Picks one card from the pool using weighted-random selection.
 * Cards with higher error rates get higher weights (shown more often).
 * The last-seen card gets a ×0.15 penalty to prevent back-to-back repeats.
 */
export function pickWeightedCard(
  pool: QuizCard[],
  cardStats: StoredStatsMap,
  lastKana: string | null,
): QuizCard {
  const weights = pool.map(card => {
    const w = getCardWeight(cardStats[card.kana]);
    return card.kana === lastKana ? w * 0.15 : w;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/**
 * Generates multiple-choice options for one question.
 * Returns `optionCount` shuffled strings: 1 correct + N-1 unique distractors
 * drawn from the same pool, so wrong answers stay plausible.
 */
export function buildQuizOptions(
  correctCard: QuizCard,
  pool: QuizCard[],
  optionCount: number,
  key: keyof QuizCard = 'reading',
): string[] {
  const correctValue = correctCard[key];

  const distractors = shuffle(pool)
    .map(c => c[key])
    .filter((v, i, arr) => v !== correctValue && arr.indexOf(v) === i)
    .slice(0, Math.max(0, optionCount - 1));

  return shuffle([correctValue, ...distractors]);
}

/**
 * Full question factory: picks a card + builds its options in one call.
 * This is the function a quiz UI calls — it delegates all decisions here.
 */
export function createQuizQuestion(
  pool: QuizCard[],
  cardStats: StoredStatsMap,
  lastKana: string | null,
  optionCount: number,
): { correct: QuizCard; options: string[] } {
  const correct = pickWeightedCard(pool, cardStats, lastKana);
  const options = buildQuizOptions(correct, pool, optionCount);
  return { correct, options };
}
