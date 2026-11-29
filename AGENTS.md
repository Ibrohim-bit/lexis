# Lexis — AI IELTS & CEFR Vocabulary Trainer
> Единый источник контекста проекта для AI-агентов и разработчиков.

---

## 1. Стек и инфраструктура

- **Frontend**: React 19, Vite 8, минималистичная редакционная система CSS-токенов в стиле Matter / Readwise Reader (`Newsreader` для редакционных заголовков и пассажей, `Inter` для UI, `JetBrains Mono` для хоткеев/CEFR-тегов/индексов/таймеров). Плавные spring-анимации `blurFadeIn`, `routeBlurIn`, двусторонний `topDrawerIn`/`topDrawerOut` (`220ms cubic-bezier(0.4, 0, 1, 1)`) и `backdropBlurIn`/`backdropBlurOut`.
- **Hybrid AI Architecture (Built-in Free AI via Vercel Serverless + Unlimited Browser BYOK)**:
  - [vercel.json](vercel.json) исключает `/api/*` из SPA-редиректа (`"/((?!api/).*)"` -> `/index.html`).
  - [api/generate.js](api/generate.js) (Vercel Serverless Function) использует серверный ключ (`GROQ_API_KEY` / `LLM_API_KEY` / `OPENROUTER_API_KEY`), применяет in-memory лимит `5` бесплатных генераций в сутки на IP (с заголовком `X-Free-Remaining`), цепочку моделей `openai/gpt-oss-120b` -> `openai/gpt-oss-20b` (`reasoning_effort: 'low'`) и возвращает `503` с кодом `NO_SERVER_KEY`, если серверный ключ не задан.
  - В [src/api/client.js](src/api/client.js): при наличии своего ключа в `localStorage` запросы идут напрямую из браузера без лимитов (автоопределение провайдера по префиксу: `gsk_` Groq, `sk-or-` OpenRouter, `AIza` Google Gemini, `sk-` OpenAI + автоматический 429-фолбэк по цепочке `["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]`); без своего ключа — используется `/api/generate` (встроенный гостевой режим).
- **Backend (опциональный / self-hosted)**: Express.js (Node.js ESM) на порту `3001` ([server/index.js](server/index.js)). Проксируется через Vite в dev-режиме; при наличии `dist/index.html` умеет отдавать собранное SPA (`pnpm run start`).
- **AI & Morphological Engine**: общие лаконичные промпты, `detectProviderFromKey`, `callOpenAiCompatibleWithFallback`, `buildTargetRegex` (морфологический поиск регулярных и неправильных форм для фразовых и предложных глаголов в `findMissingWords`, `Step1Scan`, `ResultsView`) и пост-обработка (`fixPassagePlaceholders`) в [shared/elsPrompts.js](shared/elsPrompts.js).
- **CI и тесты**: GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) запускает `pnpm run lint`, `pnpm run test` (`node --test tests/*.test.js`) и `pnpm run build` на каждый push / PR в `main`.

---

## 2. Архитектура и карта файлов

