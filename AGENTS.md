# Agent Context & Architecture Guide (`1-Min Quiz`)

This document provides complete technical context for AI coding agents working on this repository. Keep this repository strictly free of any proprietary, internal, or machine-specific paths/credentials.

> **Context & Token Hygiene Rule (`data/` directory)**:
> **NEVER** read, view, or grep large minified files inside `data/` (`data/quiz-datasets.js` and `data/geo-map-data.js`) unless the user explicitly asks to add or edit raw dataset entries. Those files contain single-line minified arrays (~250 KB total) that will waste context quota. Their global variable names and tuple schemas (along with the lazy-loaded `data/study-*.js` packs) are documented in Section 2 below.

---

## 1. Overview & Live Deployment Topology

**1-Min Quiz** is a mobile-first quiz web app and PWA with **60-second sprints (`⏱️ 1-Min`)** and **Time Attack (`🏁 60 Qs`)** modes across five categories (**🔢 Math**, **🌍 Geo**, **💬 Lang**, **🎓 Study**, **🧩 Other**) with multi-user support, practice mode, interactive replays, head-to-head ghost races, player profile pages, and global leaderboards.

The project uses a split-hosting architecture so `localStorage` stays on a single canonical origin while social media links get dynamic server-rendered Open Graph previews:

1. **Canonical Web App & PWA (GitHub Pages)**:
   - URL: `https://kssilveira.github.io/math-leaderboard/`
   - Hosts the static PWA (`index.html`, `privacy.html`, `style.css`, `assets/icons/*`, `assets/flags/ch/*.svg`, `data/geo-map-data.js`, `data/swiss-geo-data.js`, `data/quiz-datasets.js`, `data/study-article-helper.js`, `data/study-{de,pt,es,fr}-helpers.js`, `data/study-de-a1-*.js`, `data/study-de-a2-*.js`, `data/study-en-a1-*.js`, `data/study-en-a2-*.js`, `data/study-pt-a1-*.js`, `data/study-pt-a2-*.js`, `data/study-es-a1-*.js`, `data/study-es-a2-*.js`, `data/study-fr-a1-*.js`, `data/study-fr-a2-*.js`, `lib/study-meta.js`, `js/study-meta-bridge.js`, `js/geo-maps.js`, `js/quiz-data.js`, `js/quiz-engine.js`, `js/audio-speech.js`, `js/storage.js`, `js/leaderboard.js`, `js/firebase.js`, `js/review.js`, `js/overview.js`, `js/replay.js`, `js/game.js`, `js/pwa-ui.js`, `js/users.js`, `js/configs.js`, `js/app.js`, `sw.js`, `manifest.json`).
   - All gameplay, user profiles, and `localStorage` state live on this origin.
2. **Dynamic Open Graph & Share Proxy (Vercel Edge)**:
   - URL: `https://math-leaderboard.vercel.app/`
   - `middleware.js` intercepts requests to `/` and `/index.html` and responds with `200 OK` HTML containing dynamic Open Graph (`og:*`) and Twitter (`twitter:*`) meta tags pointing `og:image` to `https://math-leaderboard.vercel.app/api/og?...`, plus a client-side `window.location.replace(...)` redirect to `https://kssilveira.github.io/math-leaderboard/` (preserving `?replay=`, `?config=`, `?user=`, and `?mode=all` query parameters). Social crawlers read the meta tags without executing JS, while human browsers are immediately redirected.
   - `api/og.js` (`@vercel/og` Edge Function) generates `1200 × 630` PNG preview images (supporting `mode=1min` default and `mode=all` Time Attack) for:
     - **Home Overview** (`/api/og` or `/api/og?mode=all`): Shows a 2×2 gameplay showcase across Math, Geography, Language, and Study alongside live `#1` global leaders across popular games from all five categories (fetching both `/leaderboards.json` and `/timeLeaderboards.json` so aggregate counts cover both modes).
     - **Config Leaderboard** (`/api/og?config=<configId>` or `&mode=all`): Shows a config-specific preview card (math equation or 2-choice quiz sample) alongside the live Top 10 leaderboard fetched from Firebase (`/leaderboards` or `/timeLeaderboards`).
     - **Player Profile Page** (`/api/og?user=<userId>&u=<username>` or `&mode=all`): Fetches `/leaderboards.json` (or `/timeLeaderboards.json`), computes the player's ranks and scores/fastest times across all configs, and renders their summary stats and top performances.
     - **Solo Replay** (`/api/og?replay=<base64url>`): Renders the player's score (or Time Attack completion time & target count when `m === 'all'`), accuracy, pace, and question-by-question breakdown.
     - **Ghost Race Replay** (`/api/og?replay=<base64url>` with opponent `o` payload): Renders the head-to-head banner, dual-player score/progress timeline SVG chart, and question log in both `1-Min` and `Time Attack` modes.
3. **Android App (Google Play Trusted Web Activity)**:
   - Package ID: `io.github.kssilveira.twa`
   - Digital Asset Links (`/.well-known/assetlinks.json`) are hosted on the root GitHub Pages site (`https://kssilveira.github.io/.well-known/assetlinks.json`).
   - Android closed-testing links in the footer and install banner are automatically hidden when running inside standalone/TWA mode (`isStandaloneApp()` in `js/pwa-ui.js`).

---

## 2. Repository Structure

