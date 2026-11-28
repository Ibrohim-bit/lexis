# Lexis — AI IELTS & CEFR Vocabulary Trainer
> Единый источник контекста проекта для AI-агентов и разработчиков.

---

## 1. Стек и инфраструктура

- **Frontend**: React 19, Vite 8, минималистичная редакционная система CSS-токенов в стиле Matter / Readwise Reader (`Newsreader` для редакционных заголовков и пассажей, `Inter` для UI, `JetBrains Mono` для хоткеев/CEFR-тегов/индексов/таймеров). Плавные spring-анимации `blurFadeIn`, `topDrawerIn` и `backdropBlurIn` (`cubic-bezier(0.16, 1, 0.3, 1)`).
- **Static / Serverless Vercel Fallback**: [vercel.json](vercel.json) направляет SPA-маршруты (`/`, `/app`) на `/index.html`. В [src/api/client.js](src/api/client.js) при недоступности `/api/*` (404, 405, HTML rewrite или сетевая ошибка) автоматически срабатывает клиентский fallback — прямой `fetch` из браузера на OpenAI-compatible API (по умолчанию Groq `qwen/qwen3.8-27b`) с ключом BYOK из `localStorage` и теми же промптами из [shared/elsPrompts.js](shared/elsPrompts.js).
- **Backend (опциональный / self-hosted)**: Express.js (Node.js ESM) на порту `3001` ([server/index.js](server/index.js)). Проксируется через Vite в dev-режиме; при наличии `dist/index.html` умеет отдавать собранное SPA (`pnpm run start`).
- **AI Engine**: единая логика промптов, валидации, пост-обработки (`fixPassagePlaceholders`) и автоповтора пропущенных слов в [shared/elsPrompts.js](shared/elsPrompts.js), используемая и сервером, и клиентским fallback-режимом.
- **CI и тесты**: GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) запускает `pnpm run lint`, `pnpm run test` (`node --test tests/*.test.js`) и `pnpm run build` на каждый push / PR в `main`.

---

## 2. Архитектура и карта файлов

