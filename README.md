# 1-Minute Quiz (Math, Geography, Language, Study & Other)

Mobile-friendly quiz game with **60-second sprints (`⏱️ 1-Min`)** and **Time Attack (`🏁 60 Qs`)** across both **2-Choice (`👆 2-Choice`)** and **Typed Answer (`⌨️ Type`)** input modes, covering **Math**, **Geography** (193 UN member states & 26 Swiss cantons), **Language** (words, emojis, synonyms, antonyms, idioms & spoken alphabet/numbers), **Study** (CEFR language proficiency tracks — German, English, Portuguese, Spanish & French A1 & A2 with German, English, Brazilian Portuguese, Spanish & French), and **Other** (118 chemical elements & Morse code) with multi-user support, practice mode, interactive replays, ghost races, global stats, and global leaderboards backed by Firebase Realtime Database.

- **Play**: **https://kssilveira.github.io/math-leaderboard/**
- **Android App (Google Play Closed Testing)**:
  1. **Join Tester Group**: **https://groups.google.com/g/1-min-math-testers**
  2. **Join on Android**: **https://play.google.com/store/apps/details?id=io.github.kssilveira.twa**
  3. **Join on the Web**: **https://play.google.com/apps/testing/io.github.kssilveira.twa**
- **Share URL** (live Open Graph previews + redirect to GitHub Pages): **https://math-leaderboard.vercel.app/**

  [![Root OG Image](https://math-leaderboard.vercel.app/api/og?v=4)](https://math-leaderboard.vercel.app)

- **Example Game Leaderboard (`+ − (0..10, 0..10, 0..20)`)**: click on the image below

  [![Main Config OG Image](https://math-leaderboard.vercel.app/api/og?config=cfg_add-sub_0_10_0_10_0_20)](https://math-leaderboard.vercel.app/?config=cfg_add-sub_0_10_0_10_0_20)

- **Example Replay (`kaue: 60`)**: click on the image below

  [![Replay OG Image](https://math-leaderboard.vercel.app/api/og?replay=eyJ1Ijoia2F1ZSIsImMiOiJjZmdfYWRkLXN1Yl8wXzEwXzBfMTBfMF8yMCIsInMiOjYwLCJyIjo2MCwidyI6MCwiZCI6NjAwMDIsInEiOltbMSwxLDEsMiwxMDc0XSxbMCwxLDAsMiw2ODddLFsxLDEsMSwyLDczMV0sWzEsMCw3LDEsOTIyXSxbMCwwLDgsMiw4NTVdLFswLDEsMCwwLDY5OV0sWzgsMSw1LDEsOTkzXSxbNywxLDIsMiw3OTVdLFswLDEsMCwyLDEwMzhdLFsxLDEsMCwyLDEzMzldLFsxMCwxLDgsMiw5NTRdLFsxLDEsMSwxLDE3OTJdLFs0LDEsNCwxLDExMTFdLFszLDAsNSwwLDEwMjRdLFsxMCwxLDEwLDAsOTIyXSxbMCwxLDAsMiw3MjFdLFsxLDAsNiwyLDk4Ml0sWzMsMCw1LDAsOTQ5XSxbNCwwLDMsMiw5NTddLFs4LDAsOCwyLDEwNzNdLFswLDAsMTAsMSw5NzZdLFswLDEsMCwwLDg1NF0sWzMsMCw2LDIsNzUwXSxbMiwwLDksMCwxMDA5XSxbOCwwLDEsMCwxMDMyXSxbNCwxLDQsMiw3NDZdLFs5LDAsMywxLDk1M10sWzAsMCw1LDIsODIxXSxbMiwxLDIsMiwxMDY3XSxbOSwwLDMsMSw4ODVdLFs0LDAsNCwwLDkzNV0sWzUsMSwwLDEsMTEzMV0sWzMsMSwwLDIsMTA1NF0sWzEwLDAsMiwyLDEwMTVdLFszLDAsMCwxLDkzNV0sWzUsMCw0LDIsNzg1XSxbNiwwLDcsMCwxMzM4XSxbMTAsMCw3LDIsMTg0Ml0sWzQsMSwzLDIsMTE3NF0sWzIsMSwxLDAsMTgzM10sWzcsMSwwLDIsOTc0XSxbNiwwLDEsMiwxMDQ0XSxbNSwwLDgsMiwxMTIyXSxbNywwLDEwLDAsMTEzNl0sWzEsMCw1LDIsODIyXSxbNywxLDIsMiw4NzJdLFs3LDAsMCwxLDEwMDldLFsxLDAsMCwyLDg3NF0sWzgsMSw3LDEsMTM4N10sWzIsMCwwLDIsODM3XSxbNCwxLDMsMiw4NjBdLFs4LDEsNSwyLDc2NF0sWzMsMSwyLDIsNzQzXSxbNywxLDUsMSw4NTNdLFs0LDEsMCwwLDg0OF0sWzYsMSwzLDEsODgxXSxbMiwwLDQsMiw4MzldLFs1LDAsNSwxLDc5Nl0sWzgsMCwzLDAsMTQxM10sWzEsMSwwLDAsNzczXV19)](https://math-leaderboard.vercel.app/?replay=eyJ1Ijoia2F1ZSIsImMiOiJjZmdfYWRkLXN1Yl8wXzEwXzBfMTBfMF8yMCIsInMiOjYwLCJyIjo2MCwidyI6MCwiZCI6NjAwMDIsInEiOltbMSwxLDEsMiwxMDc0XSxbMCwxLDAsMiw2ODddLFsxLDEsMSwyLDczMV0sWzEsMCw3LDEsOTIyXSxbMCwwLDgsMiw4NTVdLFswLDEsMCwwLDY5OV0sWzgsMSw1LDEsOTkzXSxbNywxLDIsMiw3OTVdLFswLDEsMCwyLDEwMzhdLFsxLDEsMCwyLDEzMzldLFsxMCwxLDgsMiw5NTRdLFsxLDEsMSwxLDE3OTJdLFs0LDEsNCwxLDExMTFdLFszLDAsNSwwLDEwMjRdLFsxMCwxLDEwLDAsOTIyXSxbMCwxLDAsMiw3MjFdLFsxLDAsNiwyLDk4Ml0sWzMsMCw1LDAsOTQ5XSxbNCwwLDMsMiw5NTddLFs4LDAsOCwyLDEwNzNdLFswLDAsMTAsMSw5NzZdLFswLDEsMCwwLDg1NF0sWzMsMCw2LDIsNzUwXSxbMiwwLDksMCwxMDA5XSxbOCwwLDEsMCwxMDMyXSxbNCwxLDQsMiw3NDZdLFs5LDAsMywxLDk1M10sWzAsMCw1LDIsODIxXSxbMiwxLDIsMiwxMDY3XSxbOSwwLDMsMSw4ODVdLFs0LDAsNCwwLDkzNV0sWzUsMSwwLDEsMTEzMV0sWzMsMSwwLDIsMTA1NF0sWzEwLDAsMiwyLDEwMTVdLFszLDAsMCwxLDkzNV0sWzUsMCw0LDIsNzg1XSxbNiwwLDcsMCwxMzM4XSxbMTAsMCw3LDIsMTg0Ml0sWzQsMSwzLDIsMTE3NF0sWzIsMSwxLDAsMTgzM10sWzcsMSwwLDIsOTc0XSxbNiwwLDEsMiwxMDQ0XSxbNSwwLDgsMiwxMTIyXSxbNywwLDEwLDAsMTEzNl0sWzEsMCw1LDIsODIyXSxbNywxLDIsMiw4NzJdLFs3LDAsMCwxLDEwMDldLFsxLDAsMCwyLDg3NF0sWzgsMSw3LDEsMTM4N10sWzIsMCwwLDIsODM3XSxbNCwxLDMsMiw4NjBdLFs4LDEsNSwyLDc2NF0sWzMsMSwyLDIsNzQzXSxbNywxLDUsMSw4NTNdLFs0LDEsMCwwLDg0OF0sWzYsMSwzLDEsODgxXSxbMiwwLDQsMiw4MzldLFs1LDAsNSwxLDc5Nl0sWzgsMCwzLDAsMTQxM10sWzEsMSwwLDAsNzczXV19)

- **Example Ghost Race Replay (`kaue: 57 vs Sharpfox🦊: 35`)**: click on the image below

  [![Race OG Image](https://math-leaderboard.vercel.app/api/og?replay=eyJ1Ijoia2F1ZSIsImMiOiJjZmdfYWRkLXN1Yl8wXzEwXzBfMTBfMF8yMCIsInMiOjU3LCJyIjo1NywidyI6MCwiZCI6NjAwMDQsInEiOltbMTAsMSwwLDIsMTI1MF0sWzYsMSwxLDEsMTE2N10sWzAsMSwwLDEsNjc0XSxbNywxLDIsMiw4MTBdLFswLDAsOCwxLDk2MV0sWzEwLDAsOSwwLDEwNjRdLFswLDEsMCwyLDc1Ml0sWzUsMSw0LDEsODg0XSxbMSwwLDYsMSw5NDVdLFsxLDAsMywyLDg1MF0sWzcsMSw1LDIsODQ2XSxbOCwwLDksMCwyMzI5XSxbMywxLDMsMiw5ODJdLFs3LDAsMSwyLDkwNl0sWzcsMSw0LDAsMTI3OF0sWzYsMCw2LDAsNzkxXSxbNiwwLDcsMCwxNzUzXSxbNCwxLDQsMCw4NjVdLFs0LDAsMCwxLDk0M10sWzEwLDAsMywxLDc2NF0sWzAsMCw4LDAsODQwXSxbMCwwLDIsMCwxMTA3XSxbMTAsMCw3LDEsOTQwXSxbMCwxLDAsMCw3NzZdLFs1LDEsNSwyLDc2OF0sWzYsMCwxMCwxLDExOTddLFszLDAsMTAsMiwxMTEyXSxbMCwwLDMsMCwxMzAyXSxbNCwwLDUsMiw4MzZdLFswLDEsMCwxLDgwMF0sWzgsMCw0LDAsOTU5XSxbOSwwLDgsMiwxMTc1XSxbMCwwLDksMiw4OTJdLFs1LDEsMywyLDExNjNdLFs1LDEsNCwxLDEwMzVdLFsxLDAsMiwyLDgxMV0sWzgsMCwxLDEsMTg2OF0sWzIsMSwyLDEsMTQxMV0sWzgsMCw4LDAsODk2XSxbMTAsMSw4LDIsODQ5XSxbNiwxLDEsMiw3ODldLFs0LDEsMSwxLDg4MV0sWzEsMCwxLDIsOTk0XSxbNywwLDEwLDAsOTAxXSxbMywwLDksMCwxMTM2XSxbNiwxLDEsMCwxNDcxXSxbMSwxLDAsMSwxNzg4XSxbOSwxLDMsMiw5MTFdLFswLDAsNywxLDEyNjBdLFs0LDAsMiwyLDg5NV0sWzgsMCwwLDEsODY3XSxbMywxLDMsMiw4MzJdLFs4LDAsNCwwLDEwMjZdLFs4LDEsNSwxLDEwMTJdLFs4LDEsMiwxLDk0NF0sWzgsMCw1LDAsMTA5OV0sWzIsMSwyLDIsODM3XV0sIm8iOnsidSI6IlNoYXJwZm948J-miiIsInMiOjM1LCJyIjozNSwidyI6MCwiZCI6NjAyMjUsInEiOltbMTAsMSwwLDIsMjA2NF0sWzYsMSwxLDEsMTYwNF0sWzAsMSwwLDEsOTAxXSxbNywxLDIsMiwxNDYwXSxbMCwwLDgsMSwxMzA1XSxbMTAsMCw5LDAsMTg4MF0sWzAsMSwwLDIsMTAwM10sWzUsMSw0LDEsMTUxMV0sWzEsMCw2LDEsMTgwMl0sWzEsMCwzLDIsMTI4NF0sWzcsMSw1LDIsMTMzMF0sWzgsMCw5LDAsNjI4NV0sWzMsMSwzLDIsMTIzMl0sWzcsMCwxLDIsMTI3OV0sWzcsMSw0LDAsMjUxOV0sWzYsMCw2LDAsMTE0NV0sWzYsMCw3LDAsMjU4Nl0sWzQsMSw0LDAsMTI5OF0sWzQsMCwwLDEsMTUzMF0sWzEwLDAsMywxLDEwMThdLFswLDAsOCwwLDIyODJdLFswLDAsMiwwLDEyNDhdLFsxMCwwLDcsMSwxMjg0XSxbMCwxLDAsMCw4NjVdLFs1LDEsNSwyLDk4Ml0sWzYsMCwxMCwxLDMwNDZdLFszLDAsMTAsMiwxOTM1XSxbMCwwLDMsMCwxNTI2XSxbNCwwLDUsMiwxNDg5XSxbMCwxLDAsMSw4NjVdLFs4LDAsNCwwLDE1MzBdLFs5LDAsOCwyLDI2MDFdLFswLDAsOSwyLDEzMTNdLFs1LDEsMywyLDE3ODVdLFs1LDEsNCwxLDE0NDJdXX19)](https://math-leaderboard.vercel.app/?replay=eyJ1Ijoia2F1ZSIsImMiOiJjZmdfYWRkLXN1Yl8wXzEwXzBfMTBfMF8yMCIsInMiOjU3LCJyIjo1NywidyI6MCwiZCI6NjAwMDQsInEiOltbMTAsMSwwLDIsMTI1MF0sWzYsMSwxLDEsMTE2N10sWzAsMSwwLDEsNjc0XSxbNywxLDIsMiw4MTBdLFswLDAsOCwxLDk2MV0sWzEwLDAsOSwwLDEwNjRdLFswLDEsMCwyLDc1Ml0sWzUsMSw0LDEsODg0XSxbMSwwLDYsMSw5NDVdLFsxLDAsMywyLDg1MF0sWzcsMSw1LDIsODQ2XSxbOCwwLDksMCwyMzI5XSxbMywxLDMsMiw5ODJdLFs3LDAsMSwyLDkwNl0sWzcsMSw0LDAsMTI3OF0sWzYsMCw2LDAsNzkxXSxbNiwwLDcsMCwxNzUzXSxbNCwxLDQsMCw4NjVdLFs0LDAsMCwxLDk0M10sWzEwLDAsMywxLDc2NF0sWzAsMCw4LDAsODQwXSxbMCwwLDIsMCwxMTA3XSxbMTAsMCw3LDEsOTQwXSxbMCwxLDAsMCw3NzZdLFs1LDEsNSwyLDc2OF0sWzYsMCwxMCwxLDExOTddLFszLDAsMTAsMiwxMTEyXSxbMCwwLDMsMCwxMzAyXSxbNCwwLDUsMiw4MzZdLFswLDEsMCwxLDgwMF0sWzgsMCw0LDAsOTU5XSxbOSwwLDgsMiwxMTc1XSxbMCwwLDksMiw4OTJdLFs1LDEsMywyLDExNjNdLFs1LDEsNCwxLDEwMzVdLFsxLDAsMiwyLDgxMV0sWzgsMCwxLDEsMTg2OF0sWzIsMSwyLDEsMTQxMV0sWzgsMCw4LDAsODk2XSxbMTAsMSw4LDIsODQ5XSxbNiwxLDEsMiw3ODldLFs0LDEsMSwxLDg4MV0sWzEsMCwxLDIsOTk0XSxbNywwLDEwLDAsOTAxXSxbMywwLDksMCwxMTM2XSxbNiwxLDEsMCwxNDcxXSxbMSwxLDAsMSwxNzg4XSxbOSwxLDMsMiw5MTFdLFswLDAsNywxLDEyNjBdLFs0LDAsMiwyLDg5NV0sWzgsMCwwLDEsODY3XSxbMywxLDMsMiw4MzJdLFs4LDAsNCwwLDEwMjZdLFs4LDEsNSwxLDEwMTJdLFs4LDEsMiwxLDk0NF0sWzgsMCw1LDAsMTA5OV0sWzIsMSwyLDIsODM3XV0sIm8iOnsidSI6IlNoYXJwZm948J-miiIsInMiOjM1LCJyIjozNSwidyI6MCwiZCI6NjAyMjUsInEiOltbMTAsMSwwLDIsMjA2NF0sWzYsMSwxLDEsMTYwNF0sWzAsMSwwLDEsOTAxXSxbNywxLDIsMiwxNDYwXSxbMCwwLDgsMSwxMzA1XSxbMTAsMCw5LDAsMTg4MF0sWzAsMSwwLDIsMTAwM10sWzUsMSw0LDEsMTUxMV0sWzEsMCw2LDEsMTgwMl0sWzEsMCwzLDIsMTI4NF0sWzcsMSw1LDIsMTMzMF0sWzgsMCw5LDAsNjI4NV0sWzMsMSwzLDIsMTIzMl0sWzcsMCwxLDIsMTI3OV0sWzcsMSw0LDAsMjUxOV0sWzYsMCw2LDAsMTE0NV0sWzYsMCw3LDAsMjU4Nl0sWzQsMSw0LDAsMTI5OF0sWzQsMCwwLDEsMTUzMF0sWzEwLDAsMywxLDEwMThdLFswLDAsOCwwLDIyODJdLFswLDAsMiwwLDEyNDhdLFsxMCwwLDcsMSwxMjg0XSxbMCwxLDAsMCw4NjVdLFs1LDEsNSwyLDk4Ml0sWzYsMCwxMCwxLDMwNDZdLFszLDAsMTAsMiwxOTM1XSxbMCwwLDMsMCwxNTI2XSxbNCwwLDUsMiwxNDg5XSxbMCwxLDAsMSw4NjVdLFs4LDAsNCwwLDE1MzBdLFs5LDAsOCwyLDI2MDFdLFswLDAsOSwyLDEzMTNdLFs1LDEsMywyLDE3ODVdLFs1LDEsNCwxLDE0NDJdXX19)

- **Example User Profile Page (`kaue`)**: click on the image below

  [![User Profile OG Image](https://math-leaderboard.vercel.app/api/og?user=9c16aad2-0d18-4e01-a4ce-985932e5dd02&u=kaue)](https://math-leaderboard.vercel.app/?user=9c16aad2-0d18-4e01-a4ce-985932e5dd02&u=kaue)

- **Example Global Stats Page**: click on the image below

  [![Global Stats OG Image](https://math-leaderboard.vercel.app/api/og?stats=1)](https://math-leaderboard.vercel.app/?stats=1)

## Features

- **Multi-User Support**:
  - Generates a random username saved in `localStorage`, editable anytime in the header.
  - Add (`+ User`), switch, and delete (`✕`) users so multiple people can play on the same device.
  - Users are shared across all game configurations and leaderboards.
- **Five Categories (`🔢 Math`, `🌍 Geo`, `💬 Lang`, `🎓 Study`, `🧩 Other`) Sorted by Popularity**:
  - **🔢 Math**:
    - Default game: `+ − (0..10, 0..10, 0..20)`.
    - Create new math configurations (`+ Game`) with any subset of operators (`+`, `−`, `×`, `÷`) and integer `min`/`max` constraints on each of the 3 numbers (with division restricted to exact integers).
  - **🌍 Geography (32 built-in configs — 193 UN Member States & 26 Swiss Cantons)**:
    - **🌐 World (`12` configs — 193 UN Member States, 4 continent sets)**: `Flag ↔ Country`, `Country ↔ Capital`, `Flag ↔ Capital`, `Map ↔ Country`, `Map ↔ Flag`, and `Map ↔ Capital` with Natural Earth context maps showing neighboring countries.
    - **🇨🇭 Switzerland (`20` configs — 26 Cantons, 4 regional sets: `West`, `North & Plateau`, `Central`, `East & South`)**: All directed pairs across official square canton flags, local canton names, 2-letter codes, capitals, and swisstopo maps.
  - **💬 Language & Wordplay (70 built-in configs across `🇬🇧 EN`, `🇧🇷 PT`, `🇪🇸 ES`, `🇫🇷 FR` & `🇩🇪 DE`)**:
    - All 20 directed translation pairs across English, Portuguese, Spanish, French, and German (1,000 most common words each).
    - `😀 Emoji ↔ Language` across all 5 languages (top 1,000 most used emojis).
    - `Word → Synonym` (300 pairs), `Word → Antonym` (300 pairs), and `Idiom ↔ Meaning` (200 idioms & phrasal verbs) for each language, using the unified **Learn** and **With** language filters (shared with Study) and 4 mini-sets per game.
    - `🔊 Audio ↔ Alphabet` (`Aa`–`Zz`, 4 sets) and `🔊 Audio ↔ Numbers` (`0`–`20`, 4 sets) across all 5 languages (20 configs) using Web Speech API audio prompts.
  - **🎓 Study (CEFR Tracks — German, English, Portuguese, Spanish & French A1 & A2)**:
    - Filterable by **Learn** (`🇩🇪 DE`, `🇬🇧 EN`, `🇧🇷 PT`, `🇪🇸 ES`, `🇫🇷 FR`), **With** (`🇩🇪 DE`, `🇬🇧 EN`, `🇧🇷 PT`, `🇪🇸 ES`, `🇫🇷 FR`), and **CEFR** (`A1`, `A2`), with tracks as games and thematic/topic splits as sets:
      - `Words` (`DE ↔ EN/PT/ES/FR` with 738 A1 & 717 A2 words; `EN ↔ PT/ES/FR/DE` with 720 A1 & 717 A2 words; `PT ↔ EN/ES/FR/DE` with 720 A1 & 717 A2 words; `ES ↔ EN/PT/FR/DE` with 720 A1 & 717 A2 words; `FR ↔ EN/PT/ES/DE` with 720 A1 & 717 A2 words; part-of-speech–matched distractors across 7 thematic sets per level).
      - `Grammar` (214 A1 & 215 A2 German; 215 A1 & 215 A2 English; 215 A1 & 215 A2 Portuguese; 215 A1 & 215 A2 Spanish; 215 A1 & 215 A2 French cloze & structure drills with rule notes across 5 topic sets per level).
      - `Verbs & Conjugation / Tenses` (188 A1 & 190 A2 German; 192 A1 & 192 A2 English; 192 A1 & 192 A2 Portuguese; 192 A1 & 192 A2 Spanish; 192 A1 & 192 A2 French drills across 4 sets per level).
      - `Articles & Gender / Prepositions` (454 A1 & 501 A2 German noun-gender + case drills; 200 A1 & 200 A2 English article & preposition drills; 467 A1 & 425 A2 Portuguese noun-gender, contractions & crase drills; 428 A1 & 367 A2 Spanish noun-gender, contractions, stressed `a-` & neuter `lo` drills; 443 A1 & 353 A2 French noun-gender, `au`/`du`/partitives/`l’` & zero-article drills across 4 sets per level).
      - `Phrases` (`DE ↔ EN/PT/ES/FR` with 106 A1 & 108 A2 phrases; `EN ↔ PT/ES/FR/DE` with 108 A1 & 108 A2 phrases; `PT ↔ EN/ES/FR/DE` with 108 A1 & 108 A2 phrases; `ES ↔ EN/PT/FR/DE` with 108 A1 & 108 A2 phrases; `FR ↔ EN/PT/ES/DE` with 108 A1 & 108 A2 functional everyday phrases in both directions across 4 sets per level).
    - Features highlighted inline cloze blanks (`___`) during play, Web Speech API pronunciation (`🔊` listen button and `Auto` toggle in Practice mode), and concise grammar rule notes in **Progress & Review**.
  - **🧩 Other (4 built-in configs — Chemical Elements & Morse Code)**:
    - `Symbol → Element` (`Au` → `Gold`) and `Element → Symbol` (`Gold` → `Au`) across all 118 IUPAC elements.
    - `Morse → Character` (`• • •` → `S`) and `Character → Morse` (`S` → `• • •`) across all 36 International Morse Code characters (`A–Z`, `0–9`).
  - Topics are sorted by their maximum leaderboard size, and within each category, game configurations are sorted by popularity (leaderboard size), with a **`▾ All (N)` / `▴ Less`** toggle to expand the list vertically across multiple rows instead of scrolling horizontally.
- **Four Game Modes (`⏱️ 1-Min` & `🏁 60 Qs` × `👆 2-Choice` & `⌨️ Type`)**:
  - **⏱️ 1-Min**: 60-second sprint scored as `total right - total wrong` (ending a game early also saves the current score).
  - **🏁 60 Qs (Time Attack)**: Shuffled deck of 60 questions in the selected game/set (cycling balanced shuffled passes if the set has fewer than 60 unique items, 30-minute max), timed by stopwatch with a **`+3s` penalty per wrong answer** (and missed 2-choice questions requeued at the end of the deck), ranked by fastest total time (`durationMs`, tie-broken by fewer mistakes); quitting early saves locally for review without ranking.
  - **⌨️ Typed Answer Mode (`Input: 👆 2-Choice | ⌨️ Type`)**:
    - Available for all **267** text-, number-, and Morse-answer quiz configs (**1,585** including mini-sets) across both `⏱️ 1-Min` and `🏁 60 Qs`.
    - Mobile-friendly on-screen keyboard (QWERTY, `0–9` numeric grid for Audio Numbers, 3-key `•` / `−` / `⌫` Morse pad, plus `—` for zero-article Study tracks) alongside physical keyboard support.
    - Restricts active keys to valid next letters in the current game's answer pool, matches accent-insensitively on the prefix of **any word** (e.g., skipping articles), auto-submits as soon as the prefix uniquely identifies the answer (no `Enter` key needed), and clears to retry in place on wrong keystrokes without skip or reveal (`+3s` penalty flash in `🏁 60 Qs`).
  - **Math & 2-Choice Controls**: Math games randomly hide one of the 3 numbers (`a op b = c`) with an on-screen 3-column numeric keypad and physical keyboard support; right answers auto-advance, wrong answers stay visible until a new answer starts being typed, and every game ends with a celebratory confetti & score-pop animation.
  - **🔊 Zero-Asset Sound Effects & Haptics**: Web Audio API synthesis + `navigator.vibrate` (soft click on keypad press, ascending streak chime on right answers, descending buzz + phone vibration on wrong answers, final 5-second countdown ticks, and a victory chord on game end), with a persistent `🔊`/`🔇` toggle in the header.
  - **🌙 Dark Mode (`☀️`/`🌙` Toggle)**: Defaults to system `prefers-color-scheme` with a zero-flash header toggle persisted in `localStorage` (`math_theme_v1`) and dynamic `<meta name="theme-color">` status bar coloring.
  - **📱 Landscape Mode Toggle**: Per-game orientation toggle next to Play (and during gameplay) for playing in portrait or landscape.
- **Practice Mode (`Practice Weak & Slow`)**:
  - Prioritizes questions from past games that had mistakes or took the longest average time.
  - Shows a `Last:` badge above the equation with previous wrong attempts and running average duration.
  - Updates per-question stats without submitting practice scores to the global leaderboard.
- **My Ranks & Scores**:
  - Collapsible overview card following both the active timing mode (`⏱️ 1-Min` scores or `🏁 60 Qs` fastest times) and input mode (`👆 2-Choice` or `⌨️ Type`), showing your ranks and best performances across games with **All** / **Full Games** / **Mini Games** scope tabs, **🎯 Play Next**, **🏆 By Rank**, and **📈 By Score** sorting, multi-facet `🎛️ Filters` (Topic, Learn, With, Lang Type, CEFR, Study Track, Geo Region/Type, Other) plus **`⚔️ Non-empty & not #1`** (to surface non-empty leaderboards where you are not sole `#1`), pagination, and **🔗 Share My Page**.
- **Progress & Review**:
  - Collapsible section (collapsed by default so first-time visitors see the leaderboard immediately, with expand/collapse state saved in `localStorage`).
  - **Progress Chart**: Plots `Score`, `Right`, and cumulative `Best` across past games in `⏱️ 1-Min` mode, or `Time (s)` and `Best (s)` in `🏁 60 Qs` mode.
  - **Review Tabs**:
    - **Mistakes & Slowest**: Questions from the last game sorted by mistakes first, then slowest time.
    - **Order Played**: Questions from the last game in the exact order played.
    - **To Practice**: All tracked questions across past games with running average duration and mistake history.
- **Interactive Replays, Ghost Race Mode & Shareable Links**:
  - Watch step-by-step replays (`▶` / `▶ Replay`) of your last game, your best game, or any player's best game on the global leaderboard or a player profile (`1×` / `2×` / `4×` speed, pause/resume, restart, top score/time summary banner, and live question log) across all 4 modes (`1min`, `all`, `1min_type`, `all_type`).
  - **⚔️ Ghost Race Mode**: Open any replay via `▶` / `▶ Replay` and tap **`⚔️ Race`** in the replay banner to play that exact sequence of questions yourself against a live split counter (`⚔️ You: 18 vs Player: 16 | +2` in `1-Min`, or live progress & completion-time comparison in `60 Qs`) without affecting the ranked leaderboard.
  - **Head-to-Head Race Replays**: Replays of Ghost Races show a head-to-head outcome banner, both players' live scores or completion progress, the opponent's live equation & typed digits (`#race-opp-eq`), and an interactive **Score Timeline Chart** (`#replay-race-chart`) with green/red lead-deficit shading.
  - **Interactive Replay Timeline Bar**: Scrub or tap anywhere along the replay timeline or score chart (with green right-answer and red wrong-answer markers, or tap any question row in the log) to jump to any moment in the replay.
  - Includes a **Play** button at the top of the replay view so recipients of a shared replay can jump right into playing.
  - **🔗 Share Replay** (`🔗 Share Replay` inside the replay banner) copies a self-contained `?replay=...` URL (`https://math-leaderboard.vercel.app/?replay=...`).
- **Global Leaderboards, Player Profiles, Global Stats & Live Open Graph Previews**:
  - Each game configuration has separate paginated global leaderboards in Firebase Realtime Database for all 4 modes (`⏱️ 1-Min`, `🏁 60 Qs`, `⏱️ 1-Min ⌨️ Typed`, and `🏁 60 Qs ⌨️ Typed`) using standard competition ranking (tied scores/times share the same rank), with unified page navigation (also used by **My Ranks & Scores** and **Player Profile**), a pinned current-user row, `🎯 My Rank` page jump, and exact gap needed to tie/pass the next rank up.
  - **Player Profile Pages (`?user=<userId>&u=<username>`)**: Click any player's name on the leaderboard (or `👤 Page`) to open their full-screen Player Profile with both `⏱️ 1-Min` / `🏁 60 Qs` and `👆 2-Choice` / `⌨️ Type` toggles, **All** / **Full Games** / **Mini Games** tabs, and `🎛️ Filters` (including `⚔️ Non-empty & not #1`), plus pagination sorted by **🏆 By Rank**, **📈 By Score**, or **🎯 Play Next**, with direct links to each game config and `▶` replay buttons.
  - **Global Stats Page (`?stats=1`)**: Open **Stats** in the footer to view live cross-game analytics with mode tabs (`🌐 All Modes`, `⏱️ 1-Min`, `🏁 60 Qs`, `⌨️ 1-Min Typed`, `⌨️ 60 Qs Typed`), **All** / **Full Games** / **Mini Games** scope tabs, KPI cards (active leaderboards, unique & 7d/30d active users, ranked entries with replay & flawless counts, games played + custom Math configs, best-run answers & accuracy, and total best-run time), **By Mode** and **By Topic** breakdowns, a 12-week **Recent Personal Bests** activity chart, **Global Highlights** (`🔥 Popular`, `👑 Top Players`, `⚡ Records`, `🕒 Latest`) linking straight to leaderboards and player profiles, and **`🔗 Share Stats`** (preserving optional `?mode=1min|all|1min_type|all_type`).
  - **Shareable Game Configs & Mode Links (`?config=<configId>`, `?mode=all|1min_type|all_type`)**: Click `🔗` in the Leaderboard header to share a direct link to any game configuration's leaderboard (preserving `?mode=all`, `?mode=1min_type`, or `?mode=all_type`; defaults to `1min`).
  - `api/og.js` and `middleware.js` on Vercel serve dynamic `1200 × 630` Open Graph preview images for the multi-category home overview (`/api/og` and mode variants), live config leaderboards (`/api/og?config=...` across all 4 modes), player profile pages (`/api/og?user=...` across all 4 modes), global stats pages (`/api/og?stats=1` and mode variants), solo replays, and head-to-head Ghost Race replays (all 4 modes) while redirecting browsers to GitHub Pages so `localStorage` remains on a single domain.
- **Installable Phone App (PWA)**:
  - Includes a Web App Manifest (`manifest.json`), home-screen icons, safe-area inset padding, Android immersive fullscreen, a header `📲` install button, and an offline-capable Service Worker (`sw.js`).
  - **iPhone / iPad (Safari)**: Open `https://kssilveira.github.io/math-leaderboard/` → tap `📲` (or **Share** → **Add to Home Screen**).
  - **Android (Chrome)**: Open `https://kssilveira.github.io/math-leaderboard/` → tap `📲` (or **⋮ → Add to Home screen**).

## Total Content & Estimated Play Time

Playing every live full and mini game once across all five categories (**1,734 games** total — `300` full + `1,434` mini, including the **4** Math configs currently in Firebase `/configs.json`), with **1,585** quiz games (`267` full + `1,318` mini) also playable in **⌨️ Typed** mode:

| Category | Full Games | Mini Games | Total Games | ⌨️ Typed | ⏱️ 1-Min Mode | 🏁 60 Qs Questions | All 4 Modes *(at 1s/ans)* |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 🔢 **Math** *(live Firebase)* | 4 | 0 | 4 | — | 4 min | 240 | 8 min |
| 🌍 **Geo** | 32 | 128 | 160 | 90 | 2 hr 40 min | 9,600 | 8 hr 20 min |
| 💬 **Lang** | 70 | 280 | 350 | 275 | 5 hr 50 min | 21,000 | 20 hr 50 min |
| 🎓 **Study** | 190 | 1,010 | 1,200 | 1,200 | 20 hr 0 min | 72,000 | 80 hr 0 min |
| 🧩 **Other** | 4 | 16 | 20 | 20 | 20 min | 1,200 | 1 hr 20 min |
| **Total** | **300** | **1,434** | **1,734** | **1,585** | **28 hr 54 min** | **104,040** | **110 hr 38 min** |

- **👆 2-Choice (and Math):** **28 hr 54 min** in `⏱️ 1-Min` (`5 hr 0 min` full + `23 hr 54 min` mini) + **28 hr 54 min** in `🏁 60 Qs` @ 1s/answer (`104,040` Qs) = **57 hr 48 min** *(2 days, 9 hr, 48 min)*.
- **⌨️ Typed (`1,585` eligible quiz games):** **26 hr 25 min** in `⏱️ 1-Min` + **26 hr 25 min** in `🏁 60 Qs` @ 1s/answer (`95,100` Qs) = **52 hr 50 min** *(2 days, 4 hr, 50 min)*.
- **All 4 modes combined (`6,638` runs):** **110 hr 38 min** *(4 days, 14 hr, 38 min)* of active gameplay, excluding navigation between rounds or extra time/penalties from wrong answers.

### By Spoken Languages (0–5)

Because `💬 Lang` and `🎓 Study` span 5 languages (`EN`, `PT`, `ES`, `FR`, `DE`), active play time (`2 min` per game across `⏱️ 1-Min` + `🏁 60 Qs` in 2-Choice/Math, or up to `4 min` when including ⌨️ Typed `@ 1s/ans`) varies by how many of those languages a player speaks on top of the **184** baseline games (`🔢 Math` + `🌍 Geo` + `🧩 Other`; `110` typed-eligible → `6 hr 8 min` in 2-Choice/Math, `9 hr 48 min` across all 4 modes):

| Spoken Langs | Without 🎓 Study *(Games · 2-Choice / All 4 Modes)* | With 🎓 Study — Known Langs *(Games · 2-Choice / All 4 Modes)* | With 🎓 Study — Learning the Other `5−k` *(Games · 2-Choice / All 4 Modes)* |
| :---: | :---: | :---: | :---: |
| **0** | 184 · **6 hr 8 min** / **9 hr 48 min** | 184 · **6 hr 8 min** / **9 hr 48 min** | 184 · **6 hr 8 min** / **9 hr 48 min** |
| **1** | 234 · **7 hr 48 min** / **12 hr 38 min** | 266 · **8 hr 52 min** / **14 hr 46 min** | 570 · **19 hr 0 min** / **35 hr 2 min** *(4 courses)* |
| **2** | 294 · **9 hr 48 min** / **16 hr 8 min** | 462 · **15 hr 24 min** / **27 hr 20 min** | 546 · **18 hr 12 min** / **32 hr 56 min** *(3 courses)* |
| **3** | 364 · **12 hr 8 min** / **20 hr 18 min** | 772 · **25 hr 44 min** / **47 hr 30 min** | 532 · **17 hr 44 min** / **31 hr 30 min** *(2 courses)* |
| **4** | 444 · **14 hr 48 min** / **25 hr 8 min** | 1,196 · **39 hr 52 min** / **75 hr 16 min** | 528 · **17 hr 36 min** / **30 hr 44 min** *(1 course)* |
| **5** | 534 · **17 hr 48 min** / **30 hr 38 min** | 1,734 · **57 hr 48 min** / **110 hr 38 min** | 534 · **17 hr 48 min** / **30 hr 38 min** *(0 new)* |

- **Without `🎓 Study`:** Each spoken language adds `50` monolingual `💬 Lang` games (`35` typed-eligible) and each ordered pair adds `5` translation games (all typed-eligible) — $5k^2 + 45k$ games ($5k^2 + 30k$ typed-eligible).
- **With `🎓 Study` (Known Langs):** Playing only configs where both `Learn` and `With` are spoken adds `32` monolingual + `52` paired A1+A2 games per ordered pair ($52k^2 - 20k$ games, all typed-eligible).
- **With `🎓 Study` (Learning the Other `5−k`):** Using 1 spoken language as `With` to study the remaining unlearned languages adds `84` games (`5,040` Qs, all typed-eligible) per target language, peaking at $k = 1$ (`570` games, `481` typed-eligible).

## Running Locally

```bash
./serve.sh
```

`./serve.sh` serves the static app (default port `8000`) and, when `@vercel/og` is installed (`npm install`), also launches the auto-reloading OG preview server (`scripts/preview-og.mjs` on port `8001`).

Run Study dataset validation and runtime smoke tests with:

```bash
npm test
```