- `index.html`: Single-page app markup containing three main views:
  - `#home-view`: User switcher, Mode switcher (`#mode-switcher-row` / `#mode-list`: `⏱️ 1-Min`, `🏁 60 Qs`), Topic switcher (`🔢 Math`, `🌍 Geo`, `💬 Lang`, `🎓 Study`, `🧩 Other`), Geo Region filter (`#geo-region-row`: `🌐 World`, `🇨🇭 Switzerland`), shared Language filters (`#learn-lang-row`, `#with-lang-row` for both `Lang` and `Study`), Study CEFR filter (`#study-cefr-row`), Game config switcher (with `▾ All (N)` / `▴ Less` 2-column vertical expansion), Set switcher (`#part-switcher-row`), custom Math config builder (`#new-config-panel`), Last Score banner (`#last-result`), Play / Practice buttons, collapsible **My Ranks & Scores** card (`#overview-card`), collapsible **Progress & Review** card (`#review-card`), and paginated **Leaderboard** card.
  - `#user-view`: Full-screen **Player Profile Page** with `⏱️ 1-Min` / `🏁 60 Qs` mode toggle (`#user-mode-1min-btn`, `#user-mode-all-btn`), Full/Mini scope tabs, `🎛️ Filters`, and pagination showing a player's summary stats and performances across all games sorted by `🏆 By Rank`, `📈 By Score`, or `🎯 Play Next`.
  - `#game-view`: Gameplay HUD (60s countdown or Time Attack stopwatch & progress), Ghost Race live split HUD (`#race-hud-bar`), equation card (`#math-eq-group`) or 2-choice quiz prompt (`#quiz-prompt-group`), numeric keypad (`#keypad`) or 2-choice buttons (`#quiz-choices`), and interactive replay panel (`#replay-panel`).
- `privacy.html`: Static Privacy Policy page linked from the app footer (included in `sw.js` `APP_SHELL`).
- `style.css`: Mobile-first styles (`max-width: 440px`), Light/Dark theme CSS variables (`:root` and `:root[data-theme="dark"]`), animations, and responsive layouts.
- `assets/`:
  - `assets/icons/`: App and PWA icons (`favicon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`).
  - `assets/flags/ch/`: 26 official square Swiss canton flag SVGs (`ZH.svg` .. `JU.svg`, cached on demand in `GEO_FLAGS_CACHE` by `sw.js`).
  - `assets/store/`: Google Play Store listing graphics (`feature-graphic.png` and `screenshot-1..4.png`).