```
Project/
├── .github/workflows/ci.yml        # CI: lint, test, build на push/PR в main
├── shared/
│   └── elsPrompts.js               # Общие ELS-промпты, провайдеры, JSON-парсер и ретрай (Server + Vercel fallback)
├── server/
│   ├── index.js                    # Express сервер, /api/config, /api/health, static dist/
│   ├── groqClient.js               # Серверный OpenAI-compatible клиент (.env + BYOK)
│   └── routes/
│       ├── validate.js             # POST /api/validate — проверка слов
│       └── generate.js             # POST /api/generate — генерация урока ELS
├── src/
│   ├── api/
│   │   └── client.js               # Вызовы /api/* + клиентский LLM fallback для Vercel/статического хостинга
│   ├── components/
│   │   ├── LogoMark.jsx            # Геометрический SVG-логотип (раскрытая страница + линза с акцентом #6366F1)
│   │   ├── HeaderBar.jsx           # Sticky-хедер для Landing (/) и фокус-хедер для активной сессии ELS
│   │   ├── InteractiveWalkthrough.jsx # 4-этапный автопроигрываемый/интерактивный цикл ELS на лендинге
│   │   ├── LandingView.jsx         # Публичный Landing Page (/, max-w-6xl, обзор методики, BYOK/Offline/MIT)
│   │   ├── WorkspaceView.jsx       # Редакционный Workspace (/app) без сайдбара (Sessions / Library / Vocabulary / Profile)
│   │   ├── ProfileView.jsx         # Вкладка Profile: локальный профиль, цель, сводка прогресса, Weak Words, бэкап/сброс
│   │   ├── TopDrawer.jsx           # Универсальная выезжающая сверху панель с blurred-бэкдропом и [Esc]
│   │   ├── NewSessionDrawer.jsx    # TopDrawer запуска сессии (Offline Packs + Custom AI + 30-word Bank)
│   │   ├── ApiKeyDrawer.jsx        # TopDrawer настройки и live-проверки BYOK API-ключа
│   │   ├── SessionActionsDrawer.jsx# TopDrawer быстрых действий по сессии (Chunks, Recall, Anki/Markdown, Share)
│   │   ├── Step1Scan.jsx           # Сплит-экран CD IELTS + Детективный режим
│   │   ├── Step2Collocations.jsx   # Сетка коллокаций + Preposition Drill + озвучка Web Speech
│   │   ├── Step3Recall.jsx         # Слепой Active Recall без возврата к шагам 1–2
│   │   ├── ResultsView.jsx         # Результаты, Retry Recall, Practice Missed, Share Link, Anki/Markdown
│   │   └── ExitConfirmModal.jsx    # Подтверждение выхода из активного урока (защита от случайного Back)
│   ├── data/
│   │   ├── packs/*.json            # Модульные community-наборы слов (подгружаются через import.meta.glob)
│   │   ├── packUtils.js            # Чистая сортировка наборов и сборка общего CEFR-банка
│   │   └── cefrPacks.js            # Eager glob-загрузчик ./packs/*.json для Vite
│   ├── i18n/
│   │   └── translations.js         # UI-локализация EN/RU и языки перевода (RU/EN/UK/ES/DE/TR)
│   ├── utils/
│   │   ├── normalize.js            # normalizeText, isMatch, parseWordsInput, hasInvalidTokens
│   │   ├── sessionAdapter.js       # Трансформация сырого JSON -> стейт App
│   │   ├── shareUrl.js             # Сжатие уроков в #lesson=... (CompressionStream 'deflate-raw' + base64url)
│   │   ├── exportLesson.js         # Экспорт в Anki (.tsv) и Notion/Obsidian Markdown
│   │   └── storage.js              # localStorage (ключи lexis-*) для истории, профиля, активной сессии, BYOK и темы
│   ├── App.jsx                     # Роутер Landing (/), Workspace (/app), Session (Step 1–3, Results) + защита Back
│   ├── App.css                     # Токенизированная стилизация Landing, Workspace, ProfileView, TopDrawer и тренажёра
│   ├── index.css                   # Токены Dark Graphite (#0B0C0E / #131418 / #111216 / #6366F1) & Light (#FAF9F6)
│   └── main.jsx
├── tests/
│   └── packs-and-utils.test.js     # Динамическая проверка всех src/data/packs/*.json, shareUrl, exportLesson
├── public/
│   └── favicon.svg                 # SVG-фавикон Lexis (#0B0C0E + #6366F1)
├── CONTRIBUTING.md                 # Гайд по добавлению новых JSON-паков без правки React-кода
├── LICENSE                         # MIT License
├── vercel.json                     # SPA rewrite для Vercel
├── .env.example
└── vite.config.js
```

---

## 3. Дизайн-система Lexis (Обязательные правила)

### Разделение экранов: Landing (`/`), Editorial Workspace (`/app`) и Focus Session
1. **Публичный Landing (`view === 'landing'`, `/`)**:
   - Скроллящаяся витрина (`max-w-6xl` = `1152px`), Split-Hero с интерактивной 4-этапной демонстрацией (`InteractiveWalkthrough.jsx`), обзор 3 этапов ELS, блок BYOK/Offline/Open-Source и минималистичный футер с подписью в самом низу (`Made with 💓 by Ibrok`).