```
Project/
├── .github/workflows/ci.yml        # CI: lint, test, build на push/PR в main
├── api/
│   └── generate.js                 # Vercel Serverless Function (Built-in Free AI, 5/day IP quota, X-Free-Remaining)
├── shared/
│   └── elsPrompts.js               # Промпты, detectProviderFromKey, buildTargetRegex, callOpenAiCompatibleWithFallback
├── server/
│   ├── index.js                    # Express сервер, /api/config, /api/health, static dist/
│   ├── groqClient.js               # Серверный OpenAI-compatible клиент (.env + BYOK + 429 fallback)
│   └── routes/
│       ├── validate.js             # POST /api/validate — проверка слов
│       └── generate.js             # POST /api/generate — генерация урока ELS
├── src/
│   ├── api/
│   │   └── client.js               # Гибридный клиент: прямой BYOK / /api/generate + GET /models проверка ключа
│   ├── components/
│   │   ├── LogoMark.jsx            # Статичный геометрический SVG-логотип (без hover-анимаций)
│   │   ├── HeaderBar.jsx           # Sticky-хедер для Landing (/) и фокус-хедер для активной сессии ELS
│   │   ├── InteractiveWalkthrough.jsx # 4-этапная фиксированная по высоте демонстрация цикла ELS (~5.8s/этап)
│   │   ├── LandingView.jsx         # Полноэкранный Slide-Scroll Landing Page (3 слайда, точки-индикаторы, футер)
│   │   ├── WorkspaceView.jsx       # Редакционный Workspace (/app) без логотипа + статус Built-in Free AI / Personal Key
│   │   ├── ProfileView.jsx         # Вкладка Profile: локальный профиль, цель, сводка прогресса, Weak Words, бэкап/сброс
│   │   ├── TopDrawer.jsx           # Выезжающая сверху панель (max-h-[calc(100vh-132px)], topDrawerOut 220ms, [Esc])
│   │   ├── BottomDrawer.jsx        # Парная парящая док-панель действий (bottom: 2rem, rounded-2xl, bottomDrawerIn/Out)
│   │   ├── NewSessionDrawer.jsx    # TopDrawer + BottomDrawer запуска сессии (Offline Packs + Custom AI со статусом квоты/BYOK)
│   │   ├── ApiKeyDrawer.jsx        # TopDrawer: автоопределение провайдера по ключу, GET /models проверка, пресеты моделей
│   │   ├── SessionActionsDrawer.jsx# TopDrawer быстрых действий по сессии (Chunks, Recall, Anki/Markdown, Share)
│   │   ├── Step1Scan.jsx           # Сплит-экран CD IELTS + морфологическая подсветка фраз + Fisher-Yates shuffle
│   │   ├── Step2Collocations.jsx   # Сетка 2 колонки + Preposition Drill + надёжная Web Speech озвучка с подсветкой карточки
│   │   ├── Step3Recall.jsx         # Слепой Active Recall с перемешиванием заданий Фишера — Йетса
│   │   ├── ResultsView.jsx         # Результаты, контекстная подсветка пассажа, Retry Recall, Share Link, Anki/Markdown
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
│   │   ├── shuffle.js              # fisherYatesShuffle — несмещённое перемешивание заданий Step 1 и Step 3
│   │   └── storage.js              # localStorage (ключи lexis-*) для истории (in_progress + completed), профиля, активной сессии, BYOK и темы
│   ├── App.jsx                     # Роутер Landing (/), Workspace (/app) с blur-fade вуалью перехода, Session (Step 1–3, Results) + защита Back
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
1. **Полноэкранный Slide-Scroll Landing (`view === 'landing'`, `/`)**:
   - Хедер содержит только статичный логотип `LogoMark` и слово `Lexis` (без подзаголовка и без hover-эффектов), переключатели языка/темы и кнопку `Open Lexis →`.
   - 3 строгие полноэкранные секции (`100vh`, `overflow: hidden`), смонтированные одновременно и анимируемые с `700ms cubic-bezier(0.22, 1, 0.36, 1)` (`is-prev` / `is-active` / `is-next` по opacity/translateY/scale/blur), с вертикальными точками-индикаторами справа, переключением колесом мыши (wheel lock `750ms`), свайпами и клавишами `↑`/`↓`/`PageUp`/`PageDown` (а при высоте `< 680px` — внутренний скролл секции):
     - Слайд 1: центрированный Hero (`Newsreader 48–64px`) сверху и фиксированное по высоте (`384px`) окно `InteractiveWalkthrough` (`max-w-5xl`) снизу (~5.8s/этап с blur-fade переходами).
     - Слайд 2: крупные карточки 3 этапов ELS.
     - Слайд 3: интерактивный Editorial Split (`7fr / 5fr`: слева кликабельные табы `01 BYOK Client-Side Inference`, `02 Offline CEFR Library A1–C2`, `03 Anki .tsv, Markdown & #lesson= URLs` с тонким прогресс-индикатором, справа динамическое blur-fade превью схемы BYOK / 4 оффлайн-паков / Portable Artifacts + умный таймер автопереключения `3000ms`, увеличивающийся до `10000ms` при ручном клике и возвращающийся к `3000ms`) и минималистичный футер со ссылками `GitHub`, `Updates`/`Обновления`, `MIT · Open Source` и кликабельной подписью `Made with 💓 by Ibrok`.
   - На мобильных экранах (`< 768px`) отключается `100vh`/`overflow: hidden` и перехват колеса/свайпов, скрываются правые точки-индикаторы, а 3 секции выстраиваются естественным вертикальным потоком; табы `InteractiveWalkthrough` прокручиваются горизонтально.
   - Переключение `/` ↔ `/app` сопровождается плавным blur-fade (240ms), полупрозрачной вуалью с тонкой индиго-полосой загрузки (`#6366F1`) и мягким проявлением нового экрана.