- `data/` (**DO NOT READ OR GREP** unless modifying raw dataset entries):
  - `data/geo-map-data.js`: Defines `GEO_MAP_DATA` (`{ a: encodedArcs, g: countryPolys, v: { [countryName]: [geomIdxs, lon0, lat0, spanY, pinLon, pinLat] } }`), derived from public-domain Natural Earth (`1:50m` + Tuvalu `1:10m`).
  - `data/swiss-geo-data.js`: Defines `SWISS_CANTONS` (`[[code, localName, capital], ...]` in constitutional order, 26 items) and `SWISS_CANTON_MAP_DATA` (`{ w, h, c, p, l }` pre-projected canton & lakes SVG paths derived from swisstopo / `swiss-maps`).
  - `data/quiz-datasets.js`: Defines raw quiz datasets:
    - `UN_MEMBER_STATES`: `[[country, flagEmoji, capital], ...]` (193 items)
    - `COMMON_WORDS_1000`: `[[en, pt, es, fr, de], ...]` (1,000 items)
    - `TOP_EMOJIS_1000`: `[[emoji, en, pt, es, fr, de], ...]` (1,000 items)
    - `ENGLISH_SYNONYMS` / `PORTUGUESE_SYNONYMS` / `SPANISH_SYNONYMS` / `FRENCH_SYNONYMS` / `GERMAN_SYNONYMS`: `[[word, match], ...]` (300 items each)
    - `ENGLISH_ANTONYMS` / `PORTUGUESE_ANTONYMS` / `SPANISH_ANTONYMS` / `FRENCH_ANTONYMS` / `GERMAN_ANTONYMS`: `[[word, match], ...]` (300 items each)
    - `ENGLISH_IDIOMS` / `PORTUGUESE_IDIOMS` / `SPANISH_IDIOMS` / `FRENCH_IDIOMS` / `GERMAN_IDIOMS`: `[[idiom, meaning], ...]` (200 items each, monolingual)
    - `CHEMICAL_ELEMENTS_118`: `[[symbol, elementName], ...]` (118 items)
    - `MORSE_CODE_36`: `[[char, morseDotsAndDashes], ...]` (36 items, `A–Z` & `0–9`)
  - `data/study-article-helper.js`: Lazy-loaded shared gendered-article track builder (`buildGenderedArticleTrackData()`, loaded via `helperScripts` on demand, not statically in `index.html` or `sw.js`).
  - `data/study-de-helpers.js`: Lazy-loaded German noun gender suffix hints and `buildGermanArticleTrackData()` wrapper delegating to `buildGenderedArticleTrackData()` (loaded via `helperScripts` on demand, not statically in `index.html` or `sw.js`).
  - `data/study-de-a1-core.js`: Defines shared, language-independent Goethe-Zertifikat A1 German datasets, initializes `STUDY_DE_A1_PACKS`, and self-registers into `STUDY_COURSE_REGISTRY.de_a1` (lazy-loaded on demand via `ensureStudyConfigLoaded()`):
    - `STUDY_DE_A1_VOCAB_CORE`: `[[de, pos, setKey, hint?], ...]` (738 items; `pos` in `'n' | 'v' | 'adj' | 'fn'`; all nouns include `der`/`die`/`das` and a plural/number `hint`; non-trivial verbs include principal-part/syntax `hint`s; 7 thematic `setKey`s)
    - `STUDY_DE_A1_ARTICLES_AKK`: `[[prompt, correct, distractors, ruleNote], ...]` (70 Nominative vs. Accusative cloze items)
    - `STUDY_DE_A1_VERBS`: `[[prompt, correct, distractors, ruleNote, setKey], ...]` (188 items; 4 `setKey`s)
    - `STUDY_DE_A1_GRAMMAR`: `[[prompt, correct, distractors, ruleNote, setKey], ...]` (214 items; 5 `setKey`s)
    - `STUDY_DE_A1_PHRASES_CORE`: `[[correct, distractors, setKey], ...]` (106 items; 4 `setKey`s)
  - `data/study-de-a1-en.js`: Registers `STUDY_DE_A1_PACKS.en` (`{ code: 'en', vocab: [...], phrases: [[prompt, ruleNote], ...] }`), aligned 1:1 with `STUDY_DE_A1_VOCAB_CORE` and `STUDY_DE_A1_PHRASES_CORE`.
  - `data/study-de-a1-pt.js`: Registers `STUDY_DE_A1_PACKS.pt` (Brazilian Portuguese / PT-BR), aligned 1:1 with `STUDY_DE_A1_VOCAB_CORE` and `STUDY_DE_A1_PHRASES_CORE`.
  - `data/study-de-a1-es.js`: Registers `STUDY_DE_A1_PACKS.es` (Spanish), aligned 1:1 with `STUDY_DE_A1_VOCAB_CORE` and `STUDY_DE_A1_PHRASES_CORE`.
  - `data/study-de-a1-fr.js`: Registers `STUDY_DE_A1_PACKS.fr` (French), aligned 1:1 with `STUDY_DE_A1_VOCAB_CORE` and `STUDY_DE_A1_PHRASES_CORE`.
  - `data/study-de-a2-core.js`: Defines shared, language-independent Goethe-Zertifikat A2 German datasets (`STUDY_DE_A2_VOCAB_CORE`: 717 items with optional `hint`, `STUDY_DE_A2_ARTICLES_CASES`: 75 items, `STUDY_DE_A2_VERBS`: 190 items, `STUDY_DE_A2_GRAMMAR`: 215 items, `STUDY_DE_A2_PHRASES_CORE`: 108 items) and initializes `STUDY_DE_A2_PACKS`.
  - `data/study-de-a2-{en,pt,es,fr}.js`: Register `STUDY_DE_A2_PACKS.{en,pt,es,fr}`, aligned 1:1 with `STUDY_DE_A2_VOCAB_CORE` and `STUDY_DE_A2_PHRASES_CORE`.
  - `data/study-en-a1-core.js`: Defines shared, language-independent CEFR A1 English datasets (`STUDY_EN_A1_VOCAB_CORE`: 720 items with optional `hint`, `STUDY_EN_A1_ARTICLES`: 200 items across 4 `setKey`s, `STUDY_EN_A1_VERBS`: 192 items across 4 `setKey`s, `STUDY_EN_A1_GRAMMAR`: 215 items across 5 `setKey`s, `STUDY_EN_A1_PHRASES_CORE`: 108 items across 4 `setKey`s) and initializes `STUDY_EN_A1_PACKS`.
  - `data/study-en-a1-{pt,es,fr,de}.js`: Register `STUDY_EN_A1_PACKS.{pt,es,fr,de}`, aligned 1:1 with `STUDY_EN_A1_VOCAB_CORE` and `STUDY_EN_A1_PHRASES_CORE`.
  - `data/study-en-a2-core.js`: Defines shared, language-independent CEFR A2 English datasets (`STUDY_EN_A2_VOCAB_CORE`: 717 items with optional `hint`, `STUDY_EN_A2_ARTICLES`: 200 items across 4 `setKey`s, `STUDY_EN_A2_VERBS`: 192 items across 4 `setKey`s, `STUDY_EN_A2_GRAMMAR`: 215 items across 5 `setKey`s, `STUDY_EN_A2_PHRASES_CORE`: 108 items across 4 `setKey`s) and initializes `STUDY_EN_A2_PACKS`.
  - `data/study-en-a2-{pt,es,fr,de}.js`: Register `STUDY_EN_A2_PACKS.{pt,es,fr,de}`, aligned 1:1 with `STUDY_EN_A2_VOCAB_CORE` and `STUDY_EN_A2_PHRASES_CORE`.
  - `data/study-pt-helpers.js`: Lazy-loaded Portuguese noun gender suffix hints, common-of-two-genders exclusions, and `buildPortugueseArticleTrackData()` wrapper delegating to `buildGenderedArticleTrackData()` (loaded via `helperScripts` on demand, not statically in `index.html` or `sw.js`).
  - `data/study-pt-a1-core.js`: Defines shared, language-independent CEFR A1 Brazilian Portuguese datasets (`STUDY_PT_A1_VOCAB_CORE`: 720 items with `o`/`a`/`os`/`as` articles and optional `hint`, `STUDY_PT_A1_ARTICLES_EXTRA`: 75 items, `STUDY_PT_A1_VERBS`: 192 items across 4 `setKey`s, `STUDY_PT_A1_GRAMMAR`: 215 items across 5 `setKey`s, `STUDY_PT_A1_PHRASES_CORE`: 108 items across 4 `setKey`s) and initializes `STUDY_PT_A1_PACKS`.
  - `data/study-pt-a1-{en,es,fr,de}.js`: Register `STUDY_PT_A1_PACKS.{en,es,fr,de}`, aligned 1:1 with `STUDY_PT_A1_VOCAB_CORE` and `STUDY_PT_A1_PHRASES_CORE`.
  - `data/study-pt-a2-core.js`: Defines shared, language-independent CEFR A2 Brazilian Portuguese datasets (`STUDY_PT_A2_VOCAB_CORE`: 717 items with `o`/`a`/`os`/`as` articles and optional `hint`, `STUDY_PT_A2_ARTICLES_EXTRA`: 80 items, `STUDY_PT_A2_VERBS`: 192 items across 4 `setKey`s, `STUDY_PT_A2_GRAMMAR`: 215 items across 5 `setKey`s, `STUDY_PT_A2_PHRASES_CORE`: 108 items across 4 `setKey`s) and initializes `STUDY_PT_A2_PACKS`.
  - `data/study-pt-a2-{en,es,fr,de}.js`: Register `STUDY_PT_A2_PACKS.{en,es,fr,de}`, aligned 1:1 with `STUDY_PT_A2_VOCAB_CORE` and `STUDY_PT_A2_PHRASES_CORE`.
  - `data/study-es-helpers.js`: Lazy-loaded Spanish noun gender suffix hints, common-of-two-genders exclusions, stressed `a-/ha-` handling, and `buildSpanishArticleTrackData()` wrapper delegating to `buildGenderedArticleTrackData()` (loaded via `helperScripts` on demand, not statically in `index.html` or `sw.js`).
  - `data/study-es-a1-core.js`: Defines shared, language-independent CEFR A1 Spanish datasets (`STUDY_ES_A1_VOCAB_CORE`: 720 items with `el`/`la`/`los`/`las` articles and optional `hint`, `STUDY_ES_A1_ARTICLES_EXTRA`: 75 items, `STUDY_ES_A1_VERBS`: 192 items across 4 `setKey`s, `STUDY_ES_A1_GRAMMAR`: 215 items across 5 `setKey`s, `STUDY_ES_A1_PHRASES_CORE`: 108 items across 4 `setKey`s) and initializes `STUDY_ES_A1_PACKS`.
  - `data/study-es-a1-{en,pt,fr,de}.js`: Register `STUDY_ES_A1_PACKS.{en,pt,fr,de}`, aligned 1:1 with `STUDY_ES_A1_VOCAB_CORE` and `STUDY_ES_A1_PHRASES_CORE`.
  - `data/study-es-a2-core.js`: Defines shared, language-independent CEFR A2 Spanish datasets (`STUDY_ES_A2_VOCAB_CORE`: 717 items with `el`/`la`/`los`/`las` articles and optional `hint`, `STUDY_ES_A2_ARTICLES_EXTRA`: 80 items, `STUDY_ES_A2_VERBS`: 192 items across 4 `setKey`s, `STUDY_ES_A2_GRAMMAR`: 215 items across 5 `setKey`s, `STUDY_ES_A2_PHRASES_CORE`: 108 items across 4 `setKey`s) and initializes `STUDY_ES_A2_PACKS`.
  - `data/study-es-a2-{en,pt,fr,de}.js`: Register `STUDY_ES_A2_PACKS.{en,pt,fr,de}`, aligned 1:1 with `STUDY_ES_A2_VOCAB_CORE` and `STUDY_ES_A2_PHRASES_CORE`.
  - `data/study-fr-helpers.js`: Lazy-loaded French noun gender suffix hints, épicène/mass-noun exclusions, `l’` indefinite gender derivation, and `buildFrenchArticleTrackData()` wrapper delegating to `buildGenderedArticleTrackData()` (loaded via `helperScripts` on demand, not statically in `index.html` or `sw.js`).
  - `data/study-fr-a1-core.js`: Defines shared, language-independent CEFR A1 French datasets (`STUDY_FR_A1_VOCAB_CORE`: 720 items with `le`/`la`/`l’`/`les` articles and `hint`, `STUDY_FR_A1_ARTICLES_EXTRA`: 75 items, `STUDY_FR_A1_VERBS`: 192 items across 4 `setKey`s, `STUDY_FR_A1_GRAMMAR`: 215 items across 5 `setKey`s, `STUDY_FR_A1_PHRASES_CORE`: 108 items across 4 `setKey`s) and initializes `STUDY_FR_A1_PACKS`.
  - `data/study-fr-a1-{en,pt,es,de}.js`: Register `STUDY_FR_A1_PACKS.{en,pt,es,de}`, aligned 1:1 with `STUDY_FR_A1_VOCAB_CORE` and `STUDY_FR_A1_PHRASES_CORE`.
  - `data/study-fr-a2-core.js`: Defines shared, language-independent CEFR A2 French datasets (`STUDY_FR_A2_VOCAB_CORE`: 717 items with `le`/`la`/`l’`/`les` articles and `hint`, `STUDY_FR_A2_ARTICLES_EXTRA`: 80 items, `STUDY_FR_A2_VERBS`: 192 items across 4 `setKey`s, `STUDY_FR_A2_GRAMMAR`: 215 items across 5 `setKey`s, `STUDY_FR_A2_PHRASES_CORE`: 108 items across 4 `setKey`s) and initializes `STUDY_FR_A2_PACKS`.
  - `data/study-fr-a2-{en,pt,es,de}.js`: Register `STUDY_FR_A2_PACKS.{en,pt,es,de}`, aligned 1:1 with `STUDY_FR_A2_VOCAB_CORE` and `STUDY_FR_A2_PHRASES_CORE`.
