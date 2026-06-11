# KaTrainer — Architecture

A technical tour of how KaTrainer is built. The full source is private; this
document describes the design so the engineering can be evaluated without it.

## 1. Design philosophy

Three rules drove every choice:

1. **No framework.** The frontend is vanilla TypeScript. Zero runtime
   dependencies means a small bundle, no supply-chain surface, and code that
   can be audited line by line.
2. **Right-sized infrastructure.** A learning app with thousands — not
   millions — of users doesn't need Kubernetes or a database cluster. One VPS,
   nginx, a Node process and flat JSON files are simpler to operate, back up
   and reason about.
3. **Pure logic stays pure.** Anything that can be expressed without the DOM
   (quiz selection, scoring, pool building) lives in side-effect-free modules
   that take data in and return data out. UI modules orchestrate; engines
   compute.

## 2. Stack

| Layer | Technology | Rationale |
|---|---|---|
| Frontend | Vanilla TS + HTML + CSS | Zero runtime deps, fully auditable |
| Build | Vite + custom plugins | MPA generation, i18n injection, SW stamping |
| API | Node.js + Express 5 | Minimal overhead for a small CRUD surface |
| Persistence | Flat JSON files | Simpler and sufficient at this scale |
| Proxy / TLS | nginx + Let's Encrypt | Static serving, security headers, HSTS |
| Process manager | PM2 | Auto-restart, log management |
| Deploy | `rsync` over SSH | Build locally, sync atomically — no Docker |

## 3. High-level data flow

```
┌────────────────────────────────────────────────────────┐
│                     USER'S BROWSER                     │
│                                                        │
│   index.html ──► src/main.ts ──► feature modules       │
│        (markup)      (wiring)      (lazy-loaded)       │
│                          │                             │
│                          ▼                             │
│                    localStorage                        │
│        (per-card stats, preferences, cache)            │
└──────────────────────────┬─────────────────────────────┘
                           │ HTTPS · httpOnly cookies
                           ▼
┌────────────────────────────────────────────────────────┐
│                          VPS                           │
│                                                        │
│   nginx ──► static files (Vite build output)           │
│     │                                                  │
│     └─────► Node API (Express) ──► JSON persistence    │
└────────────────────────────────────────────────────────┘
```

The app is fully usable offline-first for anonymous users: study progress and
adaptive-quiz statistics live in `localStorage`. Creating a (free) account adds
server-side sync — the server is always the source of truth and overwrites any
locally tampered state on the next sync cycle.

## 4. Frontend module layout

~10k lines of TypeScript organized by responsibility:

```
src/
  core/      API helper + canonical domain types
  data/      static kana/kanji/vocabulary/quiz data (pure data, no logic)
  engine/    pure quiz logic — no DOM, no storage, no globals
  storage/   localStorage helpers (stats, difficult cards, daily counters)
  modules/   feature modules: flashcards, quiz UI, tables, write mode,
             auth, profile, admin, i18n, speech, navigation, tutorial
  utils/     shared helpers (shuffle, lazy CSS, modal accessibility)
```

Key patterns:

- **Engine/UI split.** `engine/quiz.engine.ts` exports pure functions
  (`getCardWeight`, `buildSessionPool`, `pickWeightedCard`,
  `createQuizQuestion`). The quiz UI controller calls them with explicit data
  and renders the result. The engine can be unit-tested without a browser.
- **Lazy everything.** Heavy features (kanji popup, print sheets, admin
  panels) are dynamic `import()`s resolved on first use. Stroke-order SVGs are
  fetched on first card flip and promise-cached. Non-critical CSS loads on
  idle.
- **Data as code.** All kana tables, kanji entries and vocabulary are typed
  TypeScript data modules — no JSON fetching, no CMS, tree-shaken and
  versioned with the code.

## 5. Adaptive quiz engine

Each card accumulates statistics locally: correct/incorrect counts, recent
response times, streaks. From these the engine computes a weight in
`[0.05, 1.0]` — error rate dominates, response time refines, streaks discount —
and uses weighted-random selection with an anti-repeat penalty so the same
card never appears twice in a row.

Sessions are assembled from three buckets: roughly **70% new** cards, **20%
recent mistakes** (ordered hardest-first) and **10% mastered** cards for
reinforcement, with deficits backfilled between buckets when one runs short.

The full implementation is published in
[`../code-highlights/adaptive-quiz-engine.ts`](../code-highlights/adaptive-quiz-engine.ts).

## 6. Internationalization — build-time MPA

Spanish, English and Italian are **separate static page trees** (`/`, `/en/`,
`/it/`), generated at build time from a single source of truth:

1. A script splits the master translation module into one dictionary per
   language.
2. A build step generates the localized HTML for each language tree, with
   `hreflang` alternates and localized SEO metadata baked in.
3. A custom Vite plugin injects each page's dictionary inline as
   `window.__I18N__`, so translations are available synchronously before any
   module executes — no flash of untranslated content, no runtime language
   pack downloads.

`<html lang>` is the single runtime source of truth; the i18n module simply
reads `data-i18n` attributes and applies the inlined dictionary.

## 7. Security

- **Passwords** hashed with bcrypt; sessions via httpOnly cookies (no tokens
  in `localStorage`).
- **Rate limiting** on the API, with login retry throttling mirrored
  client-side.
- **Anti-enumeration**: register/login/recovery answer identically for
  existing and non-existing accounts.
- **Constant-time comparison** for legacy credential checks.
- **nginx hardening**: HSTS, security headers, TLS via Let's Encrypt.
- **Client trust model**: anything premium-related stored client-side is
  cosmetic; the server re-validates on every sync, so tampering with
  `localStorage` buys nothing.
- The production JS bundle is **obfuscated** on top of minification.

## 8. Build & deploy pipeline

```
npm run verify     →  typecheck (tsc --noEmit) + server syntax check + build
npm run build      →  prebuild: split i18n dicts + generate MPA trees
                      vite build (terser minify)
                      postbuild: obfuscate dist (skipped in CI)
rsync over SSH     →  atomic sync of dist/ to the VPS
```

CI runs the same verify pipeline on every push to catch type or build
regressions; obfuscation only runs on real production builds.

## 9. Things I'd do differently at scale

Honest limitations of the current design, and the planned exits:

- **Flat JSON persistence** is single-writer. At ~10k+ users the natural step
  is SQLite (same operational simplicity, real transactions).
- **Session storage in files** would move to Redis if horizontal scaling were
  ever needed.
- **Stroke SVGs from a CDN** could be self-hosted and subset to eliminate the
  third-party dependency.