2. **Editorial Lexis Workspace (`view === 'workspace'`, `/app`)**:
   - Минималистичный индекс без бокового сайдбара и без логотипа в верхней панели: sticky-хедер (`position: sticky; top: 0; z-index: 40; backdrop-filter: blur(12px)`, при `overflow-x: clip` на контейнере `.workspace-shell`) с крупными антиквенными вкладками `Sessions`, `Library`, `Vocabulary`, `Profile` слева и кнопками `API Key` (`#6366F1`), `+ New Session`, `EN/RU`, тема и возврат на главную справа. На мобильных (`< 768px`) текстовые вкладки из верхнего хедера переносятся в **floating bottom navigation dock** (`.ws-mobile-dock`, 4 колонки с иконками, отступ контента снизу), а панель фильтров прокручивается горизонтально.
   - Увеличенный масштаб контейнеров (`max-w-6xl` / `max-w-7xl`), отступов и строк списка, строка микро-статистики, закрываемый баннер статуса активного личного ключа (`×`, хранится в `localStorage` под ключом `lexis_hide_key_banner` и автоматически сбрасывается при удалении ключа), поиск (`Ctrl+F` / `Cmd+F`), фильтры (`All` / `In Progress` / `To Review` / `Mastered` в `Sessions`, CEFR в `Library`), сохранение незавершённых уроков в историю со статусом `status: 'in_progress'` и бейджем шага (клик возобновляет урок с сохранённого шага и прогресса), кнопка удаления с подтверждением на каждой строке `Sessions`, а также вкладка `Profile` (`ProfileView.jsx`).
   - Выезжающая сверху панель `TopDrawer.jsx` (`max-w-[1160px]`, `max-h-[calc(100vh-132px)]`, при пропе `hasBottomDrawer` — `calc(100dvh-104px)` на мобильных / `calc(100vh-116px)` на десктопе, `#111216` / `#FFFFFF`, `rounded-b-2xl`, двусторонняя анимация открытия и закрытия вверх `220ms` по `Esc`, клику по бэкдропу и кнопке `[Esc]`; на мобильных `max-height: 85vh`) в связке с компактной однострочной парящей снизу док-панелью `BottomDrawer.jsx` (`bottom: 2rem` на десктопе / `bottom: 0.75rem`, `py-3 px-4`, одна строка с truncate и непереносимой CTA на мобильных, `bottomDrawerIn` `300ms` / `bottomDrawerOut` `220ms`).