- `js/`:
  - `js/study-meta-bridge.js`: ESM bridge exposing `STUDY_COURSES_META`, `STUDY_LANGUAGE_META`, `STUDY_CEFR_ORDER`, and `resolveStudyConfigIdAlias` from `lib/study-meta.js` onto `window` before `js/quiz-data.js` executes.
  - `js/geo-maps.js`: Lightweight SVG map & flag renderer (`renderGeoMapSvg()`, `renderGeoFlagHtml()`, `renderGeoVisualHtml()`, `preloadSwissCantonFlags()`) using `GEO_MAP_DATA` and `SWISS_CANTON_MAP_DATA`.
  - `js/quiz-data.js`: Config registry defining `BUILTIN_QUIZ_CONFIGS` with **276** built-in 2-choice quiz base configurations (**1,630** total including mini-parts/sets), plus lazy-loading & hydration (`ensureStudyConfigLoaded()`) for Study courses:
    - **🌍 Geography (`32` configs — `12` World UN Member States + `20` Switzerland Cantons)**:
      - **World (`12` configs — 193 UN Member States, 4 continent sets)**:
        - `cfg_geo_flag_country` (`Flag → Country`), `cfg_geo_country_flag` (`Country → Flag`), `cfg_geo_country_capital` (`Country → Capital`), `cfg_geo_capital_country` (`Capital → Country`), `cfg_geo_flag_capital` (`Flag → Capital`), `cfg_geo_capital_flag` (`Capital → Flag`), `cfg_geo_map_country` (`Map → Country`), `cfg_geo_country_map` (`Country → Map`), `cfg_geo_map_flag` (`Map → Flag`), `cfg_geo_flag_map` (`Flag → Map`), `cfg_geo_map_capital` (`Map → Capital`), `cfg_geo_capital_map` (`Capital → Map`)
      - **Switzerland (`20` configs — 26 Cantons across 4 regional sets: `West`, `North & Plateau`, `Central`, `East & South`, all directed pairs across `flag`, `canton`, `code`, `capital`, `map`)**:
        - `cfg_geo_ch_{src}_{dst}` (`chflag:` SVG flag tokens, local canton names, 2-letter codes, capitals, and `chmap:` SVG map tokens)
    - **💬 Language & Wordplay (`50` configs across `en`, `pt`, `es`, `fr`, `de`)**:
      - `cfg_lang_{src}_{dst}` (all 20 directed translation pairs across `en`, `pt`, `es`, `fr`, `de`, 1,000 most common words each)
      - `cfg_lang_emoji_{code}`, `cfg_lang_{code}_emoji` (`Emoji ↔ Language`, 10 configs, 1,000 most used emojis)
      - `cfg_lang_synonym`, `cfg_lang_synonym_{pt,es,fr,de}` (`Word → Synonym`, 5 configs, 300 pairs each)
      - `cfg_lang_antonym`, `cfg_lang_antonym_{pt,es,fr,de}` (`Word → Antonym`, 5 configs, 300 pairs each)
      - `cfg_lang_idiom_meaning`, `cfg_lang_idiom_meaning_{pt,es,fr,de}`, `cfg_lang_meaning_idiom`, `cfg_lang_meaning_idiom_{pt,es,fr,de}` (`Idiom ↔ Meaning`, 10 monolingual configs, 200 idioms each)
    - **🎓 Study (`190` base configs / `1,200` including sets — German, English, Portuguese, Spanish & French A1 & A2 across `🇩🇪 DE`, `🇬🇧 EN`, `🇧🇷 PT`, `🇪🇸 ES`, `🇫🇷 FR`)**:
      - `cfg_study_{learn}_{with}_{a1,a2}_vocab_{learn}_{with}` (`Words (Learn → With)`, `distractorMode: 'pos_pool'`, 7 thematic sets)
      - `cfg_study_{learn}_{with}_{a1,a2}_vocab_{with}_{learn}` (`Words (With → Learn)`, `distractorMode: 'pos_pool'`, 7 thematic sets)
      - `cfg_study_{learn}_{learn}_{a1,a2}_grammar` (`Grammar`, `distractorMode: 'explicit'`, 5 topic sets, `studyWith === learn`)
      - `cfg_study_{learn}_{learn}_{a1,a2}_verbs` (`Verbs & Conjugation` / `Verbs & Tenses`, `distractorMode: 'explicit'`, 4 sets, `studyWith === learn`)
      - `cfg_study_{learn}_{learn}_{a1,a2}_articles` (`Articles & Gender` for DE: 4 sets derived from `STUDY_DE_{A1,A2}_VOCAB_CORE` + *Nom vs Akk* / *Dativ & Adj.-Endungen*, 454 A1 / 501 A2 items; `Articles & Prepositions` for EN: 4 sets from `STUDY_EN_{A1,A2}_ARTICLES`, 200 A1 / 200 A2 items; `Articles & Gender` for PT: 4 sets derived from `STUDY_PT_{A1,A2}_VOCAB_CORE` + contractions/crase, 467 A1 / 425 A2 items; `Articles & Gender` for ES: 4 sets derived from `STUDY_ES_{A1,A2}_VOCAB_CORE` + contractions, stressed `a-` & neuter `lo`, 428 A1 / 367 A2 items; `Articles & Gender` for FR: 4 sets derived from `STUDY_FR_{A1,A2}_VOCAB_CORE` + `au`/`du`/partitives/`l’`/negation/zero article, 443 A1 / 353 A2 items; `distractorMode: 'explicit'`, `studyWith === learn`)
      - `cfg_study_{learn}_{with}_{a1,a2}_phrases_{learn}_{with}` (`Phrases (Learn → With)`, `distractorMode: 'pos_pool'` keyed by ending punctuation `'?'` / `'!'` / `'.'` + `setKey`, 4 sets)
      - `cfg_study_{learn}_{with}_{a1,a2}_phrases` (`Phrases (With → Learn)`, `distractorMode: 'explicit'`, 4 sets)
      - Study configs carry `studyLearn`, `studyWith`, `studyCefr`, `shortLabel`, `distractorMode`, `isLazyStudy`, `studyDataLoaded`, and `customParts` (derived from `STUDY_COURSES_META.partDefs` in `lib/study-meta.js`, bypassing the default 4-part split in `getPartsForBaseQuizConfig()`). Monolingual `ruleNote`s use ultra-short symbolic patterns.
    - **🧩 Other (`4` configs — 118 IUPAC Elements & 36 Morse Code Characters)**:
      - `cfg_chem_symbol_name` (`Symbol → Element`)
      - `cfg_chem_name_symbol` (`Element → Symbol`)
      - `cfg_other_morse_char` (`Morse → Character`)
      - `cfg_other_char_morse` (`Character → Morse`)
  - `js/quiz-engine.js`: Question normalization, cloze rendering (`fillClozePromptHtml`, `fillClozePlainText`), constraint-based math samplers (`getValidSamplers`), Time Attack deck/question enumeration (`enumerateMathUniqueQuestions`, `buildAllModeDeck`, `getAllModeTargetCount`), duration formatters (`formatDurationMs`, `formatDurationDeltaMs`), and 2-choice `pos_pool`/`explicit` distractor sampling.
  - `js/audio-speech.js`: Web Audio API sound effects, haptics, and Web Speech API (`speechSynthesis`) pronunciation with voice selection & `Auto` toggle.
  - `js/storage.js`: Local history compaction across per-mode buckets (`${userId}__${configId}` and `${userId}__${configId}__all`), per-question stats tracking, and legacy config migration.
  - `js/leaderboard.js`: Per-config ranked leaderboard cache, leaderboard rendering, shared pagination (`renderPaginationControls`), and user profile navigation.
  - `js/firebase.js`: Firebase Realtime Database sync, optimistic score/time submission, protected writes, and remote replay fetching across `/leaderboards` + `/replays` (`1min`) and `/timeLeaderboards` + `/timeReplays` (`all`).
  - `js/review.js`: Progress SVG chart (`Score`/`Right`/`Best` in `1-Min` mode; `Time (s)`/`Best (s)` in `Time Attack` mode) and **Progress & Review** question breakdown rendering.
  - `js/overview.js`: **My Ranks & Scores** overview card and **Player Profile** (`#user-view`) mode/scope switching, filtering, sorting, pagination (via `renderPaginationControls`), and rendering.
  - `js/replay.js`: Compact question/replay URL encoding (`encodeReplayParam`/`decodeReplayParam`), share helpers, replay timeline/race chart rendering, and playback controls.
  - `js/game.js`: 1-minute and Time Attack (`🏁 60 Qs`) gameplay loops, stopwatch/countdown timers, question generation, input handling, Ghost Race live HUD, and celebrations.
  - `js/pwa-ui.js`: Theme switching, per-game landscape mode, PWA install prompt handling, and app notices.
  - `js/users.js`: Multi-user local identity management and per-user Firebase ownership secrets.
  - `js/configs.js`: Config registry & indexing, cached popularity sorting, Language/Study filter switchers, overflow layout, and custom Math config builder.
  - `js/app.js`: Core application constants, mutable state, DOM references, event wiring, and initialization.
