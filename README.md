# Lexis — ELS Contextual Vocabulary Trainer

[![CI](https://github.com/ibrok/lexis/actions/workflows/ci.yml/badge.svg)](https://github.com/Ibrohim-bit/lexis/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](LICENSE)

Open-source English vocabulary trainer inspired by the **English Through Reading (ELS)** methodology. Instead of memorizing isolated flashcards, you read words inside a cohesive passage, lock in dependent prepositions and collocations, and test memory in blind active recall.

---

## Architecture & Deployment Modes

Lexis separates the public **Landing Showcase (`/`)** from the sidebarless **Editorial Workspace (`/app`)** and focus-locked **ELS Trainer**, working seamlessly both **fully serverless (static Vercel / GitHub Pages)** and **self-hosted with Express**:

- **Static / Vercel BYOK Mode (Zero Backend Required)**:
  - `vercel.json` configures SPA fallback routing to `/index.html` for `/`, `/app`, `?words=`, and `#lesson=` links.
  - When `/api/*` endpoints are unavailable (404 / 405 / static rewrite / network error), `src/api/client.js` automatically falls back to direct browser `fetch` calls against OpenAI-compatible APIs (Groq by default: `qwen/qwen3.8-27b`) using your browser-stored **BYOK** key (`localStorage`) and shared ELS prompts (`shared/elsPrompts.js`).
  - **Offline CEFR Packs** work immediately without any API key.
- **Self-Hosted Express Mode (`server/index.js`)**:
  - Serves `/api/config`, `/api/validate`, `/api/generate`, and built `dist/` static files.
  - Supports server-side `.env` keys (`GROQ_API_KEY`, `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`) as well as per-request BYOK headers.

---

## Key Features

- **Editorial Workspace (`/app`)**:
  - **Sessions**: Numbered session index (`001`, `002`...) with duration, retention rings, instant search (`Ctrl+F`), status filters (`All`, `To Review`, `Mastered`), and quick actions (`Study Chunks`, `Retry Blind Recall`, `Export Anki (.tsv)`, `Copy Markdown`, `Share Link`).
  - **Library (`src/data/packs/*.json`)**: 4 curated offline packs across A1–C2 (`Mixed A2–C2`, `A1–A2 Foundation`, `B1–B2 Academic Bridge`, `C1–C2 IELTS Band 8+`) plus an interactive 30-word CEFR bank.
  - **Vocabulary**: Unified glossary tracking mastered vs weak words, miss counters, Web Speech pronunciation, and one-click `Practice Weak Words`.
  - **Stats & JSON Backup**: Streak tracker, mastery metrics, and JSON history import/export.
- **3-Step ELS Workflow**:
  1. **Contextual Scanning (Split View)**: Cohesive passage on the left, chronological definitions on the right, Detective Mode highlights solved words only after you enter them.
  2. **Dependent Prepositions & Chunks**: Collocation cards with translations in **EN, RU, UK, ES, DE, TR**, interactive preposition drill (`Space`), and Web Speech API pronunciation.
  3. **Blind Active Recall**: Previous steps lock away while you reconstruct exact words inside fresh sentences.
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
2. `vercel.json` is already configured for SPA routing — `/`, `/app`, offline packs, `#lesson=` shared links, `?words=` links, and BYOK custom AI lessons work immediately with zero environment variables required.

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
