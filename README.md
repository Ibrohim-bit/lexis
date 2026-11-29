# Lexis — ELS Contextual Vocabulary Trainer

[![CI](https://github.com/Ibrohim-bit/lexis/actions/workflows/ci.yml/badge.svg)](https://github.com/Ibrohim-bit/lexis/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](LICENSE)

Open-source English vocabulary trainer inspired by the **English Through Reading (ELS)** methodology. Instead of memorizing isolated flashcards, you read words inside a cohesive passage, lock in dependent prepositions and collocations, and test memory in blind active recall.

---

## Architecture & Deployment Modes

Lexis separates the public **Landing Showcase (`/`)** from the sidebarless **Editorial Workspace (`/app`)** and focus-locked **ELS Trainer**, running in a **Hybrid AI Architecture** seamlessly on **Vercel Serverless** or **self-hosted Express**:

- **Hybrid AI Mode (Built-in Free AI + Unlimited BYOK)**:
  - **Built-in Free AI (Guest Mode)**: Without any user API key, requests route to `/api/generate` (`api/generate.js` Vercel Serverless Function or local Express). Server-side keys (`GROQ_API_KEY` or `OPENROUTER_API_KEY`) run a 5/day IP rate limit (`X-Free-Remaining`) and automatically fall back between `openai/gpt-oss-120b` → `openai/gpt-oss-20b` (`reasoning_effort: 'low'`).
  - **Unlimited Direct Browser BYOK**: Paste any personal key (`gsk_` for Groq, `sk-or-` for OpenRouter, `AIza` for Google Gemini, `sk-` for OpenAI). Provider and default model are auto-detected by key prefix, verified via `GET /models`, and requests execute straight from the browser (`localStorage`) with automatic Groq 429 fallback across `["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]`.
  - **Offline CEFR Packs** work immediately without any API key or network call.
- **Routing (`vercel.json` + Express)**:
  - `vercel.json` excludes `/api/*` from SPA rewrites so `/api/generate` hits the serverless endpoint while `/`, `/app`, `?words=`, and `#lesson=` route to `/index.html`.
  - Self-hosted Express (`server/index.js`) serves `/api/config`, `/api/validate`, `/api/generate`, and built `dist/` static files.

---

## Key Features

- **Editorial Workspace (`/app`)**:
  - **Sticky Navigation, Mobile Bottom Dock & Dismissible Key Banner**: Translucent blurred sticky topbar (`Sessions`, `Library`, `Vocabulary`, `Profile`), dismissible active personal key status banner (`lexis_hide_key_banner`), paired `TopDrawer` (height-aware when `BottomDrawer` is active: `calc(100dvh - 104px)` on mobile) + compact single-row `BottomDrawer` session launcher, and a **floating bottom navigation dock** with horizontally scrollable filters on mobile (`< 768px`).
  - **Sessions**: Numbered session index (`001`, `002`...) with duration, retention rings, **In Progress** step badges (click to resume directly at your saved step), one-click row deletion with confirmation, instant search (`Ctrl+F`), status filters (`All`, `In Progress`, `To Review`, `Mastered`), and quick actions (`Study Chunks`, `Retry Blind Recall`, `Export Anki (.tsv)`, `Copy Markdown`, `Share Link`).
  - **Library (`src/data/packs/*.json`)**: 4 curated offline packs across A1–C2 (`Mixed A2–C2`, `A1–A2 Foundation`, `B1–B2 Academic Bridge`, `C1–C2 IELTS Band 8+`) plus an interactive 30-word CEFR bank.
  - **Vocabulary**: Unified glossary tracking mastered vs weak words, miss counters, Web Speech pronunciation, and one-click `Practice Weak Words`.
  - **Stats & JSON Backup**: Streak tracker, mastery metrics, and JSON history import/export.
- **3-Step ELS Workflow**:
  1. **Contextual Scanning (Split View & Mobile Thumb-Zone Reader)**: Cohesive passage on the left and Fisher-Yates shuffled definitions on the right on desktop (`>= 768px`), or a full-width passage above a pinned **thumb-zone active question card** (`← 01 / 10 →` + `All questions`) on mobile (`< 768px`); Detective Mode uses morphological phrase matching (`buildTargetRegex`, matching inflections such as `contributes to`, `contributed to`, `looking forward to`, `found out`) so phrasal and prepositional verbs highlight cleanly without false skip warnings.
  2. **Dependent Prepositions & Chunks**: Collocation cards with translations in **EN, RU, UK, ES, DE, TR**, interactive preposition drill (`Space`), and Web Speech API pronunciation.
  3. **Blind Active Recall**: Previous steps lock away while you reconstruct exact words inside shuffled fresh sentences, with toggleable contextual passage highlights on the Results screen.
- **Fullscreen Slide-Scroll Landing (`/`)**:
  - 3 viewport-locked sections with smooth wheel/swipe/keyboard navigation, animated walkthrough preview, and an interactive Privacy & Portability Slide 3 (`BYOK`, `Offline CEFR A1–C2`, `Portable Artifacts`) with smart auto-advance timer.
- **Serverless Lesson Sharing & URL Params**:
  - **Share Link (`#lesson=...`)**: Compresses any completed or saved lesson using native `CompressionStream('deflate-raw')` + base64url into a standalone URL — recipients open and play Step 1–3 with no database or API key required.
  - **Quick Word Pre-fill (`?words=word1,word2,word3`)**: Opens directly in `/app` New Session mode with those words pre-loaded.
- **Export to Anki & Notion/Obsidian**:
  - **Export to Anki (`.tsv`)**: Downloads `lexis-anki-YYYY-MM-DD.tsv` (`Front \t Back` cards with Step 3 cloze sentences + hints on the front, target word/chunk/translation/definition on the back).
  - **Copy as Markdown**: Copies a formatted study note (topic, passage, and Markdown collocations table) to your clipboard.
- **F5 Auto-Resume & Exit Protection**: Local session persistence (`localStorage`), F5 auto-resume, and browser Back interception (`popstate`) with Save & Exit confirmation.

---

## Quick Start

### Prerequisites
- Node.js `>= 20.12` (tested on Node 24)
- `pnpm` (`>= 9`)

### Run Locally
```bash
pnpm install
pnpm run dev
```
Open `http://localhost:5173`. Offline CEFR packs work out of the box.

### Optional Server `.env` Setup
```bash
cp .env.example .env
```
Add your free Groq API key from [console.groq.com/keys](https://console.groq.com/keys):
```env
GROQ_API_KEY=gsk_your_key_here
```
Or skip `.env` completely and paste your key directly in the browser **API Key** modal.

### Deploy to Vercel
1. Import this repository in Vercel (Framework Preset: **Vite**, Build Command: `pnpm run build`, Output Directory: `dist`).
2. `vercel.json` routes `/api/*` to Vercel Serverless Functions (`api/generate.js`) and all other paths to `/index.html`.
3. Add `GROQ_API_KEY` (or `OPENROUTER_API_KEY`) in Vercel Environment Variables to enable **Built-in Free AI (5/day guest quota)**; offline packs and browser BYOK (`gsk_`, `sk-or-`, `AIza`, `sk-`) also work immediately with zero server configuration.

---

## Keyboard Shortcuts

| Shortcut | Context | Action |
| --- | --- | --- |
| `Ctrl + F` / `Cmd + F` | Editorial Workspace | Focus search input (`Sessions` / `Library` / `Vocabulary`) |
| `Ctrl + ↵` / `Cmd + ↵` | Custom Input Modal | Validate words & generate AI lesson |
| `↑` / `↓` | Step 1 & Step 3 | Move between definitions or recall blanks |
| `Ctrl + ←` / `Ctrl + →` | Active Session | Navigate tasks / advance steps |
| `↵` (Enter) | Step 1 / 2 / 3 / Results | Jump to next unsolved item or advance step |
| `Space` | Step 2 (outside inputs) | Toggle hidden prepositions drill |
| `F` | Active Session | Toggle distraction-free Focus Mode |
| `Esc` | Modals / Search / Focus | Close modal, clear search/field, or exit Focus Mode |

---

## Contributing

Want to add a new vocabulary pack (e.g., *IT English*, *Phrasal Verbs*, *SAT Vocab*) without touching any React code? See [CONTRIBUTING.md](CONTRIBUTING.md) for the JSON schema and instructions!

---

## License

[MIT](LICENSE)