- `lib/study-meta.js`: Single source of truth for client + edge Study course metadata (`STUDY_COURSES_META` with `DEFAULT_STUDY_PART_DEFS_BY_CEFR` inheritance, `nounArticlePattern`, `helperScripts`, `STUDY_LANGUAGE_META` with `bcp47` locales, `QUIZ_LANG_META`, `STUDY_CEFR_ORDER`), labels, mini-part names, OG home badge formatting (`getStudyOgHomeBadge()`), and config ID aliases imported by `lib/study-og-samples.js`, `lib/config-labels.js`, `api/og.js`, `scripts/validate-study.mjs`, and `js/study-meta-bridge.js`.
- `lib/study-og-samples.js`: Server/validator-only Study OG preview samples (`STUDY_OG_SAMPLES_BY_COURSE`, `STUDY_PREVIEW_SAMPLES`) split out of `lib/study-meta.js` so client bundles do not load OG preview data (not in `sw.js` `APP_SHELL`).
- `lib/config-labels.js`: Shared config label & duration formatter (`QUIZ_CONFIG_LABELS`, `getMiniPartLabel()`, `formatConfigId()`, `resolveConfigIdAlias()`, `formatDurationMs()`) imported by `middleware.js` and `lib/og/*` (not in `sw.js` `APP_SHELL`).
- `lib/og/`: Server/edge-only Open Graph card modules (`common.js`, `replay-card.js`, `user-profile-card.js`, `leaderboard-card.js`, `home-card.js`) imported by `api/og.js` (not in `sw.js` `APP_SHELL`).
- `scripts/preview-og.mjs`: Local auto-reloading Open Graph card preview gallery server launched by `./serve.sh` or `npm run preview:og` (not in `sw.js` `APP_SHELL`).
- `scripts/validate-study.mjs`: Automated Study dataset & metadata validator (`npm run validate:study` / `node scripts/validate-study.mjs`) checking static-load hygiene, OG samples, `bcp47` locales, `partDefs` key overlap & `articles` noun `setKey` coverage, `nounArticlePattern` coverage, whitespace, per-mini-part `pos_pool` viability, duplicate translations, and length/capitalization/punctuation giveaways.
- `scripts/smoke-test.mjs`: Automated runtime smoke test suite (`npm run test:smoke`, or `npm test` to run both validator and smoke tests) running 13 checks: script syntax & global non-collision, `sw.js` `APP_SHELL` integrity, OG labels, full Study hydration across all 10 courses & 40 packs, distractor sampling, cloze rendering, replay/ghost-race round-trips, math constraint samplers, Study TTS payloads, unified Learn+With overview filtering, split OG card VDOM & replay decode checks, Time Attack deck/ranking/replay round-trips, and cached popularity sorting + wall-clock 1-Min timer + Time Attack tie-breakers.
- `firebase-migration/`: One-off Firebase maintenance scripts (`migrate-legacy-and-replays.mjs`, `migrate-study-de-ids.mjs`); backup/patch JSON snapshots in this directory are gitignored (`firebase-migration/*.json`).
- `middleware.js`: Vercel Edge Middleware serving `200 OK` HTML with dynamic Open Graph / Twitter meta tags and a client-side `window.location.replace(...)` redirect to GitHub Pages.
- `api/og.js`: Vercel Edge Function (`@vercel/og`) router delegating `1200 × 630` PNG Open Graph card generation to `lib/og/*.js`.
- `database.rules.json`: Firebase Realtime Database security and validation rules.
- `sw.js`: Service Worker using a stale-while-revalidate fetch strategy with offline fallback for `APP_SHELL` (`CACHE_NAME`) plus a separate `STUDY_DATA_CACHE` for lazy `data/study-*` packs so app shell bumps preserve downloaded offline courses.