3. **Активные экраны тренажёра (`view === 'session'`, `STEP_1`–`STEP_3`, `RESULTS`)**:
   - Шапка Workspace скрывается, включается полноэкранный режим `height: 100vh; overflow: hidden` с blur-fade переходом между шагами и подтверждением выхода при нажатии «Назад» (сохраняет сессию в историю со статусом `in_progress`). На мобильных (`< 768px`) `HeaderBar` не использует абсолютно позиционированный таймер и скрывает подсказки клавиш, а в нижнем футере вместо длинной цепочки точек показывается компактный индикатор `Шаг X / 3`.
   - В `Step1Scan` на десктопе (`>= 768px`) используется 50/50 split-screen с перемешиванием карточек определений алгоритмом Фишера — Йетса (`step1Order`), а на мобильных (`< 768px`) — **thumb-zone layout**: сверху скроллящийся текст с кнопками `A−`/`A+`, снизу над футером закреплённая карточка активного определения с навигацией `← 01 / 10 →` и переключателем «Все вопросы».
   - В `Step2Collocations` — крупная 2-колоночная сетка на десктопе (`1fr` на `< 768px`), кнопка динамика >= `44×44px`, надёжный прогрев `getVoices()`/`voiceschanged` + `45ms` задержка после `cancel()` + `resume()` + страховочный таймер, а также пульсация волн и свечение карточки (`#6366F1`).
   - В `Step3Recall` — перемешивание порядка заданий алгоритмом Фишера — Йетса (`fisherYatesShuffle`) при каждом входе/перепрохождении Шага 3 и ограничение ширины инпута (`max-width: 200px`) внутри предложений на телефонах.

### Палитра цветов, анимации и строгая геометрия тегов
- **Dark Mode (по умолчанию)**: фон `#0B0C0E`, поверхности `#131418`, TopDrawer `#111216`, hover строк `#16171C`, разделители `1px solid rgba(255, 255, 255, 0.08)`, основной текст `#F4F4F5`, вторичный `#8E8E93`, приглушённый `#52525B`.
- **Light Mode**: фон `#FAF9F6`, поверхности/TopDrawer `#FFFFFF`, разделители `1px solid rgba(0, 0, 0, 0.08)`, текст `#18181B`.
- **Главный акцент**: `#6366F1` (Indigo, hover `#818CF8`) для фокуса инпутов, активных элементов, прогресса, BYOK-индикатора и выделения слов.
- **Семантика проверки**: `#10B981` (изумрудный) **только** для верных ответов/подтверждённого освоения, `#EF4444` (красный) **только** для ошибок/слов на повтор.
- **Теги CEFR и предлогов**: строгие компактные теги `border-radius: 4px`, моноширинный шрифт и тонкая рамка; круглые бейджи-капсулы с точками внутри запрещены.
- **Анимации (`cubic-bezier(0.16, 1, 0.3, 1)` / закрытие `cubic-bezier(0.4, 0, 1, 1)`)**: `blurFadeIn` (320ms), `routeBlurIn` (320ms), `topDrawerIn` (360ms), `topDrawerOut` (220ms), `bottomDrawerIn` (300ms), `bottomDrawerOut` (220ms), `backdropBlurIn` (260ms), `backdropBlurOut` (220ms) + stagger-задержка строк.

---

## 4. Защита сессии, шеринг, экспорт и правила разработки

1. **Защита от случайного выхода (`popstate` + `ExitConfirmModal`)**: при старте `STEP_1`–`STEP_3` пушится sentinel-запись `window.history.pushState`; нажатие «Назад» в браузере или кнопки выхода открывает `ExitConfirmModal` с «Продолжить урок» или «Сохранить и выйти».
2. **Шеринг и URL-параметры**:
   - `?words=w1,w2,w3` открывает Workspace `/app` с `NewSessionDrawer` на кастомном вводе с предзаполненными словами и очищает query-параметр.
   - `#lesson=<encoded>` ([shareUrl.js](src/utils/shareUrl.js)) распаковывает урок через `DecompressionStream('deflate-raw')` (с base64url/URI fallback), валидирует через `adaptLesson` и открывает `STEP_1` без API-ключа.
3. **Экспорт уроков и бэкап**: генерация `lexis-anki-YYYY-MM-DD.tsv` (`Front \t Back`), копирование Markdown-конспекта в буфер обмена ([exportLesson.js](src/utils/exportLesson.js)), а также экспорт/импорт `lexis-backup-YYYY-MM-DD.json` во вкладке `Profile`.
4. **Community Packs**: новые наборы добавляются только как `.json` в `src/data/packs/` и проверяются в [tests/packs-and-utils.test.js](tests/packs-and-utils.test.js). После любых правок обязательно запускать `pnpm run lint`, `pnpm run test` и `pnpm run build`.
