<div align="center">

# 力trainer — KaTrainer

**A free, trilingual web app for learning Japanese: Hiragana, Katakana and the 103 JLPT N5 kanji.**

Flashcards with stroke order · adaptive quizzes · writing practice · native speech synthesis

[**▶ Try it live**](https://katrainer.sekaibuilder.com/) · [English](https://katrainer.sekaibuilder.com/en/) · [Español](https://katrainer.sekaibuilder.com/) · [Italiano](https://katrainer.sekaibuilder.com/it/)

![Vanilla TypeScript](https://img.shields.io/badge/frontend-vanilla%20TypeScript-3178C6?logo=typescript&logoColor=white)
![Zero runtime dependencies](https://img.shields.io/badge/runtime%20deps-zero-success)
![Vite](https://img.shields.io/badge/build-Vite-646CFF?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/API-Express%205-000000?logo=express&logoColor=white)
![i18n](https://img.shields.io/badge/languages-ES%20·%20EN%20·%20IT-blueviolet)

</div>

---

> **About this repository.** KaTrainer is a personal product whose full source code is private.
> This repo is its public engineering showcase: real screen captures, the architecture write-up,
> and a few hand-picked modules released under MIT in [`code-highlights/`](code-highlights/).

---

## ✨ What it does

### Flashcards with colored stroke order

Every kana card flips in 3D: a clean character on the front; numbered, color-coded
stroke order plus romaji pronunciation on the back. Cards can be shuffled, reordered
by drag & drop, and marked as *difficult* to build a personal review deck.

<p align="center"><img src="assets/flashcards-flip.gif" width="720" alt="Flashcards flipping in 3D, revealing colored stroke order"></p>

### Kanji stroke-order explorer

Tap any kanji to open its card: stroke-by-stroke drawing order (rendered from
[KanjiVG](https://kanjivg.tagaini.net/) path data), kun'yomi / on'yomi readings,
localized meaning and real vocabulary that uses the character.

<p align="center"><img src="assets/kanji-stroke-order.gif" width="520" alt="Kanji 間 drawn stroke by stroke with readings and vocabulary"></p>

### Organized study tables

All 103 JLPT N5 kanji grouped by topic — numbers & money, time, people, places —
with readings, radicals, meanings and one-tap Japanese audio for every row.

<p align="center"><img src="assets/kanji-table.gif" width="640" alt="Scrolling through the organized kanji N5 table"></p>

### Adaptive quizzes

The quiz engine tracks per-card accuracy, response time and streaks, then weights
question selection so the characters you struggle with show up more often. Sessions
mix ~70% new material, ~20% recent mistakes and ~10% mastered cards for spaced
reinforcement.

<p align="center"><img src="assets/adaptive-quiz.gif" width="720" alt="Answering adaptive quiz questions with instant feedback"></p>

### And more

- **Writing practice** — vocabulary word lists with flip-card recall per category.
- **Speech synthesis** — every kana, kanji and word can be spoken with the device's Japanese voice (Web Speech API, no audio files shipped).
- **Printable sheets** — PDF practice sheets generated client-side.
- **Trilingual MPA** — Spanish, English and Italian builds as separate static pages, each shipping only its own translation dictionary.
- **Accounts & progress sync** — optional free account with stats, streaks, leaderboard and an activity calendar.

## 🏗 Architecture at a glance

```mermaid
flowchart LR
    subgraph Browser
        UI["index.html + src/main.ts<br/>(vanilla TS, no framework)"]
        LS[(localStorage<br/>stats & cache)]
        UI <--> LS
    end
    subgraph VPS
        NGINX["nginx<br/>TLS · security headers · cache"]
        STATIC["static build<br/>(Vite output)"]
        API["Node.js + Express 5<br/>API :3001"]
        JSON[(flat JSON<br/>persistence)]
        NGINX --> STATIC
        NGINX --> API
        API --> JSON
    end
    UI -- "HTTPS · httpOnly cookies" --> NGINX
```

| Layer | Choice | Why |
|---|---|---|
| Frontend | Vanilla TypeScript, no framework | Zero runtime dependencies, small bundle, every line auditable |
| Build | Vite + custom plugins | Per-language MPA generation, dictionary injection, SW version stamping |
| Backend | Node.js + Express 5 | Minimal overhead for a small, focused API |
| Persistence | Flat JSON files | Right-sized: simpler than a database at this scale, trivially backed up |
| Infra | nginx + Let's Encrypt + PM2 | Reverse proxy, TLS, process resilience — no Docker, no cloud lock-in |

A deeper dive — module layout, data flow, i18n build pipeline, security hardening —
lives in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## 🔍 Engineering highlights

The parts I'm most proud of, released as standalone MIT-licensed modules in
[`code-highlights/`](code-highlights/):

| Module | What it shows |
|---|---|
| [`adaptive-quiz-engine.ts`](code-highlights/adaptive-quiz-engine.ts) | Pure-logic quiz core: per-card difficulty weighting from error rate + response time, 70/20/10 session pools, weighted-random selection with anti-repeat. Zero DOM, fully testable. |
| [`modal-a11y.ts`](code-highlights/modal-a11y.ts) | WCAG-compliant focus management for custom dialogs: focus trap, Esc handling, focus restore — with the browser-support trade-offs documented in comments. |
| [`japanese-speech.ts`](code-highlights/japanese-speech.ts) | Web Speech API wrapper for Japanese: voice discovery and caching across macOS/iOS/Windows/Android, graceful fallback when no `ja-JP` voice exists. |

Other things under the hood:

- **Performance** — feature modules are code-split and loaded on demand (`import()` on first use); stroke SVGs are fetched lazily on first card flip and cached; non-critical CSS loads on idle.
- **Security** — bcrypt password hashing, httpOnly session cookies, server-side rate limiting, anti-enumeration responses, and a constant-time comparison for legacy credentials. The production bundle is additionally obfuscated.
- **SEO / i18n** — three static page trees (`/`, `/en/`, `/it/`) generated at build time with hreflang alternates and per-language dictionaries injected inline, so no language pack is ever downloaded twice.

## 🛠 About the codebase

~10k lines of TypeScript across 40+ focused modules, strictly separated into
pure logic (`engine/`), data (`data/`), storage helpers (`storage/`) and UI
modules (`modules/`). Type-checked with `tsc --noEmit`; built and verified with
a single `npm run verify`.

## 📄 License

- Everything in [`code-highlights/`](code-highlights/) is **MIT** — use it freely.
- The rest of this repository (text, images, GIFs) and the KaTrainer application
  itself are **© SekaiBuilder, all rights reserved**.

---

<div align="center">

**[katrainer.sekaibuilder.com](https://katrainer.sekaibuilder.com/)** — 一緒に日本語を学ぼう！

</div>