---

## 3. Key Data Formats & Mechanisms

### Compact Question & Replay Encoding
Both Firebase replay records (`/replays/$configId/$userId/q` for `1min` and `/timeReplays/$configId/$userId/q` for `all`, with legacy `/leaderboards/$configId/$userId/questions` fallback) and base64url `?replay=` URLs use a compact array tuple per question (`COMPACT_OPS = ['+', '-', '×', '÷', '?']`). For Time Attack replays, the `?replay=` JSON payload also includes `m: 'all'` and `n: targetCount` (and `o.n` on Ghost Race opponent payloads):

- **Math Questions (`opIdx` in `0..3`)**:
  - Format: `[a, opIdx, b, missingIndex, durationMs, wrongAnswers?]`
  - `c` is derived deterministically from `a (COMPACT_OPS[opIdx]) b`.
  - `missingIndex` (`0`, `1`, or `2`) indicates which slot in `a op b = c` was hidden.
- **2-Choice Quiz Questions (`opIdx === 4`, i.e. `'?'`)**:
  - Format: `[qIdx, 4, dIdx, choiceOrder, durationMs, wrongAnswers?]`
  - `qIdx` is the index of the item in `cfg.items` (`[prompt, expectedAnswer, ...]`).
  - `dIdx` depends on `cfg.distractorMode`:
    - Default / `'pos_pool'`: index of the distractor item in `cfg.items` (uses `cfg.items[dIdx][1]`; `'pos_pool'` samples from items sharing `cfg.items[qIdx][2]` POS tag).
    - `'explicit'`: index into the item's own distractor list `cfg.items[qIdx][2]` (must **not** be shifted when `dIdx === qIdx` in `normalizeQuestionRecord()` or `decodeCompactQuestionsList()`). Optional `ruleNote` lives at `cfg.items[qIdx][3]` and renders in Progress & Review.
  - `choiceOrder` (`0` or `1`) indicates whether the correct answer appeared on button `0` (`[expected, distractor]`) or button `1` (`[distractor, expected]`).