2. **Editorial Lexis Workspace (`view === 'workspace'`, `/app`)**:
   - Минималистичный индекс без бокового сайдбара (в духе Matter / Readwise Reader).
   - Верхняя редакционная панель (`Top Editorial Bar`): логотип Lexis (возвращает на Landing `/`), 4 антиквенные вкладки `Sessions`, `Library`, `Vocabulary`, `Profile`, кнопки `API Key` (индикатор `#6366F1`), `+ New Session`, переключатели языка `EN/RU` и темы.
   - Строка микро-статистики, поиск с хоткеем `Ctrl+F` / `Cmd+F` и фильтры (`All` / `To Review` / `Mastered` и уровни CEFR) на списочных вкладках, а также вкладка `Profile` (`ProfileView.jsx`) для профиля, аналитики и бэкапа.
   - Выезжающая сверху панель `TopDrawer.jsx` (`max-w-5xl`, `#111216` / `#FFFFFF`, `rounded-b-2xl`, закрытие по `Esc`, клику по бэкдропу и нижней кнопке `[Esc]`) используется для запуска новой сессии (`NewSessionDrawer`), настройки/проверки BYOK-ключа (`ApiKeyDrawer`) и быстрых действий по клику на сессию (`SessionActionsDrawer`).
3. **Активные экраны тренажёра (`view === 'session'`, `STEP_1`–`STEP_3`, `RESULTS`)**:
   - Шапка Workspace скрывается, включается полноэкранный режим `height: 100vh; overflow: hidden` (Zero-Scroll) с blur-fade переходом между шагами и подтверждением выхода при нажатии «Назад».

### Палитра цветов, анимации и строгая геометрия тегов
- **Dark Mode (по умолчанию)**: фон `#0B0C0E`, поверхности `#131418`, TopDrawer `#111216`, hover строк `#16171C`, разделители `1px solid rgba(255, 255, 255, 0.08)`, основной текст `#F4F4F5`, вторичный `#8E8E93`, приглушённый `#52525B`.
- **Light Mode**: фон `#FAF9F6`, поверхности/TopDrawer `#FFFFFF`, разделители `1px solid rgba(0, 0, 0, 0.08)`, текст `#18181B`.
- **Главный акцент**: `#6366F1` (Indigo, hover `#818CF8`) для фокуса инпутов, активных элементов, прогресса, BYOK-индикатора и выделения слов.
- **Семантика проверки**: `#10B981` (изумрудный) **только** для верных ответов/подтверждённого освоения, `#EF4444` (красный) **только** для ошибок/слов на повтор.
- **Теги CEFR и предлогов**: строгие компактные теги `border-radius: 4px`, моноширинный шрифт и тонкая рамка; круглые бейджи-капсулы с точками внутри запрещены.
- **Анимации (`cubic-bezier(0.16, 1, 0.3, 1)`)**: `blurFadeIn` (320ms), `topDrawerIn` (360ms), `backdropBlurIn` (260ms) + stagger-задержка строк.

---

## 4. Защита сессии, шеринг, экспорт и правила разработки

1. **Защита от случайного выхода (`popstate` + `ExitConfirmModal`)**: при старте `STEP_1`–`STEP_3` пушится sentinel-запись `window.history.pushState`; нажатие «Назад» в браузере или кнопки выхода открывает `ExitConfirmModal` с «Продолжить урок» или «Сохранить и выйти».
2. **Шеринг и URL-параметры**:
   - `?words=w1,w2,w3` открывает Workspace `/app` с `NewSessionDrawer` на кастомном вводе с предзаполненными словами и очищает query-параметр.
   - `#lesson=<encoded>` ([shareUrl.js](src/utils/shareUrl.js)) распаковывает урок через `DecompressionStream('deflate-raw')` (с base64url/URI fallback), валидирует через `adaptLesson` и открывает `STEP_1` без API-ключа.
3. **Экспорт уроков и бэкап**: генерация `lexis-anki-YYYY-MM-DD.tsv` (`Front \t Back`), копирование Markdown-конспекта в буфер обмена ([exportLesson.js](src/utils/exportLesson.js)), а также экспорт/импорт `lexis-backup-YYYY-MM-DD.json` во вкладке `Profile`.
4. **Community Packs**: новые наборы добавляются только как `.json` в `src/data/packs/` и проверяются в [tests/packs-and-utils.test.js](tests/packs-and-utils.test.js). После любых правок обязательно запускать `pnpm run lint`, `pnpm run test` и `pnpm run build`.
