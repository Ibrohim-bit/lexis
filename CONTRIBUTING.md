# Contributing to Lexis

Thank you for helping grow **Lexis**! The easiest way to contribute — without touching any React or backend code — is to add a new **Community Vocabulary Pack** (e.g. *IT & Software English*, *Phrasal Verbs*, *Business Meetings*, *SAT Vocabulary*, or *Medical English*).

---

## Adding a Community Vocabulary Pack (No Code Required)

All offline vocabulary packs live in `src/data/packs/` as standalone `.json` files and are loaded automatically at build time.

### Step 1: Create a JSON file
Create a new file in `src/data/packs/`, for example:
```
src/data/packs/software-engineering-b2-c1.json
```

### Step 2: Copy & fill out the template
Every pack **must contain exactly 10 target words** and follow the **ELS (English Through Reading)** chronological order rule:

```json
{
  "id": "software-engineering-b2-c1",
  "order": 5,
  "badge": "B2–C1 · Tech",
  "title": {
    "en": "Software Engineering (B2–C1)",
    "ru": "Разработка ПО (B2–C1)"
  },
  "subtitle": {
    "en": "Essential vocabulary for architecture reviews and RFCs",
    "ru": "Лексика для код-ревью и технической документации"
  },
  "wordLevels": [
    { "word": "bottleneck", "level": "B2" },
    { "word": "scalable", "level": "B2" },
    { "word": "deprecate", "level": "C1" },
    { "word": "mitigate", "level": "C1" },
    { "word": "resilient", "level": "C1" },
    { "word": "trade-off", "level": "B2" },
    { "word": "rely on", "level": "B1" },
    { "word": "latency", "level": "C1" },
    { "word": "refactor", "level": "B2" },
    { "word": "deploy", "level": "B2" }
  ],
  "lesson": {
    "topic": "Scaling Distributed Services",
    "step1_passage": "Cohesive 130-190 word passage containing all 10 target words verbatim in the exact order listed in step1_matching...",
    "step1_matching": [
      {
        "target_word": "bottleneck",
        "definition": "A point of congestion that slows down an entire system"
      }
    ],
    "step2_collocations": [
      {
        "word": "bottleneck",
        "chunk": "eliminate a performance bottleneck",
        "preposition": "—",
        "translations": {
          "en": "remove the main slowdown in a pipeline",
          "ru": "устранить узкое место производительности"
        }
      }
    ],
    "step3_quiz": [
      {
        "id": 1,
        "sentence_before": "Database locks quickly became the primary ",
        "sentence_after": " during peak traffic.",
        "accepted_answers": ["bottleneck", "bottlenecks"]
      }
    ]
  }
}
```

### Strict Pack Rules (Verified Automatically by CI)
1. **Exactly 10 items** in `wordLevels`, `step1_matching`, `step2_collocations`, and `step3_quiz`.
2. **Exact Verbatim Presence**: Every `target_word` in `step1_matching` must appear **verbatim** (same inflection/form, case-insensitive) inside `step1_passage`. Never use placeholders like `$1` or `___` inside `step1_passage`.
3. **Strict Chronological Order**: `step1_matching[0]` must be the first target word encountered when reading `step1_passage` top-to-bottom, `step1_matching[1]` the second, and so on.
4. **Translations**: Provide at least `translations.en` (concise plain-English gloss). Additional keys (`ru`, `uk`, `es`, `de`, `tr`) are welcome!
5. **Blind Recall Split**: Each `step3_quiz` sentence should split cleanly into `sentence_before` and `sentence_after` (keep trailing/leading spaces so the inline input sits naturally inside the sentence).

### Step 3: Validate locally & open a Pull Request
Run the automated test suite — it dynamically scans every `.json` file in `src/data/packs/` and checks chronological order, schema, and translations:

```bash
pnpm install
pnpm run test
pnpm run lint
pnpm run build
```

If all checks pass, commit your JSON file and open a Pull Request!