### Firebase Realtime Database & Per-User Write Protection
- **Database URL**: `https://math-leaderboard-122f4-default-rtdb.europe-west1.firebasedatabase.app`
- **Split Leaderboard & Replay Storage**:
  - **1-Min (`1min`)**: `/leaderboards/$configId/$userId` stores slim score metadata (`userId`, `username`, `score`, `right`, `wrong`, `durationMs`, `updatedAt`, and `hasReplay: true` when a replay exists); `/replays/$configId/$userId` stores `{ updatedAt, q }`, fetched lazily when a user opens a replay (`fetchRemoteReplayQuestions()`). Inline `questions` on `/leaderboards/...` is kept only as a fallback if `/replays` writes are rejected.
  - **Time Attack (`all`)**: `/timeLeaderboards/$configId/$userId` stores slim time-trial metadata (`userId`, `username`, `durationMs`, `right`, `wrong`, `targetCount`, `updatedAt`, and `hasReplay: true`); `/timeReplays/$configId/$userId` stores `{ updatedAt, q }`. `database.rules.json` enforces `500 <= durationMs <= 1800000`, `targetCount === 60` (preserving existing `targetCount` during unchanged-time updates like username renames), `right === targetCount`, and that `durationMs` only decreases or stays equal.
- **Ownership Verification without Auth Popups**:
  - Every local user on a device gets a random secret token (`sec_<uuid>`) stored in `localStorage` (`math_user_secrets_v1`).
  - `/userSecrets/$userId` has `.read: false` and only permits writes if `!data.exists()` (claiming a new user ID) or `newData.child('token').val() === data.child('token').val()`.
  - Updating or deleting `/leaderboards/$configId/$userId`, `/replays/$configId/$userId`, `/timeLeaderboards/$configId/$userId`, and `/timeReplays/$configId/$userId` is performed via an atomic root `PATCH /.json` that simultaneously updates `/userSecrets/$userId` (`{ token, proof: "${token}_${updatedAt}" }`, or `"${token}_delete_${timestamp}"` on deletion) alongside the target leaderboard and replay nodes. `database.rules.json` verifies that the secret token matches, the `proof` changed from the previous value, and leaderboard scores only increase (or Time Attack `durationMs` only decreases) or stay equal.

