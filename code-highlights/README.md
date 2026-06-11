# Code highlights

Hand-picked modules from the private KaTrainer codebase, published under the
[MIT license](LICENSE) so anyone can read, reuse or adapt them. Each file is
self-contained — copy it into your project and it works.

| File | What it does | Dependencies |
|---|---|---|
| [`adaptive-quiz-engine.ts`](adaptive-quiz-engine.ts) | Adaptive-difficulty quiz core: per-card weighting from error rate + response time + streaks, 70/20/10 session pools, weighted-random selection with anti-repeat, distractor generation. | None — pure TypeScript |
| [`modal-a11y.ts`](modal-a11y.ts) | WCAG focus management for custom `role="dialog"` modals: focus trap, Esc handling, focus restore to the opener. The comments document *why* (Safari `inert` support, CSS-hidden focusables). | DOM only |
| [`japanese-speech.ts`](japanese-speech.ts) | Web Speech API wrapper for Japanese: finds and caches the best `ja-JP` voice across macOS / iOS / Windows / Android, degrades gracefully when none exists, plus a ready-made audio button factory. | DOM only |

## Why these three

They show three different kinds of engineering care:

- **The quiz engine** is the algorithmic heart of the app — and it's a pure
  function library. No DOM, no storage, no globals: testable in isolation and
  portable to any flashcard project.
- **The modal helpers** are the unglamorous accessibility work most side
  projects skip: keyboard users stay trapped inside open dialogs and land back
  where they were when the dialog closes.
- **The speech module** deals with the messy reality of browser APIs: voice
  lists that load asynchronously, platform-specific voice names, and browsers
  with no Japanese voice at all.

## Usage example — adaptive quiz engine

```ts
import { buildSessionPool, createQuizQuestion, type StoredStatsMap } from './adaptive-quiz-engine';

const cards = [
  { kana: 'あ', reading: 'a' },
  { kana: 'い', reading: 'i' },
  { kana: 'う', reading: 'u' },
  // ...your full deck
];

// stats come from wherever you persist them (localStorage, DB, ...)
const stats: StoredStatsMap = JSON.parse(localStorage.getItem('cardStats') ?? '{}');

const session = buildSessionPool(cards, stats, 20);
const { correct, options } = createQuizQuestion(session, stats, null, 4);
// render `correct.kana` as the prompt and `options` as the answer buttons
```