### URL Deep Links & Address Bar Hygiene
- Share helpers (`copyReplayLink`, `copyConfigLink`, `copyUserPageLink`) build links using `getShareBaseUrl()` (`https://math-leaderboard.vercel.app/` when on `github.io`), appending `&mode=all` when in Time Attack mode.
- When a visitor opens `?config=<configId>`, `?user=<userId>&u=<username>`, or `?mode=all|1min`:
  - `initConfigs()` / `checkUrlReplayOnLoad()` applies the mode/config or opens `#user-view` (in the requested mode), saves the active config/mode to `localStorage`, and immediately clears the query string from the address bar via `window.history.replaceState({}, '', window.location.pathname)`. This prevents users from accidentally sharing a stale `?config=` URL later or resetting their selected config on page reload.
- Replay action buttons (`⚔️ Race` and `🔗 Share Replay`) are intentionally kept inside the Replay view banner (`#replay-result-banner`) rather than duplicated across leaderboard/profile rows; leaderboard and profile rows show only `▶` to open the replay.

---

## 4. Maintenance Checklist for Future Changes

1. **Adding New Quiz or Study Configs**:
   - Add raw dataset arrays to `data/quiz-datasets.js` (general quizzes) or a dedicated pack file such as `data/study-<learn>-<cefr>-core.js` and `data/study-<learn>-<cefr>-<with>.js` (lazy-loaded on demand via `ensureStudyConfigLoaded()` in `js/quiz-data.js`, **not** statically loaded in `index.html` or `sw.js` `APP_SHELL`).
   - Add general quiz labels to `QUIZ_CONFIG_LABELS` / `getMiniPartLabel()` in `lib/config-labels.js` and preview samples to `QUIZ_PREVIEW_SAMPLES` in `lib/og/common.js`.
   - For Study courses, add the course entry (including `helperScripts`, optional `nounArticlePattern` and `partDefs` overrides) to `STUDY_COURSES_META` in `lib/study-meta.js` and its OG preview samples to `STUDY_OG_SAMPLES_BY_COURSE` in `lib/study-og-samples.js`, and have the core file self-register into `globalThis.STUDY_COURSE_REGISTRY["<learn>_<cefr>"]` (no edits needed in `js/quiz-data.js`). Keep monolingual `ruleNote`s in ultra-short symbolic format.
2. **Study Language Authoring Conventions**:
   - **Self-registration**: Each `data/study-<learn>-<cefr>-core.js` registers `{ vocabCore, verbs, grammar, phrasesCore, packs, articles | buildArticles }` onto `globalThis.STUDY_COURSE_REGISTRY["<learn>_<cefr>"]`, and each `data/study-<learn>-<cefr>-<with>.js` attaches its `{ code, vocab, phrases }` object onto the core's `PACKS` object.
   - **Gendered nouns & Articles track**: For gendered languages (e.g. `de`, `fr`, `es`, `pt`), include the definite article directly in `VOCAB_CORE` nouns (`der/die/das`, `le/la/l'/les`, `el/la/los/las`, `o/a/os/as`) with a plural/gender `hint` so `Articles & Gender` can either derive from `VOCAB_CORE` + targeted contrasts via a lazy-loaded `helperScripts` module or supply an explicit `articles` array (like `en`).
   - **Discontinuous cloze blanks**: Use multiple `___` slots in the prompt paired with `...`-separated answers (e.g., `"Je ___ mange ___ de viande."` with `"ne ... pas"`), which `fillClozePromptHtml()` renders into separate highlighted slots in Review/Replay.
   - **Validation & Tests**: Always run `npm test` (which runs both `npm run validate:study` and `npm run test:smoke`) after adding or editing any Study course, translation pack, or core runtime/OG script.
3. **Bumping Service Worker Cache**:
   - Whenever modifying `index.html`, `style.css`, `assets/icons/*`, `data/*`, or `js/*`, increment `CACHE_NAME` in `sw.js` so returning PWA users receive the updated assets immediately.
4. **Testing Locally**:
   - Run `./serve.sh` (defaults to ports `8000` for the app and `8001` for OG previews, or `./serve.sh <appPort> [ogPort]`) to start the static server and, when `node_modules/@vercel/og` is installed, the auto-reloading OG preview gallery (`scripts/preview-og.mjs`).
   - You can also run `node --watch scripts/preview-og.mjs` (or `npm run preview:og`) standalone.
