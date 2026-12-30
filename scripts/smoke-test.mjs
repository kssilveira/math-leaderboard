import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  STUDY_COURSES_META,
  STUDY_LANGUAGE_META,
  STUDY_CEFR_ORDER,
  resolveStudyConfigIdAlias,
  getStudyOgHomeBadge,
} from '../lib/study-meta.js';
import {
  formatConfigId,
  getMiniPartLabel,
  resolveConfigIdAlias,
} from '../lib/config-labels.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

let passedCount = 0;

function runCheck(name, fn) {
  fn();
  passedCount += 1;
  console.log(`  [PASS] ${name}`);
}

async function runAsyncCheck(name, fn) {
  await fn();
  passedCount += 1;
  console.log(`  [PASS] ${name}`);
}

function readRoot(relPath) {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

function extractTopLevelDecls(source) {
  const decls = [];
  const lines = source.split('\n');
  let depth = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (depth === 0) {
      const m = line.match(/^\s*(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/);
      if (m) decls.push(m[1]);
    }
    for (let j = 0; j < line.length; j++) {
      const ch = line[j];
      if (ch === '{') depth += 1;
      else if (ch === '}') depth = Math.max(0, depth - 1);
    }
  }
  return decls;
}

// 1. Script syntax & global collision check
const CLASSIC_CLIENT_SCRIPTS = [
  'js/geo-maps.js',
  'js/quiz-data.js',
  'js/quiz-engine.js',
  'js/typed-input.js',
  'js/audio-speech.js',
  'js/storage.js',
  'js/leaderboard.js',
  'js/firebase.js',
  'js/review.js',
  'js/overview.js',
  'js/stats.js',
  'js/replay.js',
  'js/game.js',
  'js/pwa-ui.js',
  'js/users.js',
  'js/configs.js',
  'js/app.js',
];

runCheck('Script syntax & global lexical non-collision check', () => {
  for (const rel of ['sw.js', ...CLASSIC_CLIENT_SCRIPTS]) {
    const code = readRoot(rel);
    new vm.Script(code, { filename: rel });
  }

  // Load extracted modules sequentially in one VM context to ensure no duplicate const/let/function errors
  const ctx = {
    window: {},
    globalThis: {},
    document: {},
    navigator: {},
    localStorage: { getItem: () => null, setItem: () => {} },
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);

  const extractedModules = [
    'js/quiz-engine.js',
    'js/typed-input.js',
    'js/audio-speech.js',
    'js/storage.js',
    'js/leaderboard.js',
    'js/firebase.js',
    'js/review.js',
    'js/overview.js',
    'js/stats.js',
    'js/replay.js',
    'js/game.js',
    'js/pwa-ui.js',
    'js/users.js',
    'js/configs.js',
  ];
  const moduleDecls = new Map();
  for (const rel of extractedModules) {
    const code = readRoot(rel);
    vm.runInContext(code, ctx, { filename: rel });
    for (const sym of extractTopLevelDecls(code)) {
      assert.equal(moduleDecls.has(sym), false, `Duplicate top-level symbol "${sym}" between ${moduleDecls.get(sym)} and ${rel}`);
      moduleDecls.set(sym, rel);
    }
  }

  const appDecls = new Set(extractTopLevelDecls(readRoot('js/app.js')));
  for (const [sym, modRel] of moduleDecls.entries()) {
    assert.equal(appDecls.has(sym), false, `Symbol "${sym}" from ${modRel} is still declared in js/app.js`);
  }
});

// 2. PWA / APP_SHELL integrity check
runCheck('PWA APP_SHELL & index.html script alignment', () => {
  const swSource = readRoot('sw.js');
  const appShellMatch = swSource.match(/const\s+APP_SHELL\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(appShellMatch, 'Could not locate APP_SHELL in sw.js');

  const appShellEntries = Array.from(appShellMatch[1].matchAll(/['"]([^'"]+)['"]/g)).map((m) => m[1]);
  assert.ok(appShellEntries.length > 0, 'APP_SHELL is empty');

  for (const entry of appShellEntries) {
    const cleanRel = entry === './' ? 'index.html' : entry.replace(/^\.\//, '');
    assert.ok(fs.existsSync(path.join(ROOT_DIR, cleanRel)), `APP_SHELL entry missing on disk: ${entry}`);
  }

  const appShellSet = new Set(appShellEntries.map((e) => (e === './' ? 'index.html' : e.replace(/^\.\//, ''))));
  const indexHtml = readRoot('index.html');
  const scriptSrcs = Array.from(indexHtml.matchAll(/<script[^>]*\bsrc=['"]([^'"]+)['"]/g)).map((m) => m[1]);
  assert.ok(scriptSrcs.length > 0, 'No <script src="..."> tags found in index.html');

  for (const src of scriptSrcs) {
    assert.ok(!src.startsWith('data/study-'), `index.html must not statically load ${src}`);
    assert.ok(appShellSet.has(src), `index.html script "${src}" missing from sw.js APP_SHELL`);
  }

  const htmlIds = Array.from(indexHtml.matchAll(/\bid=['"]([^'"]+)['"]/g)).map((m) => m[1]);
  const seenIds = new Set();
  for (const id of htmlIds) {
    assert.equal(seenIds.has(id), false, `Duplicate id "${id}" found in index.html`);
    seenIds.add(id);
  }

  // Verify translation opt-out so browser auto-translate never mutates quiz tokens (e.g. SO -> ALSO, UR -> Bist du)
  const htmlTagMatch = indexHtml.match(/<html\b[^>]*>/i);
  assert.ok(htmlTagMatch && /\btranslate=['"]no['"]/i.test(htmlTagMatch[0]) && /\bnotranslate\b/i.test(htmlTagMatch[0]), '<html> must declare translate="no" and class="notranslate"');
  assert.ok(/<meta\s+name=['"]google['"]\s+content=['"]notranslate['"]\s*>/i.test(indexHtml), '<meta name="google" content="notranslate"> missing from index.html');
  for (const id of ['quiz-prompt-group', 'quiz-choices', 'typed-answer-bar', 'quiz-keyboard', 'review-list', 'replay-log-list']) {
    const tagMatch = indexHtml.match(new RegExp(`<[^>]+\\bid=['"]${id}['"][^>]*>`, 'i'));
    assert.ok(tagMatch, `Missing #${id} in index.html`);
    assert.ok(/\btranslate=['"]no['"]/i.test(tagMatch[0]) && /\bnotranslate\b/i.test(tagMatch[0]), `#${id} must declare translate="no" and class="notranslate"`);
  }
});

// 3. OG metadata & config labels check
runCheck('OG home badge & Study config label aliases', () => {
  const badge = getStudyOgHomeBadge();
  for (const flag of ['🇩🇪', '🇬🇧', '🇧🇷', '🇪🇸', '🇫🇷']) {
    assert.ok(badge.includes(flag), `OG Home Study badge missing flag ${flag}: "${badge}"`);
  }
  assert.equal(badge.includes('+1'), false, `OG Home Study badge should not truncate to +1: "${badge}"`);

  const aliased = resolveConfigIdAlias('cfg_study_de_en_a1_grammar');
  assert.equal(aliased, 'cfg_study_de_de_a1_grammar');
  const label = formatConfigId('cfg_study_de_en_a1_grammar');
  assert.ok(label.includes('Grammar'), `Unexpected formatted label for alias: "${label}"`);
  assert.equal(getMiniPartLabel('cfg_study_fr_en_a1_vocab_fr_en', 1), '⏰ Basics & Time');
});

// 4–9. Runtime VM harness across quiz-data, quiz-engine, audio-speech, and replay
const rt = {
  STUDY_COURSES_META,
  STUDY_LANGUAGE_META,
  STUDY_CEFR_ORDER,
  resolveStudyConfigIdAlias,
  resolveConfigIdAlias: resolveStudyConfigIdAlias,
  COMPACT_OPS: ['+', '-', '×', '÷', '?'],
  GAME_DURATION_SECONDS: 60,
  activeConfigId: 'cfg_add-sub_0_10_0_10_0_20',
  console,
  TextEncoder,
  TextDecoder,
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  document: {},
  navigator: {},
  localStorage: { getItem: () => null, setItem: () => {} },
};
rt.window = rt;
rt.globalThis = rt;
vm.createContext(rt);

for (const rel of ['data/geo-map-data.js', 'data/swiss-geo-data.js', 'data/quiz-datasets.js', 'data/kids-audio-data.js', 'js/geo-maps.js', 'js/quiz-data.js', 'js/quiz-engine.js', 'js/typed-input.js', 'js/audio-speech.js', 'js/replay.js']) {
  vm.runInContext(readRoot(rel), rt, { filename: rel });
}

vm.runInContext(`
  globalThis.__builtinQuizConfigs = BUILTIN_QUIZ_CONFIGS;
  globalThis.__studyConfigsById = STUDY_CONFIGS_BY_ID;
  const ALL_CONFIGS_BY_ID = new Map();
  BUILTIN_QUIZ_CONFIGS.forEach((cfg) => ALL_CONFIGS_BY_ID.set(cfg.id, cfg));
  ALL_CONFIGS_BY_ID.set('cfg_add-sub_0_10_0_10_0_20', {
    id: 'cfg_add-sub_0_10_0_10_0_20',
    category: 'math',
    type: 'math',
    ops: ['+', '-'],
    min1: 0, max1: 10, min2: 0, max2: 10, min3: 0, max3: 20,
  });
  function getConfigById(id) {
    return ALL_CONFIGS_BY_ID.get(resolveStudyConfigIdAlias(id)) || null;
  }
  function isQuizConfig(cfg) {
    return Boolean(cfg && cfg.type === 'quiz');
  }
  function getConfigCategory(cfg) {
    return (cfg && cfg.category) || 'math';
  }
`, rt);

// 4. Full runtime Study hydration across all 10 courses & 40 packs
runCheck('Full runtime Study hydration across all 10 courses & 40 packs', () => {
  assert.ok(rt.__builtinQuizConfigs.length > 1000, `Expected >1000 builtin configs, got ${rt.__builtinQuizConfigs.length}`);

  for (const cfg of rt.__studyConfigsById.values()) {
    assert.equal(cfg.isLazyStudy, true);
    assert.equal(cfg.studyDataLoaded, false);
  }

  const loadedHelpers = new Set();
  for (const course of STUDY_COURSES_META) {
    for (const helperRel of course.helperScripts || []) {
      if (!loadedHelpers.has(helperRel)) {
        vm.runInContext(readRoot(helperRel), rt, { filename: helperRel });
        loadedHelpers.add(helperRel);
      }
    }
    const coreRel = `data/study-${course.learn}-${course.cefr}-core.js`;
    vm.runInContext(readRoot(coreRel), rt, { filename: coreRel });
    for (const lang of course.withLangs) {
      const packRel = `data/study-${course.learn}-${course.cefr}-${lang.code}.js`;
      vm.runInContext(readRoot(packRel), rt, { filename: packRel });
      const ok = rt.hydrateStudyCourseData(course.learn, course.cefr, lang.code);
      assert.equal(ok, true, `hydrateStudyCourseData failed for ${course.learn}_${course.cefr} (${lang.code})`);
    }
  }

  for (const [id, cfg] of rt.__studyConfigsById.entries()) {
    assert.equal(cfg.studyDataLoaded, true, `Study config not hydrated: ${id}`);
    assert.ok(Array.isArray(cfg.items) && cfg.items.length >= 2, `Study config ${id} has < 2 items`);
  }
});

// 5. Distractor sampling & question building
runCheck('Distractor sampling, pos_pool gloss overlap & question building', () => {
  assert.equal(rt.answersOverlapGloss('to go / to walk', 'to walk'), true);
  assert.equal(rt.answersOverlapGloss('big', 'small'), false);

  const sampleConfigs = [
    ...rt.__studyConfigsById.values(),
    rt.getConfigById('cfg_geo_flag_country'),
    rt.getConfigById('cfg_geo_map_country'),
    rt.getConfigById('cfg_lang_en_pt'),
    rt.getConfigById('cfg_chem_symbol_name'),
    rt.getConfigById('cfg_other_morse_char'),
  ];

  for (const cfg of sampleConfigs) {
    assert.ok(cfg && cfg.items.length >= 2);
    const sampleIndices = [0, Math.floor(cfg.items.length / 2), cfg.items.length - 1];
    for (const qIdx of sampleIndices) {
      const dIdx = rt.sampleQuizDistractorIndex(cfg, qIdx);
      const choiceOrder = qIdx % 2;
      const q = rt.buildQuizQuestionFromIndices(cfg, qIdx, dIdx, choiceOrder);
      assert.equal(q.choices.length, 2, `${cfg.id}[${qIdx}] should have 2 choices`);
      assert.notEqual(q.choices[0], q.choices[1], `${cfg.id}[${qIdx}] generated identical choices: "${q.choices[0]}"`);
      assert.equal(q.choices[choiceOrder], q.answer, `${cfg.id}[${qIdx}] choiceOrder mismatch`);
    }
  }
});

// 6. Cloze rendering across all 10 Study courses
runCheck('Cloze rendering & elision across all 10 Study courses', () => {
  const multiBlankHtml = rt.fillClozePromptHtml('Je ___ mange ___ de viande.', 'ne ... pas');
  assert.ok(multiBlankHtml.includes('<span class="review-q-slot">ne</span>'));
  assert.ok(multiBlankHtml.includes('<span class="review-q-slot">pas</span>'));
  assert.equal(rt.fillClozePlainText('Je ___ mange ___ de viande.', 'ne ... pas'), 'Je ne mange pas de viande.');

  const elisionHtml = rt.fillClozePromptHtml('___ ami', 'l’');
  assert.equal(elisionHtml, '<span class="review-q-slot">l’</span>ami');
  assert.equal(rt.fillClozePlainText('___ ami', 'l’'), 'l’ami');

  assert.equal(rt.fillClozePlainText('I like ___ music.', '—'), 'I like music.');

  let clozeItemsChecked = 0;
  for (const [id, cfg] of rt.__studyConfigsById.entries()) {
    if (cfg.isMini || cfg.distractorMode !== 'explicit') continue;
    for (let i = 0; i < cfg.items.length; i++) {
      const [prompt, expected] = cfg.items[i];
      if (!String(prompt).includes('___')) continue;
      const html = rt.fillClozePromptHtml(prompt, expected);
      const plain = rt.fillClozePlainText(prompt, expected);
      assert.equal(html.includes('___'), false, `Leftover ___ in fillClozePromptHtml for ${id}[${i}]`);
      assert.equal(plain.includes('___'), false, `Leftover ___ in fillClozePlainText for ${id}[${i}]`);
      clozeItemsChecked += 1;
    }
  }
  assert.ok(clozeItemsChecked > 1000, `Expected >1000 cloze items checked, got ${clozeItemsChecked}`);
});

// 7. Compact question & Replay / Ghost Race round-trip
await runAsyncCheck('Compact question & Replay / Ghost Race round-trip', async () => {
  // Override ensureStudyConfigLoaded in VM to verify already-hydrated configs resolve cleanly
  rt.ensureStudyConfigLoaded = async (cfgId) => Boolean(rt.getConfigById(cfgId));

  // Math round-trip (+, -, ×, ÷, including wrongAnswers & right: 0)
  const mathQuestions = [
    { nums: [3, 4, 7], op: '+', missingIndex: 2, expected: 7, answers: ['7'], wrongAnswers: [], right: 1, wrong: 0, durationMs: 900 },
    { nums: [9, 5, 4], op: '-', missingIndex: 1, expected: 5, answers: ['4', '5'], wrongAnswers: ['4'], right: 1, wrong: 1, durationMs: 1400 },
    { nums: [6, 7, 42], op: '×', missingIndex: 0, expected: 6, answers: ['8'], wrongAnswers: ['8'], right: 0, wrong: 1, durationMs: 2100 },
    { nums: [24, 6, 4], op: '÷', missingIndex: 2, expected: 4, answers: ['4'], wrongAnswers: [], right: 1, wrong: 0, durationMs: 750 },
  ];
  const mathEncoded = rt.encodeCompactQuestionsList(mathQuestions, 'cfg_add-sub_0_10_0_10_0_20');
  const mathDecoded = rt.decodeCompactQuestionsList(mathEncoded, 'cfg_add-sub_0_10_0_10_0_20');
  assert.equal(mathDecoded.length, 4);
  assert.equal(mathDecoded[1].wrong, 1);
  assert.equal(mathDecoded[2].right, 0);
  assert.equal(mathDecoded[3].expected, 4);

  // Explicit Study round-trip: explicitly verify dIdx === 0 when qIdx === 0 is NOT shifted!
  const explicitCfgId = 'cfg_study_fr_fr_a1_grammar';
  const explicitCfg = rt.getConfigById(explicitCfgId);
  const explicitBuilt = rt.buildQuizQuestionFromIndices(explicitCfg, 0, 0, 1);
  const explicitSession = {
    username: 'Tester',
    configId: explicitCfgId,
    score: 1,
    right: 1,
    wrong: 0,
    durationMs: 12000,
    questions: [
      {
        nums: [0, 0, 0],
        op: '?',
        missingIndex: 1,
        prompt: explicitBuilt.prompt,
        expected: explicitBuilt.answer,
        distractor: explicitBuilt.distractor,
        answers: [explicitBuilt.answer],
        wrongAnswers: [],
        right: 1,
        wrong: 0,
        durationMs: 1100,
      },
    ],
  };
  const explicitParam = rt.encodeReplayParam(explicitSession);
  const explicitDecoded = await rt.decodeReplayParam(explicitParam);
  assert.equal(explicitDecoded.questions[0].nums[0], 0);
  assert.equal(explicitDecoded.questions[0].nums[1], 0, 'explicit dIdx === 0 must not be shifted when qIdx === 0');
  assert.equal(explicitDecoded.questions[0].distractor, explicitBuilt.distractor);

  // pos_pool Study + Ghost Race round-trip
  const posCfgId = 'cfg_study_de_en_a1_vocab_de_en';
  const posCfg = rt.getConfigById(posCfgId);
  const posQ0 = rt.buildQuizQuestionFromIndices(posCfg, 0, 1, 0);
  const posQ1 = rt.buildQuizQuestionFromIndices(posCfg, 2, 3, 1);
  const raceSession = {
    username: 'Alice',
    configId: posCfgId,
    score: 1,
    right: 1,
    wrong: 0,
    durationMs: 10000,
    questions: [{ ...posQ0, expected: posQ0.answer, answers: [posQ0.answer], wrongAnswers: [], right: 1, wrong: 0, durationMs: 850 }],
    opponent: {
      username: 'Bob',
      score: 0,
      right: 1,
      wrong: 1,
      durationMs: 10000,
      questions: [{ ...posQ1, expected: posQ1.answer, answers: [posQ1.distractor, posQ1.answer], wrongAnswers: [posQ1.distractor], right: 1, wrong: 1, durationMs: 1200 }],
    },
  };
  const raceParam = rt.encodeReplayParam(raceSession);
  const raceDecoded = await rt.decodeReplayParam(raceParam);
  assert.equal(raceDecoded.isRace, true);
  assert.equal(raceDecoded.opponent.username, 'Bob');
  assert.equal(raceDecoded.opponent.questions.length, 1);

  const timeline = rt.buildReplayTimeline(raceDecoded, posCfgId);
  assert.equal(timeline.segments.length, 1);
  assert.ok(timeline.totalDurationMs >= 500);
});

// 8. Math constraint sampler & missing index check
runCheck('Math constraint sampler & missing index edge cases', () => {
  const cfg = { ops: ['+', '-', '×', '÷'], min1: -12, max1: 12, min2: -6, max2: 6, min3: -20, max3: 20 };
  const samplers = rt.getValidSamplers(cfg);
  assert.equal(samplers.length, 4, 'Expected 4 valid samplers for +, -, ×, ÷');

  for (const sampleFn of samplers) {
    for (let i = 0; i < 20; i++) {
      const { a, b, c, op } = sampleFn();
      assert.ok(a >= cfg.min1 && a <= cfg.max1, `a=${a} out of range`);
      assert.ok(b >= cfg.min2 && b <= cfg.max2, `b=${b} out of range`);
      assert.ok(c >= cfg.min3 && c <= cfg.max3, `c=${c} out of range`);
      if (op === '+') assert.equal(a + b, c);
      else if (op === '-') assert.equal(a - b, c);
      else if (op === '×') assert.equal(a * b, c);
      else if (op === '÷') {
        assert.notEqual(b, 0);
        assert.equal(b * c, a);
      }
    }
  }

  assert.deepEqual(Array.from(rt.getValidMissingIndices(0, '×', 5, 0)), [2, 0]);
  assert.deepEqual(Array.from(rt.getValidMissingIndices(5, '×', 0, 0)), [2, 1]);
  assert.deepEqual(Array.from(rt.getValidMissingIndices(0, '÷', 4, 0)), [0, 2]);
});

// 9. Study TTS payload helper check
runCheck('Study TTS payload helper across all 7 track types', () => {
  const trackIds = [
    'cfg_study_es_en_a1_vocab_es_en',
    'cfg_study_es_en_a1_vocab_en_es',
    'cfg_study_es_en_a1_phrases_es_en',
    'cfg_study_es_en_a1_phrases',
    'cfg_study_es_es_a1_grammar',
    'cfg_study_es_es_a1_verbs',
    'cfg_study_es_es_a1_articles',
  ];
  for (const id of trackIds) {
    const cfg = rt.getConfigById(id);
    const q = rt.buildQuizQuestionFromIndices(cfg, 0, rt.sampleQuizDistractorIndex(cfg, 0), 0);
    const normQ = rt.normalizeQuestionRecord({ nums: q.nums, op: '?', missingIndex: 0, right: 1, wrong: 0, durationMs: 500 }, id);

    const livePayload = rt.getStudyReviewSpeakPayload(cfg, q);
    const normPayload = rt.getStudyReviewSpeakPayload(cfg, normQ);
    assert.ok(livePayload && livePayload.text.length > 0, `Empty live TTS review payload for ${id}`);
    assert.ok(normPayload && normPayload.text.length > 0, `Empty normalized TTS review payload for ${id}`);
    assert.equal(livePayload.lang, 'es');
    assert.equal(livePayload.text, normPayload.text);
    assert.equal(livePayload.lang, normPayload.lang);
    assert.equal(livePayload.text.includes('___'), false, `Leftover ___ in TTS payload for ${id}`);

    const promptPayload = rt.getStudyPromptSpeakPayload(cfg, q, false);
    if (cfg.studyTrackKey === 'vocab_fwd' || cfg.studyTrackKey === 'phrases_fwd') {
      assert.ok(promptPayload && promptPayload.text.length > 0, `Expected prompt TTS payload for ${id}`);
    } else {
      assert.equal(promptPayload, null, `Expected null unrevealed prompt TTS payload for ${id}`);
    }
    const revealedPayload = rt.getStudyPromptSpeakPayload(cfg, q, true);
    assert.ok(revealedPayload);
    assert.equal(revealedPayload.text, livePayload.text);
    assert.equal(revealedPayload.lang, livePayload.lang);
  }
});

// 10. Unified Learn + With overview & profile filtering
runCheck('Unified Learn + With filtering in overview.js', () => {
  const sampleConfigs = [
    { id: 'cfg_add-sub_0_10_0_10_0_20', category: 'math', type: 'math', ops: ['+', '-'] },
    { id: 'cfg_geo_flag_country', category: 'geo', type: 'quiz' },
    { id: 'cfg_chem_symbol_name', category: 'other', type: 'quiz' },
    { id: 'cfg_lang_synonym_de', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_synonym', category: 'lang', langs: ['en'], type: 'quiz' },
    { id: 'cfg_lang_antonym_de', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_antonym', category: 'lang', langs: ['en'], type: 'quiz' },
    { id: 'cfg_lang_idiom_meaning_de', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_meaning_idiom_de', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_idiom_meaning', category: 'lang', langs: ['en'], type: 'quiz' },
    { id: 'cfg_lang_emoji_de', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_de_emoji', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_emoji_de__p1', parentId: 'cfg_lang_emoji_de', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_audio_alpha_de', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_alpha_audio_de', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_audio_num_de', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_num_audio_de', category: 'lang', langs: ['de'], type: 'quiz' },
    { id: 'cfg_lang_audio_alpha_en', category: 'lang', langs: ['en'], type: 'quiz' },
    { id: 'cfg_lang_de_en', category: 'lang', langs: ['de', 'en'], type: 'quiz' },
    { id: 'cfg_lang_en_de', category: 'lang', langs: ['en', 'de'], type: 'quiz' },
    { id: 'cfg_lang_de_pt', category: 'lang', langs: ['de', 'pt'], type: 'quiz' },
    { id: 'cfg_study_de_de_a1_grammar', category: 'study', studyLearn: 'de', studyWith: 'de', studyCefr: 'a1', studyTrackKey: 'grammar', type: 'quiz' },
    { id: 'cfg_study_de_en_a1_vocab_de_en', category: 'study', studyLearn: 'de', studyWith: 'en', studyCefr: 'a1', studyTrackKey: 'vocab_fwd', type: 'quiz' },
    { id: 'cfg_study_de_pt_a1_vocab_de_pt', category: 'study', studyLearn: 'de', studyWith: 'pt', studyCefr: 'a1', studyTrackKey: 'vocab_fwd', type: 'quiz' },
    { id: 'cfg_study_en_de_a1_vocab_en_de', category: 'study', studyLearn: 'en', studyWith: 'de', studyCefr: 'a1', studyTrackKey: 'vocab_fwd', type: 'quiz' },
  ];
  const excluded = new Set(['learn:en', 'learn:pt', 'learn:es', 'learn:fr', 'with:de', 'with:pt', 'with:es', 'with:fr']);
  const ovCtx = {
    STUDY_LANGUAGE_META,
    STUDY_CEFR_ORDER,
    VALID_LANG_FILTERS: ['en', 'pt', 'es', 'fr', 'de'],
    configs: sampleConfigs,
    overviewExcludedTags: excluded,
    activeLearnLang: 'de',
    activeWithLang: 'en',
    getConfigCategory: (cfg) => cfg.category || 'math',
    getStudyLangDisplay: (code) => `${(STUDY_LANGUAGE_META[code] || {}).flag || ''} ${String(code).toUpperCase()}`.trim(),
    saveOverviewExcludedFilters: () => {},
  };
  ovCtx.window = ovCtx;
  ovCtx.globalThis = ovCtx;
  vm.createContext(ovCtx);
  vm.runInContext(readRoot('js/overview.js'), ovCtx, { filename: 'js/overview.js' });

  const groups = ovCtx.getOverviewFilterGroups();
  assert.equal(
    groups.some((g) => g.options.some((o) => o.tag.startsWith('lang:'))),
    false,
    'Separate language-code lang:* filter group must not exist'
  );
  const learnGroup = groups.find((g) => g.label === 'Learn');
  const withGroup = groups.find((g) => g.label === 'With');
  const langGroup = groups.find((g) => g.label === 'Lang');
  assert.ok(learnGroup && learnGroup.options.every((o) => o.tag.startsWith('learn:')));
  assert.ok(withGroup && withGroup.options.every((o) => o.tag.startsWith('with:')));
  assert.ok(langGroup, 'Lang subtype filter group must exist');
  assert.equal(langGroup.dimmed, false);
  assert.deepEqual(
    Array.from(langGroup.options, (o) => o.tag),
    ['lang_type:translate', 'lang_type:synonym', 'lang_type:antonym', 'lang_type:idiom', 'lang_type:emoji', 'lang_type:alphabet', 'lang_type:numbers']
  );

  const isVisible = (id) => ovCtx.isOverviewConfigVisible(sampleConfigs.find((c) => c.id === id));
  assert.equal(isVisible('cfg_lang_synonym_de'), true);
  assert.equal(isVisible('cfg_lang_synonym'), false);
  assert.equal(isVisible('cfg_lang_antonym_de'), true);
  assert.equal(isVisible('cfg_lang_antonym'), false);
  assert.equal(isVisible('cfg_lang_idiom_meaning_de'), true);
  assert.equal(isVisible('cfg_lang_meaning_idiom_de'), true);
  assert.equal(isVisible('cfg_lang_idiom_meaning'), false);
  assert.equal(isVisible('cfg_lang_emoji_de'), true);
  assert.equal(isVisible('cfg_lang_de_emoji'), true);
  assert.equal(isVisible('cfg_lang_emoji_de__p1'), true);
  assert.equal(isVisible('cfg_lang_de_en'), true);
  assert.equal(isVisible('cfg_lang_en_de'), true);
  assert.equal(isVisible('cfg_lang_de_pt'), false);
  assert.equal(isVisible('cfg_study_de_de_a1_grammar'), true);
  assert.equal(isVisible('cfg_study_de_en_a1_vocab_de_en'), true);
  assert.equal(isVisible('cfg_study_de_pt_a1_vocab_de_pt'), false);
  assert.equal(isVisible('cfg_study_en_de_a1_vocab_en_de'), false);
  assert.equal(isVisible('cfg_add-sub_0_10_0_10_0_20'), true);
  assert.equal(isVisible('cfg_geo_flag_country'), true);
  assert.equal(isVisible('cfg_chem_symbol_name'), true);

  // Verify topic:lang dims the Lang group
  excluded.add('topic:lang');
  assert.equal(ovCtx.getOverviewFilterGroups().find((g) => g.label === 'Lang').dimmed, true);
  excluded.delete('topic:lang');

  // Verify each lang_type:* filter independently hides only its subtype (including EN & mini-parts)
  excluded.clear();
  const subtypeCases = [
    {
      tag: 'lang_type:synonym',
      hidden: ['cfg_lang_synonym_de', 'cfg_lang_synonym'],
    },
    {
      tag: 'lang_type:antonym',
      hidden: ['cfg_lang_antonym_de', 'cfg_lang_antonym'],
    },
    {
      tag: 'lang_type:idiom',
      hidden: ['cfg_lang_idiom_meaning_de', 'cfg_lang_meaning_idiom_de', 'cfg_lang_idiom_meaning'],
    },
    {
      tag: 'lang_type:emoji',
      hidden: ['cfg_lang_emoji_de', 'cfg_lang_de_emoji', 'cfg_lang_emoji_de__p1'],
    },
    {
      tag: 'lang_type:alphabet',
      hidden: ['cfg_lang_audio_alpha_de', 'cfg_lang_alpha_audio_de', 'cfg_lang_audio_alpha_en'],
    },
    {
      tag: 'lang_type:numbers',
      hidden: ['cfg_lang_audio_num_de', 'cfg_lang_num_audio_de'],
    },
    {
      tag: 'lang_type:translate',
      hidden: ['cfg_lang_de_en', 'cfg_lang_en_de', 'cfg_lang_de_pt'],
    },
  ];
  const allLangIds = sampleConfigs.filter((c) => c.category === 'lang').map((c) => c.id);
  const nonLangIds = sampleConfigs.filter((c) => c.category !== 'lang').map((c) => c.id);
  for (const { tag, hidden } of subtypeCases) {
    excluded.add(tag);
    for (const id of allLangIds) {
      assert.equal(isVisible(id), !hidden.includes(id), `Expected ${id} visibility=${!hidden.includes(id)} when ${tag} excluded`);
    }
    for (const id of nonLangIds) {
      assert.equal(isVisible(id), true, `Expected non-lang ${id} visible when ${tag} excluded`);
    }
    excluded.delete(tag);
  }
});

// 11. Split OG card modules VDOM smoke check
await runAsyncCheck('Split OG card modules VDOM & replay decode check', async () => {
  const [common, replayCard, userCard, boardCard, homeCard] = await Promise.all([
    import('../lib/og/common.js'),
    import('../lib/og/replay-card.js'),
    import('../lib/og/user-profile-card.js'),
    import('../lib/og/leaderboard-card.js'),
    import('../lib/og/home-card.js'),
  ]);
  assert.ok(common.APPROX_GAMES_COUNT >= 200);

  const samplePayload = {
    u: 'Alex',
    c: 'cfg_add-sub_0_10_0_10_0_20',
    s: 9,
    r: 10,
    w: 1,
    q: [[8, 0, 7, 2, 1100], [14, 1, 5, 1, 1300, ['8']]],
    o: { u: 'Sam', s: 7, r: 9, w: 2, q: [[8, 0, 7, 2, 1200]] },
  };
  const encoded = Buffer.from(JSON.stringify(samplePayload), 'utf8').toString('base64url');
  const decoded = replayCard.decodeReplay(encoded);
  assert.ok(decoded && decoded.opponent);
  assert.equal(replayCard.renderReplayCard(decoded).type, 'div');

  const profileVdom = userCard.renderUserProfileCard({
    userId: 'u_1',
    username: 'Alex',
    gamesRanked: 2,
    firstPlaceCount: 1,
    bestRank: 1,
    topScore: 42,
    performances: [{ cfgId: 'cfg_geo_flag_country', label: '🚩 Flag → 🌐 Country', rank: 1, totalPlayers: 5, score: 42, right: 42, wrong: 0 }],
  });
  assert.equal(profileVdom.type, 'div');

  const boardVdom = boardCard.renderLeaderboardCard(
    [{ rank: 1, username: 'Alex', score: 28 }],
    'cfg_geo_map_country'
  );
  assert.equal(boardVdom.type, 'div');

  const homeVdom = homeCard.renderHomeOverviewCard({
    activeGames: 10,
    uniquePlayers: 25,
    featuredGames: [
      { cfgId: 'cfg_add-sub_0_10_0_10_0_20', category: 'math', label: '+ − (0..10)', leaderName: 'Alex', topScore: 30 },
    ],
  });
  assert.equal(homeVdom.type, 'div');

  const homeAllVdom = homeCard.renderHomeOverviewCard(
    {
      mode: 'all',
      activeGames: 3,
      uniquePlayers: 5,
      featuredGames: [
        { cfgId: 'cfg_other_morse_char', category: 'other', label: '📡 Morse → 🔤 Character', leaderName: 'Alex', topScore: '41.8s' },
      ],
    },
    'all'
  );
  assert.equal(homeAllVdom.type, 'div');

  const timePayload = {
    u: 'Alex',
    c: 'cfg_other_morse_char',
    m: 'all',
    n: 2,
    d: 41800,
    s: 1,
    r: 2,
    w: 1,
    q: [[0, 4, 1, 0, 1200, ['B']], [1, 4, 2, 1, 900]],
    o: { u: 'Sam', n: 2, d: 45300, s: 2, r: 2, w: 0, q: [[0, 4, 1, 0, 1400], [1, 4, 2, 1, 1100]] },
  };
  const timeDecoded = replayCard.decodeReplay(Buffer.from(JSON.stringify(timePayload), 'utf8').toString('base64url'));
  assert.equal(timeDecoded.mode, 'all');
  assert.equal(timeDecoded.durationMs, 41800);
  assert.equal(replayCard.renderReplayCard(timeDecoded).type, 'div');
  assert.equal(boardCard.renderLeaderboardCard([{ rank: 1, username: 'Alex', score: '41.8s' }], 'cfg_other_morse_char', 'all').type, 'div');
  assert.equal(
    userCard.renderUserProfileCard({
      userId: 'u_1',
      mode: 'all',
      username: 'Alex',
      gamesRanked: 1,
      firstPlaceCount: 1,
      bestRank: 1,
      topScore: '41.8s',
      performances: [{ cfgId: 'cfg_other_morse_char', label: '📡 Morse → 🔤 Character', rank: 1, totalPlayers: 3, score: '41.8s', right: 36, wrong: 0 }],
    }).type,
    'div'
  );
});

// 12. Time Attack (All 60) deck generation, time formatting, ranking & replay round-trip
await runAsyncCheck('Time Attack deck builder, time formatting, ascending ranking & replay round-trip', async () => {
  assert.equal(rt.formatDurationMs(0), '0.0s');
  assert.equal(rt.formatDurationMs(42340), '42.3s');
  assert.equal(rt.formatDurationMs(59950), '1:00.0');
  assert.equal(rt.formatDurationMs(74200), '1:14.2');
  assert.equal(rt.formatDurationDeltaMs(-2400), '−2.4s');
  assert.equal(rt.formatDurationDeltaMs(1300), '+1.3s');

  const morseCfg = rt.getConfigById('cfg_other_morse_char');
  assert.equal(rt.getAllModeTargetCount(morseCfg), 60);
  assert.equal(rt.getAllModeTargetCount(morseCfg, 60), 60);
  const morseDeck = rt.buildAllModeDeck(morseCfg, 60);
  assert.equal(morseDeck.length, 60);
  assert.equal(new Set(morseDeck).size, 36);
  for (let i = 1; i < morseDeck.length; i++) {
    assert.notEqual(morseDeck[i], morseDeck[i - 1], 'Cycled quiz deck should avoid consecutive repeats');
  }

  const geoCfg = rt.getConfigById('cfg_geo_flag_country');
  assert.equal(rt.getAllModeTargetCount(geoCfg, 60), 60);
  const geoDeck = rt.buildAllModeDeck(geoCfg, 60);
  assert.equal(geoDeck.length, 60);
  assert.equal(new Set(geoDeck).size, 60);

  const smallMathCfg = { id: 'cfg_add_1_2_1_2_2_4', category: 'math', type: 'math', ops: ['+'], min1: 1, max1: 2, min2: 1, max2: 2, min3: 2, max3: 4 };
  assert.equal(rt.getAllModeTargetCount(smallMathCfg, 60), 60);
  const smallMathDeck = rt.buildAllModeDeck(smallMathCfg, 60);
  assert.equal(smallMathDeck.length, 60);
  assert.equal(new Set(smallMathDeck.map((q) => q.key)).size, 12);
  for (let i = 1; i < smallMathDeck.length; i++) {
    assert.notEqual(smallMathDeck[i].key, smallMathDeck[i - 1].key, 'Cycled math deck should avoid consecutive repeats');
  }

  const defaultMathCfg = rt.getConfigById('cfg_add-sub_0_10_0_10_0_20');
  assert.equal(rt.getAllModeTargetCount(defaultMathCfg, 60), 60);
  const largeMathDeck = rt.buildAllModeDeck(defaultMathCfg, 60);
  assert.equal(largeMathDeck.length, 60);
  assert.equal(new Set(largeMathDeck.map((q) => q.key)).size, 60);

  const impossibleMathCfg = { id: 'cfg_add_5_6_5_6_0_1', category: 'math', type: 'math', ops: ['+'], min1: 5, max1: 6, min2: 5, max2: 6, min3: 0, max3: 1 };
  assert.equal(rt.getAllModeTargetCount(impossibleMathCfg, 60), 0);
  assert.equal(rt.buildAllModeDeck(impossibleMathCfg, 60).length, 0);

  const unloadedStudyCfg = { id: 'cfg_study_de_en_a1_vocab_de_en', category: 'study', type: 'quiz', isLazyStudy: true, studyDataLoaded: false, items: [] };
  assert.equal(rt.getAllModeTargetCount(unloadedStudyCfg, 60), 60);

  const timeSession = {
    username: 'Alice',
    configId: 'cfg_other_morse_char',
    mode: 'all',
    targetCount: 2,
    score: 1,
    right: 2,
    wrong: 1,
    durationMs: 41800,
    questions: [
      { nums: [0, 1, 0], op: '?', missingIndex: 0, expected: 'A', distractor: 'B', answers: ['B'], wrongAnswers: ['B'], right: 0, wrong: 1, durationMs: 1100 },
      { nums: [1, 2, 1], op: '?', missingIndex: 1, expected: 'B', distractor: 'C', answers: ['B'], wrongAnswers: [], right: 1, wrong: 0, durationMs: 900 },
      { nums: [0, 2, 0], op: '?', missingIndex: 0, expected: 'A', distractor: 'C', answers: ['A'], wrongAnswers: [], right: 1, wrong: 0, durationMs: 800 },
    ],
    opponent: {
      username: 'Bob',
      mode: 'all',
      targetCount: 2,
      score: 2,
      right: 2,
      wrong: 0,
      durationMs: 45300,
      questions: [
        { nums: [0, 1, 0], op: '?', missingIndex: 0, expected: 'A', distractor: 'B', answers: ['A'], wrongAnswers: [], right: 1, wrong: 0, durationMs: 1200 },
        { nums: [1, 2, 1], op: '?', missingIndex: 1, expected: 'B', distractor: 'C', answers: ['B'], wrongAnswers: [], right: 1, wrong: 0, durationMs: 1100 },
      ],
    },
  };
  const encodedTime = rt.encodeReplayParam(timeSession);
  const decodedTime = await rt.decodeReplayParam(encodedTime);
  assert.equal(decodedTime.mode, 'all');
  assert.equal(decodedTime.targetCount, 2);
  assert.equal(decodedTime.durationMs, 41800);
  assert.equal(decodedTime.opponent.durationMs, 45300);

  const lbCtx = {
    activeGameMode: 'all',
    activeConfigId: 'cfg_other_morse_char',
    leaderboardsMap: {},
    timeLeaderboardsMap: {
      cfg_other_morse_char: {
        u_slow: { userId: 'u_slow', username: 'Slow', durationMs: 52000, right: 60, wrong: 0, targetCount: 60, updatedAt: 100 },
        u_fast: { userId: 'u_fast', username: 'Fast', durationMs: 39100, right: 60, wrong: 1, targetCount: 60, updatedAt: 200 },
        u_tie: { userId: 'u_tie', username: 'Tie', durationMs: 39100, right: 60, wrong: 0, targetCount: 60, updatedAt: 300 },
      },
    },
    formatDurationMs: rt.formatDurationMs,
    getBestLocalSession: () => null,
    sessionHasQuestions: () => false,
    entryHasReplay: () => false,
  };
  lbCtx.window = lbCtx;
  lbCtx.globalThis = lbCtx;
  vm.createContext(lbCtx);
  vm.runInContext(readRoot('js/typed-input.js'), lbCtx, { filename: 'js/typed-input.js' });
  vm.runInContext(readRoot('js/leaderboard.js'), lbCtx, { filename: 'js/leaderboard.js' });
  const ranked = lbCtx.getRankedLeaderboard('cfg_other_morse_char', 'all');
  assert.equal(ranked.rankedEntries.length, 3);
  assert.equal(ranked.rankedEntries[0].userId, 'u_tie');
  assert.equal(ranked.rankedEntries[0].rank, 1);
  assert.equal(ranked.rankedEntries[1].userId, 'u_fast');
  assert.equal(ranked.rankedEntries[1].rank, 1);
  assert.equal(ranked.rankedEntries[2].userId, 'u_slow');
  assert.equal(ranked.rankedEntries[2].rank, 3);

  const mwMod = await import('../middleware.js');
  const mwHomeRes = await mwMod.default(new Request('https://math-leaderboard.vercel.app/'));
  const mwHomeHtml = await mwHomeRes.text();
  assert.ok(mwHomeHtml.includes('/api/og?v=4'), 'Middleware should emit ?v=4 home OG image');
  assert.ok(mwHomeHtml.includes('Time Attack'), 'Middleware should mention Time Attack in home OG description');

  const mwHomeAllRes = await mwMod.default(new Request('https://math-leaderboard.vercel.app/?mode=all'));
  const mwHomeAllHtml = await mwHomeAllRes.text();
  assert.ok(mwHomeAllHtml.includes('/api/og?mode=all&amp;v=4'), 'Middleware should emit ?mode=all&v=4 home OG image');
  assert.ok(mwHomeAllHtml.includes('Time Attack (60 Qs)'), 'Middleware should emit Time Attack (60 Qs) title for home ?mode=all');

  const mwRes = await mwMod.default(new Request('https://math-leaderboard.vercel.app/?config=cfg_geo_flag_country&mode=all'));
  const mwHtml = await mwRes.text();
  assert.ok(mwHtml.includes('Time Attack (60 Qs)'), 'Middleware should emit Time Attack OG title for &mode=all');
  assert.ok(mwHtml.includes('mode=all'), 'Middleware should forward mode=all to OG image URL');
});

// 13. Cached config popularity sorting, wall-clock 1-Min timer & Time Attack tie-breaker
runCheck('Cached config popularity sorting, wall-clock 1-Min timer & Time Attack tie-breaker', () => {
  const cfgCtx = {
    ALL_OPS: ['+', '-', '×', '÷'],
    CONFIG_MIN_BOUND: -999,
    CONFIG_MAX_BOUND: 999,
    BUILTIN_QUIZ_CONFIGS: [
      { id: 'cfg_geo_flag_country', category: 'geo', type: 'quiz', label: 'Flag' },
      { id: 'cfg_geo_flag_country_p1', parentId: 'cfg_geo_flag_country', partIndex: 1, isMini: true, category: 'geo', type: 'quiz' },
      { id: 'cfg_geo_flag_country_p2', parentId: 'cfg_geo_flag_country', partIndex: 2, isMini: true, category: 'geo', type: 'quiz' },
      { id: 'cfg_geo_map_country', category: 'geo', type: 'quiz', label: 'Map' },
      { id: 'cfg_other_morse_char', category: 'other', type: 'quiz', label: 'Morse' },
      { id: 'cfg_chem_symbol_name', category: 'other', type: 'quiz', label: 'Chem' },
    ],
    configs: [],
    configsByIdMap: new Map(),
    localConfigsCache: null,
    activeGameMode: '1min',
    activeConfigId: 'cfg_other_morse_char',
    leaderboardsMap: {
      cfg_geo_flag_country: { u1: { score: 10 } },
      cfg_geo_flag_country_p1: { u1: { score: 5 }, u2: { score: 6 }, u3: { score: 7 } },
      cfg_geo_map_country: { u1: { score: 9 }, u2: { score: 10 } },
      cfg_other_morse_char: { u1: { score: 8 }, u2: { score: 9 } },
    },
    timeLeaderboardsMap: {
      cfg_other_morse_char: { u1: { durationMs: 30000 } },
    },
    localStorage: { getItem: () => null, setItem: () => {} },
  };
  cfgCtx.window = cfgCtx;
  cfgCtx.globalThis = cfgCtx;
  vm.createContext(cfgCtx);
  vm.runInContext(readRoot('js/typed-input.js'), cfgCtx, { filename: 'js/typed-input.js' });
  vm.runInContext(readRoot('js/configs.js'), cfgCtx, { filename: 'js/configs.js' });

  cfgCtx.configs = [...cfgCtx.BUILTIN_QUIZ_CONFIGS];
  cfgCtx.rebuildConfigsIndex();

  assert.equal(cfgCtx.getPartConfigsForBase('cfg_geo_flag_country').length, 2);
  assert.equal(cfgCtx.getActiveConfig().id, 'cfg_other_morse_char');

  // Strict mode leaderboard size lookup without cross-mode fallback
  assert.equal(cfgCtx.getLeaderboardSize('cfg_geo_flag_country', '1min'), 1);
  assert.equal(cfgCtx.getLeaderboardSize('cfg_geo_flag_country', 'all'), 0);
  assert.equal(cfgCtx.getLeaderboardSize('cfg_other_morse_char', 'all'), 1);

  // In 1min mode: geo family size = 1 + 3 = 4 > geo_map (2) = other_morse (2) > chem (0)
  cfgCtx.sortConfigsByLeaderboardSize();
  assert.equal(cfgCtx.configs[0].id, 'cfg_geo_flag_country');
  assert.equal(cfgCtx.getConfigFamilyLeaderboardSize(cfgCtx.configs[0]), 4);
  assert.ok(cfgCtx.compareCategoriesByPopularity('geo', 'other') < 0);

  // In all mode: cfg_other_morse_char (1 Time Attack entry) beats cfg_geo_flag_country (0 Time Attack, 4 1min)
  // and family size in all mode only sums Time Attack entries
  cfgCtx.activeGameMode = 'all';
  cfgCtx.sortConfigsByLeaderboardSize();
  assert.equal(cfgCtx.configs[0].id, 'cfg_other_morse_char');
  assert.equal(cfgCtx.getConfigFamilyLeaderboardSize(cfgCtx.configs[0]), 1);
  const geoFlagCfg = cfgCtx.configs.find((c) => c.id === 'cfg_geo_flag_country');
  assert.equal(cfgCtx.getConfigFamilyLeaderboardSize(geoFlagCfg), 0);
  assert.equal(cfgCtx.getCategoryMaxLeaderboardSize('other'), 1);
  assert.equal(cfgCtx.getCategoryMaxLeaderboardSize('geo'), 0);
  assert.ok(cfgCtx.compareCategoriesByPopularity('other', 'geo') < 0);

  // Configs tied at 0 in Time Attack tie-break by 1min family/direct popularity
  const baseIdsAll = cfgCtx.getBaseConfigsForCategory('geo').map((c) => c.id);
  assert.deepEqual(baseIdsAll, ['cfg_geo_flag_country', 'cfg_geo_map_country']);
  const otherIdsAll = cfgCtx.getBaseConfigsForCategory('other').map((c) => c.id);
  assert.deepEqual(otherIdsAll, ['cfg_other_morse_char', 'cfg_chem_symbol_name']);

  // Tied non-zero Time Attack entries tie-break by 1min popularity; categories tied at 0 tie-break by 1min
  cfgCtx.timeLeaderboardsMap.cfg_chem_symbol_name = { u1: { durationMs: 35000 } };
  cfgCtx.timeLeaderboardsMap.cfg_geo_map_country = { u1: { durationMs: 32000 } };
  cfgCtx.invalidateConfigPopularityCache('all');
  cfgCtx.sortConfigsByLeaderboardSize();
  // morse (1 all, 2 1min) vs map (1 all, 2 1min): tied on config counts -> category 'other' (max 1, total 2) vs 'geo' (max 1, total 1)
  assert.equal(cfgCtx.configs[0].id, 'cfg_other_morse_char');
  assert.equal(cfgCtx.configs[1].id, 'cfg_geo_map_country');
  // chem (1 all, 0 1min) beats geo_flag (0 all, 4 1min)
  assert.equal(cfgCtx.configs[2].id, 'cfg_chem_symbol_name');
  assert.equal(cfgCtx.configs[3].id, 'cfg_geo_flag_country');

  // Category tie-breaker in 'all' mode when max/total Time Attack counts are equal (study vs lang both 0 in all, 0 vs 0 -> default order; add 1min counts to verify 1min tie-break)
  cfgCtx.configs.push({ id: 'cfg_lang_en_pt', category: 'lang', type: 'quiz' });
  cfgCtx.leaderboardsMap.cfg_lang_en_pt = { u1: { score: 10 }, u2: { score: 11 }, u3: { score: 12 } };
  cfgCtx.invalidateConfigPopularityCache();
  assert.ok(cfgCtx.compareCategoriesByPopularity('lang', 'math') < 0);

  // Switching back to 1min uses independent 1min cache without stale bleed
  cfgCtx.activeGameMode = '1min';
  cfgCtx.sortConfigsByLeaderboardSize();
  assert.equal(cfgCtx.configs[0].id, 'cfg_geo_flag_country');
  assert.equal(cfgCtx.getCategoryMaxLeaderboardSize('geo'), 3);
  assert.equal(cfgCtx.getCategoryMaxLeaderboardSize('other'), 2);

  // Wall-clock 1-Min remaining seconds & Time Attack penalty helpers from js/game.js
  const gameCtx = {
    GAME_DURATION_SECONDS: 60,
    ALL_MODE_WRONG_PENALTY_MS: 3000,
    gameStartTime: 100000,
    wrongCount: 0,
    allModeDeck: [],
    window: {},
    globalThis: {},
  };
  gameCtx.window = gameCtx;
  gameCtx.globalThis = gameCtx;
  vm.createContext(gameCtx);
  vm.runInContext(readRoot('js/game.js'), gameCtx, { filename: 'js/game.js' });

  assert.equal(gameCtx.getOneMinRemainingSeconds(100000, 100000, 60), 60);
  assert.equal(gameCtx.getOneMinRemainingSeconds(101000, 100000, 60), 59);
  assert.equal(gameCtx.getOneMinRemainingSeconds(155001, 100000, 60), 5);
  assert.equal(gameCtx.getOneMinRemainingSeconds(160000, 100000, 60), 0);
  assert.equal(gameCtx.getOneMinRemainingSeconds(220000, 100000, 60), 0);

  assert.equal(gameCtx.getAllModeElapsedMs(110000, 100000, 0), 10000);
  assert.equal(gameCtx.getAllModeElapsedMs(110000, 100000, 1), 13000);
  assert.equal(gameCtx.getAllModeElapsedMs(110000, 100000, 10), 40000);
  assert.equal(gameCtx.getAllModeElapsedMs(90000, 100000, 2), 6000);

  gameCtx.allModeDeck = [1, 2, 3];
  gameCtx.requeueAllModeQuestion({ op: '?', nums: [0, 1, 0] });
  assert.deepEqual(Array.from(gameCtx.allModeDeck), [1, 2, 3, 0]);
  gameCtx.requeueAllModeQuestion({ op: '?', nums: [0, 1, 0] });
  assert.deepEqual(Array.from(gameCtx.allModeDeck), [1, 2, 0, 3, 0]);
  gameCtx.allModeDeck = [2, 5];
  gameCtx.requeueAllModeQuestion({ op: '?', nums: [5, 1, 5] });
  assert.deepEqual(Array.from(gameCtx.allModeDeck), [5, 2, 5]);

  // Time Attack tie-breaker & session plausibility helpers from js/firebase.js
  const fbCtx = {
    ALL_MODE_MAX_QUESTIONS: 60,
    ALL_MODE_MAX_DURATION_MS: 1800000,
    ALL_MODE_WRONG_PENALTY_MS: 3000,
    MIN_AVG_QUESTION_MS: 250,
    window: {},
    globalThis: {}
  };
  fbCtx.window = fbCtx;
  fbCtx.globalThis = fbCtx;
  vm.createContext(fbCtx);
  vm.runInContext(readRoot('js/typed-input.js'), fbCtx, { filename: 'js/typed-input.js' });
  vm.runInContext(readRoot('js/firebase.js'), fbCtx, { filename: 'js/firebase.js' });

  assert.equal(fbCtx.isBetterTimeAttackResult(40000, 2, null), true);
  assert.equal(fbCtx.isBetterTimeAttackResult(39000, 5, { durationMs: 40000, wrong: 0 }), true);
  assert.equal(fbCtx.isBetterTimeAttackResult(40000, 1, { durationMs: 40000, wrong: 2 }), true);
  assert.equal(fbCtx.isBetterTimeAttackResult(40000, 2, { durationMs: 40000, wrong: 2 }), false);
  assert.equal(fbCtx.isBetterTimeAttackResult(40000, 3, { durationMs: 40000, wrong: 2 }), false);
  assert.equal(fbCtx.isBetterTimeAttackResult(41000, 0, { durationMs: 40000, wrong: 5 }), false);
  assert.equal(fbCtx.isPlausibleTimeSession(40000, { completedAll: true, targetCount: 60, right: 60, wrong: 0 }), true);
  assert.equal(fbCtx.isPlausibleTimeSession(14999, { completedAll: true, targetCount: 60, right: 60, wrong: 0 }), false);
  assert.equal(fbCtx.isPlausibleTimeSession(15000, { completedAll: true, targetCount: 60, right: 60, wrong: 0 }), true);
  assert.equal(fbCtx.isPlausibleTimeSession(47499, { completedAll: true, targetCount: 60, right: 60, wrong: 10 }), false);
  assert.equal(fbCtx.isPlausibleTimeSession(47500, { completedAll: true, targetCount: 60, right: 60, wrong: 10 }), true);
  assert.equal(
    fbCtx.isPlausibleTimeSession(220000, {
      completedAll: true,
      targetCount: 60,
      right: 60,
      wrong: 60,
      questions: Array.from({ length: 120 }, () => ({ durationMs: 120 })),
    }),
    false
  );
  assert.equal(fbCtx.isPlausibleTimeSession(40000, { completedAll: true, targetCount: 36, right: 36, wrong: 0 }), false);
  assert.equal(fbCtx.isPlausibleTimeSession(40000, { completedAll: true, targetCount: 100, right: 100, wrong: 0 }), false);

  // Time Attack replay timeline includes +3s penalty gap on wrong segments without shifting triggerMs
  const allReplayTimeline = rt.buildReplayTimeline(
    {
      configId: 'cfg_geo_flag_country',
      mode: 'all',
      durationMs: 4900,
      questions: [
        { nums: [0, 1, 0], op: '?', missingIndex: 0, answers: ['Wrong'], wrongAnswers: ['Wrong'], right: 0, wrong: 1, durationMs: 500 },
        { nums: [0, 1, 0], op: '?', missingIndex: 0, answers: ['Right'], wrongAnswers: [], right: 1, wrong: 0, durationMs: 950 },
      ],
    },
    'cfg_geo_flag_country'
  );
  assert.equal(allReplayTimeline.totalDurationMs, 4900);
  assert.equal(allReplayTimeline.segments[0].endMs, 3950);
  assert.ok(allReplayTimeline.segments[0].events[0].triggerMs <= 500);
  assert.equal(allReplayTimeline.segments[1].startMs, 3950);

  // Keyboard repeat guard and Firebase Realtime Database rules check
  const appSource = readRoot('js/app.js');
  const keydownIdx = appSource.indexOf("window.addEventListener('keydown'");
  assert.ok(keydownIdx >= 0, 'keydown listener must exist in js/app.js');
  assert.ok(appSource.slice(keydownIdx, keydownIdx + 200).includes('if (e.repeat) return;'), 'keydown listener must ignore key repeat');

  const rulesJson = JSON.parse(readRoot('database.rules.json'));
  const timeValidate = rulesJson?.rules?.timeLeaderboards?.$configId?.$userId?.['.validate'] || '';
  assert.ok(timeValidate.includes("15000 + newData.child('wrong').val() * 3250"));

  // Idempotent localStorage Time Attack penalty migration in js/storage.js
  const storageBacking = new Map();
  const mockLocalStorage = {
    getItem: (k) => (storageBacking.has(k) ? storageBacking.get(k) : null),
    setItem: (k, v) => storageBacking.set(k, String(v)),
    removeItem: (k) => storageBacking.delete(k),
  };
  const storageCtx = {
    STORAGE_KEYS: { gameHistory: 'math_game_history_v1', questionStats: 'math_question_stats_v1' },
    ALL_MODE_MAX_QUESTIONS: 60,
    ALL_MODE_MAX_DURATION_MS: 1800000,
    ALL_MODE_WRONG_PENALTY_MS: 3000,
    gameHistoryCache: null,
    bestLocalSessionCache: new Map(),
    localStorage: mockLocalStorage,
    window: {},
    globalThis: {},
  };
  storageCtx.window = storageCtx;
  storageCtx.globalThis = storageCtx;
  vm.createContext(storageCtx);
  vm.runInContext(readRoot('js/storage.js'), storageCtx, { filename: 'js/storage.js' });

  const initialHistory = {
    'u1__cfg_geo_flag_country__all': [
      {
        mode: 'all',
        wrong: 4,
        right: 60,
        targetCount: 60,
        durationMs: 71714,
        playedAt: 1795899150476,
        q: [[0, 1, 0, 0, 69878, ['x'], 1]],
      },
      {
        mode: 'all',
        wrong: 0,
        right: 60,
        targetCount: 60,
        durationMs: 56513,
        playedAt: 1795898022383,
        q: [[0, 1, 0, 0, 56513]],
      },
      {
        mode: 'all',
        wrong: 2,
        right: 60,
        targetCount: 60,
        durationMs: 60000,
        playedAt: 1795890000000,
      },
    ],
    'u1__cfg_geo_flag_country': [
      {
        mode: '1min',
        wrong: 3,
        right: 25,
        score: 22,
        durationMs: 60000,
        playedAt: 1795890000000,
      },
    ],
  };
  mockLocalStorage.setItem('math_game_history_v1', JSON.stringify(initialHistory));

  assert.equal(storageCtx.migrateTimeAttackPenaltyInLocalStorage(), true);
  const migratedOnce = JSON.parse(mockLocalStorage.getItem('math_game_history_v1'));
  assert.equal(migratedOnce['u1__cfg_geo_flag_country__all'][0].durationMs, 83714);
  assert.equal(migratedOnce['u1__cfg_geo_flag_country__all'][1].durationMs, 56513);
  assert.equal(migratedOnce['u1__cfg_geo_flag_country__all'][2].durationMs, 66000);
  assert.equal(migratedOnce['u1__cfg_geo_flag_country__all'][2].wrongPenaltyApplied, true);
  assert.equal(migratedOnce['u1__cfg_geo_flag_country'][0].durationMs, 60000);

  // Second run must be a no-op (idempotent)
  assert.equal(storageCtx.migrateTimeAttackPenaltyInLocalStorage(), false);
  const migratedTwice = JSON.parse(mockLocalStorage.getItem('math_game_history_v1'));
  assert.equal(migratedTwice['u1__cfg_geo_flag_country__all'][0].durationMs, 83714);
  assert.equal(migratedTwice['u1__cfg_geo_flag_country__all'][2].durationMs, 66000);
});

// 10. Overview additive non-empty & not sole #1 filter
runCheck('Overview additive non-empty & not sole #1 filter', () => {
  const ovCtx = {
    VALID_LANG_FILTERS: ['en', 'pt', 'es', 'fr', 'de'],
    activeGameMode: '1min',
    overviewExcludedTags: new Set(['topic:geo']),
    overviewIncludeNonFirst: false,
    leaderboardsMap: {
      cfg_math_sole_one_only: {
        me: { userId: 'me', username: 'Me', score: 25, updatedAt: 1 },
      },
      cfg_math_sole_first: {
        me: { userId: 'me', username: 'Me', score: 30, updatedAt: 1 },
        u2: { userId: 'u2', username: 'Other', score: 20, updatedAt: 2 },
      },
      cfg_geo_excluded_second: {
        u2: { userId: 'u2', username: 'Other', score: 30, updatedAt: 1 },
        me: { userId: 'me', username: 'Me', score: 20, updatedAt: 2 },
      },
      cfg_geo_excluded_tied_first: {
        me: { userId: 'me', username: 'Me', score: 25, updatedAt: 1 },
        u2: { userId: 'u2', username: 'Other', score: 25, updatedAt: 2 },
      },
      cfg_geo_excluded_unranked_nonempty__p1: {
        u2: { userId: 'u2', username: 'Other', score: 18, updatedAt: 1 },
      },
    },
    timeLeaderboardsMap: {
      cfg_geo_excluded_tied_first: {
        me: { userId: 'me', username: 'Me', durationMs: 42000, wrong: 0, updatedAt: 1 },
        u2: { userId: 'u2', username: 'Other', durationMs: 42000, wrong: 0, updatedAt: 2 },
      },
      cfg_math_sole_first: {
        me: { userId: 'me', username: 'Me', durationMs: 38000, wrong: 0, updatedAt: 1 },
        u2: { userId: 'u2', username: 'Other', durationMs: 45000, wrong: 0, updatedAt: 2 },
      },
      cfg_geo_excluded_unranked_nonempty__p1: {
        u2: { userId: 'u2', username: 'Other', durationMs: 50000, wrong: 0, updatedAt: 1 },
      },
    },
    getBestLocalSession: () => null,
    getConfigCategory: (cfg) => cfg.category || 'math',
    isMiniConfig: (cfg) => Boolean(cfg && (cfg.isMini || /__p\d+$/.test(cfg.id))),
    saveOverviewIncludeNonFirst: () => {},
    saveOverviewExcludedFilters: () => {},
    window: {},
    globalThis: {},
  };
  ovCtx.window = ovCtx;
  ovCtx.globalThis = ovCtx;
  vm.createContext(ovCtx);
  vm.runInContext(readRoot('js/typed-input.js'), ovCtx, { filename: 'js/typed-input.js' });
  vm.runInContext(readRoot('js/leaderboard.js'), ovCtx, { filename: 'js/leaderboard.js' });
  vm.runInContext(readRoot('js/overview.js'), ovCtx, { filename: 'js/overview.js' });

  const testConfigs = [
    { id: 'cfg_math_empty', category: 'math', type: 'math' },
    { id: 'cfg_math_sole_one_only', category: 'math', type: 'math' },
    { id: 'cfg_math_sole_first', category: 'math', type: 'math' },
    { id: 'cfg_geo_excluded_empty', category: 'geo', type: 'quiz' },
    { id: 'cfg_geo_excluded_second', category: 'geo', type: 'quiz' },
    { id: 'cfg_geo_excluded_tied_first', category: 'geo', type: 'quiz' },
    { id: 'cfg_geo_excluded_unranked_nonempty__p1', category: 'geo', type: 'quiz', isMini: true },
    { id: 'cfg_math_visible_mini__p1', category: 'math', type: 'math', isMini: true },
  ];
  ovCtx.configs = testConfigs;

  // Check isNonEmptyAndNotSoleFirst in both 1min and all modes
  for (const mode of ['1min', 'all']) {
    assert.equal(
      ovCtx.isNonEmptyAndNotSoleFirst(ovCtx.getUserConfigPerformance('me', 'cfg_math_empty', mode)),
      false,
      `${mode}: empty board should be excluded`
    );
    assert.equal(
      ovCtx.isNonEmptyAndNotSoleFirst(ovCtx.getUserConfigPerformance('me', 'cfg_math_sole_first', mode)),
      false,
      `${mode}: multi-player sole #1 should be excluded`
    );
    assert.equal(
      ovCtx.isNonEmptyAndNotSoleFirst(ovCtx.getUserConfigPerformance('me', 'cfg_geo_excluded_tied_first', mode)),
      true,
      `${mode}: tied #1 should be included`
    );
    assert.equal(
      ovCtx.isNonEmptyAndNotSoleFirst(ovCtx.getUserConfigPerformance('me', 'cfg_geo_excluded_unranked_nonempty__p1', mode)),
      true,
      `${mode}: unranked on non-empty board should be included`
    );
  }
  assert.equal(
    ovCtx.isNonEmptyAndNotSoleFirst(ovCtx.getUserConfigPerformance('me', 'cfg_math_sole_one_only', '1min')),
    false,
    '1min: 1-player sole #1 should be excluded'
  );
  assert.equal(
    ovCtx.isNonEmptyAndNotSoleFirst(ovCtx.getUserConfigPerformance('me', 'cfg_geo_excluded_second', '1min')),
    true,
    '1min: ranked #2 should be included'
  );

  // Build items and verify filterOverviewScopedItems with overviewIncludeNonFirst = false vs true
  const items = testConfigs.map((cfg) => ({
    cfg,
    cat: cfg.category,
    perf: ovCtx.getUserConfigPerformance('me', cfg.id, '1min'),
  }));

  const sigOff = ovCtx.getOverviewFilterSignature();
  const offScoped = ovCtx.filterOverviewScopedItems(items);
  assert.equal(offScoped.allItems.length, offScoped.fullItems.length + offScoped.miniItems.length);
  assert.deepEqual(
    Array.from(offScoped.fullItems, (it) => it.cfg.id),
    ['cfg_math_empty', 'cfg_math_sole_one_only', 'cfg_math_sole_first']
  );
  assert.deepEqual(
    Array.from(offScoped.miniItems, (it) => it.cfg.id),
    ['cfg_math_visible_mini__p1']
  );
  assert.deepEqual(
    Array.from(offScoped.allItems, (it) => it.cfg.id),
    [
      'cfg_math_empty',
      'cfg_math_sole_one_only',
      'cfg_math_sole_first',
      'cfg_math_visible_mini__p1',
    ]
  );

  // Also ensure a visible Full board where user is #2 stays strictly in Full (and All), never Mini
  ovCtx.leaderboardsMap.cfg_math_visible_full_second = {
    u2: { userId: 'u2', username: 'Other', score: 30, updatedAt: 1 },
    me: { userId: 'me', username: 'Me', score: 15, updatedAt: 2 },
  };
  ovCtx.invalidateRankedLeaderboardCache('cfg_math_visible_full_second', '1min');
  const fullSecondCfg = { id: 'cfg_math_visible_full_second', category: 'math', type: 'math' };
  ovCtx.configs = [...testConfigs, fullSecondCfg];
  const itemsWithVisibleFullSecond = [
    ...items,
    {
      cfg: fullSecondCfg,
      cat: 'math',
      perf: ovCtx.getUserConfigPerformance('me', 'cfg_math_visible_full_second', '1min'),
    },
  ];

  ovCtx.overviewIncludeNonFirst = true;
  const sigOn = ovCtx.getOverviewFilterSignature();
  assert.notEqual(sigOn, sigOff, 'Filter signature should change when overviewIncludeNonFirst toggles');

  const onScoped = ovCtx.filterOverviewScopedItems(itemsWithVisibleFullSecond);
  assert.equal(onScoped.allItems.length, onScoped.fullItems.length + onScoped.miniItems.length);
  assert.deepEqual(
    Array.from(onScoped.fullItems, (it) => it.cfg.id),
    [
      'cfg_math_empty',
      'cfg_math_sole_one_only',
      'cfg_math_sole_first',
      'cfg_geo_excluded_second',
      'cfg_geo_excluded_tied_first',
      'cfg_math_visible_full_second',
    ]
  );
  assert.deepEqual(
    Array.from(onScoped.miniItems, (it) => it.cfg.id),
    [
      'cfg_geo_excluded_unranked_nonempty__p1',
      'cfg_math_visible_mini__p1',
    ]
  );
  assert.deepEqual(
    Array.from(onScoped.allItems, (it) => it.cfg.id),
    [
      'cfg_math_empty',
      'cfg_math_sole_one_only',
      'cfg_math_sole_first',
      'cfg_geo_excluded_second',
      'cfg_geo_excluded_tied_first',
      'cfg_geo_excluded_unranked_nonempty__p1',
      'cfg_math_visible_mini__p1',
      'cfg_math_visible_full_second',
    ]
  );

  // Verify countNonEmptyNotSoleFirst across 1min and all modes
  assert.deepEqual(
    { ...ovCtx.countNonEmptyNotSoleFirst('me', '1min') },
    { total: 4, full: 3, mini: 1 }
  );
  assert.deepEqual(
    { ...ovCtx.countNonEmptyNotSoleFirst('me', 'all') },
    { total: 2, full: 1, mini: 1 }
  );
});

// 14. Swiss Cantons configs, flag SVGs, canton maps, overview filters & OG cards
await runAsyncCheck('Swiss Cantons configs, flag SVGs, canton maps, overview filters & OG cards', async () => {
  const [common, boardCard, labelsMod] = await Promise.all([
    import('../lib/og/common.js'),
    import('../lib/og/leaderboard-card.js'),
    import('../lib/config-labels.js'),
  ]);

  const chPairs = [
    ['flag', 'canton'], ['canton', 'flag'],
    ['map', 'canton'], ['canton', 'map'],
    ['code', 'canton'], ['canton', 'code'],
    ['canton', 'capital'], ['capital', 'canton'],
    ['map', 'flag'], ['flag', 'map'],
    ['flag', 'code'], ['code', 'flag'],
    ['flag', 'capital'], ['capital', 'flag'],
    ['map', 'code'], ['code', 'map'],
    ['map', 'capital'], ['capital', 'map'],
    ['code', 'capital'], ['capital', 'code'],
  ];

  // Verify all 26 SVG flag files exist with <svg and viewBox=
  const cantonsList = vm.runInContext('SWISS_CANTONS', rt);
  assert.equal(cantonsList.length, 26);
  for (const [code] of cantonsList) {
    const svgRel = `assets/flags/ch/${code}.svg`;
    const fullSvgPath = path.join(ROOT_DIR, svgRel);
    assert.ok(fs.existsSync(fullSvgPath), `Missing canton flag SVG: ${svgRel}`);
    const svgStr = fs.readFileSync(fullSvgPath, 'utf8');
    assert.ok(svgStr.toLowerCase().includes('<svg'), `Invalid SVG content in ${svgRel}`);
    assert.ok(/\bviewBox\s*=/i.test(svgStr), `Missing viewBox in ${svgRel}`);
  }

  // Verify all 20 Swiss canton configs exist, have 26 items, 4 regional mini-parts, and matching OG labels/samples
  const expectedChParts = [
    { label: 'West', len: 6 },
    { label: 'North & Plateau', len: 7 },
    { label: 'Central', len: 6 },
    { label: 'East & South', len: 7 },
  ];
  for (const [src, dst] of chPairs) {
    const cfgId = `cfg_geo_ch_${src}_${dst}`;
    const cfg = rt.getConfigById(cfgId);
    assert.ok(cfg, `Missing Swiss canton config: ${cfgId}`);
    assert.equal(cfg.category, 'geo');
    assert.equal(cfg.geoRegion, 'ch');
    assert.equal(cfg.items.length, 26);
    const parts = rt.getPartsForBaseQuizConfig(cfg);
    assert.equal(parts.length, 4, `${cfgId} should have 4 regional mini-parts`);
    const unionIdx = new Set();
    parts.forEach((p, idx) => {
      assert.equal(p.label, expectedChParts[idx].label);
      assert.equal(p.indices.length, expectedChParts[idx].len);
      p.indices.forEach((i) => unionIdx.add(i));
      const miniCfg = rt.getConfigById(`${cfgId}_p${idx + 1}`);
      assert.ok(miniCfg && miniCfg.isMini, `Missing mini-config ${cfgId}_p${idx + 1}`);
      assert.equal(miniCfg.partLabel, expectedChParts[idx].label);
      assert.equal(miniCfg.items.length, expectedChParts[idx].len);
      const dMiniIdx = rt.sampleQuizDistractorIndex(miniCfg, 0);
      const qMini = rt.buildQuizQuestionFromIndices(miniCfg, 0, dMiniIdx, 0);
      assert.notEqual(qMini.choices[0], qMini.choices[1], `${miniCfg.id}[0] duplicate choices`);
    });
    assert.equal(unionIdx.size, 26, `${cfgId} mini-parts union should cover all 26 cantons`);
    assert.ok(labelsMod.QUIZ_CONFIG_LABELS[cfgId], `Missing QUIZ_CONFIG_LABELS entry for ${cfgId}`);
    assert.ok(common.QUIZ_PREVIEW_SAMPLES[cfgId], `Missing QUIZ_PREVIEW_SAMPLES entry for ${cfgId}`);

    for (let qIdx = 0; qIdx < cfg.items.length; qIdx++) {
      const dIdx = rt.sampleQuizDistractorIndex(cfg, qIdx);
      const q = rt.buildQuizQuestionFromIndices(cfg, qIdx, dIdx, qIdx % 2);
      assert.notEqual(q.choices[0], q.choices[1], `${cfgId}[${qIdx}] duplicate choices`);
    }
  }
  assert.deepEqual(
    [1, 2, 3, 4].map((n) => labelsMod.getMiniPartLabel('cfg_geo_ch_flag_canton', n)),
    ['West', 'North & Plateau', 'Central', 'East & South']
  );
  assert.equal(labelsMod.formatConfigId('cfg_geo_ch_flag_canton_p3'), '🇨🇭 · 🚩 Flag → 🏔️ Canton · Central');

  // Verify canton map & flag rendering and formatting helpers
  const zhMap = rt.renderGeoMapSvg('chmap:ZH', { variant: 'prompt' });
  assert.ok(zhMap.includes('geo-map-target') && zhMap.includes('geo-map-lake'));
  const bsMap = rt.renderGeoMapSvg('chmap:BS', { variant: 'prompt' });
  assert.ok(bsMap.includes('geo-map-pin-ring'), 'Small canton BS should include highlight pin ring');
  const zhFlag = rt.renderGeoFlagHtml('chflag:ZH', { variant: 'choice' });
  assert.ok(zhFlag.includes('assets/flags/ch/ZH.svg') && zhFlag.includes('Zürich flag'));
  assert.equal(rt.formatQuizAnswerText('chflag:ZH'), '🚩 Zürich');
  assert.equal(rt.formatQuizAnswerText('chmap:ZH'), '🗺️ Zürich');
  assert.ok(rt.renderInlineQuizValHtml('chflag:ZH', true).includes('review-slot-flag'));

  // Verify Time Attack deck covers all 26 unique cantons across 60 questions (and 6 in West mini-part)
  const chFlagCfg = rt.getConfigById('cfg_geo_ch_flag_canton');
  assert.equal(rt.getAllModeTargetCount(chFlagCfg, 60), 60);
  const chDeck = rt.buildAllModeDeck(chFlagCfg, 60);
  assert.equal(chDeck.length, 60);
  assert.equal(new Set(chDeck).size, 26);
  for (let i = 1; i < chDeck.length; i++) {
    assert.notEqual(chDeck[i], chDeck[i - 1], 'Cycled Swiss deck should avoid consecutive repeats');
  }
  const chWestCfg = rt.getConfigById('cfg_geo_ch_flag_canton_p1');
  const chWestDeck = rt.buildAllModeDeck(chWestCfg, 60);
  assert.equal(chWestDeck.length, 60);
  assert.equal(new Set(chWestDeck).size, 6);
  for (let i = 1; i < chWestDeck.length; i++) {
    assert.notEqual(chWestDeck[i], chWestDeck[i - 1], 'Cycled Swiss West deck should avoid consecutive repeats');
  }

  // Verify replay encode/decode round-trip for Swiss canton quiz
  const chQ0 = rt.buildQuizQuestionFromIndices(chFlagCfg, 0, 1, 0);
  const chReplayParam = rt.encodeReplayParam({
    username: 'Helvetia',
    configId: 'cfg_geo_ch_flag_canton',
    score: 1,
    right: 1,
    wrong: 0,
    durationMs: 5000,
    questions: [{ ...chQ0, expected: chQ0.answer, answers: [chQ0.answer], wrongAnswers: [], right: 1, wrong: 0, durationMs: 900 }],
  });
  const chReplayDecoded = await rt.decodeReplayParam(chReplayParam);
  assert.equal(chReplayDecoded.configId, 'cfg_geo_ch_flag_canton');
  assert.equal(chReplayDecoded.questions[0].prompt, 'chflag:ZH');
  assert.equal(chReplayDecoded.questions[0].expected, 'Zürich');

  // Verify overview filters handle geo_region:* and geo:canton / geo:code
  const chOvConfigs = [
    { id: 'cfg_geo_flag_country', category: 'geo', geoRegion: 'world', type: 'quiz' },
    { id: 'cfg_geo_ch_flag_canton', category: 'geo', geoRegion: 'ch', type: 'quiz' },
    { id: 'cfg_geo_ch_code_capital', category: 'geo', geoRegion: 'ch', type: 'quiz' },
  ];
  const chExcluded = new Set(['geo_region:world']);
  const chOvCtx = {
    STUDY_LANGUAGE_META,
    STUDY_CEFR_ORDER,
    VALID_LANG_FILTERS: ['en', 'pt', 'es', 'fr', 'de'],
    configs: chOvConfigs,
    overviewExcludedTags: chExcluded,
    activeLearnLang: 'de',
    activeWithLang: 'en',
    getConfigCategory: (cfg) => cfg.category || 'math',
    getStudyLangDisplay: (code) => code.toUpperCase(),
    saveOverviewExcludedFilters: () => {},
  };
  chOvCtx.window = chOvCtx;
  chOvCtx.globalThis = chOvCtx;
  vm.createContext(chOvCtx);
  vm.runInContext(readRoot('js/overview.js'), chOvCtx, { filename: 'js/overview.js' });
  const chGroups = chOvCtx.getOverviewFilterGroups();
  assert.ok(chGroups.some((g) => g.label === 'Region' && g.options.some((o) => o.tag === 'geo_region:ch')));
  assert.equal(chOvCtx.isOverviewConfigVisible(chOvConfigs[0]), false);
  assert.equal(chOvCtx.isOverviewConfigVisible(chOvConfigs[1]), true);
  chExcluded.add('geo:code');
  assert.equal(chOvCtx.isOverviewConfigVisible(chOvConfigs[2]), false);
  assert.equal(chOvCtx.isOverviewConfigVisible(chOvConfigs[1]), true);

  // Verify OG leaderboard cards render VDOM cleanly for Swiss canton configs and Ticino flag uses horizontal stripes
  const tiShapes = common.OG_SAMPLE_FLAGS['chflag:TI'];
  assert.equal(tiShapes.length, 2);
  assert.equal(tiShapes[0].props.height, '30');
  assert.equal(tiShapes[1].props.height, '30');
  assert.equal(tiShapes[1].props.y, '30');
  assert.equal(boardCard.renderLeaderboardCard([{ rank: 1, username: 'Helvetia', score: 40 }], 'cfg_geo_ch_flag_canton').type, 'div');
  assert.equal(boardCard.renderLeaderboardCard([{ rank: 1, username: 'Helvetia', score: 40 }], 'cfg_geo_ch_canton_flag').type, 'div');
  assert.equal(boardCard.renderLeaderboardCard([{ rank: 1, username: 'Helvetia', score: 40 }], 'cfg_geo_ch_map_canton').type, 'div');
});

// 15. Kids Alphabet & Numbers audio configs, mini-parts, auto-sequence & OG cards
await runAsyncCheck('Kids Alphabet & Numbers audio configs, mini-parts, auto-sequence & OG cards', async () => {
  const [common, boardCard, labelsMod] = await Promise.all([
    import('../lib/og/common.js'),
    import('../lib/og/leaderboard-card.js'),
    import('../lib/config-labels.js'),
  ]);

  const langCodes = ['en', 'pt', 'es', 'fr', 'de'];
  const expectedAlphaParts = [
    { label: 'Vowels', len: 5 },
    { label: 'B–J', len: 7 },
    { label: 'K–R', len: 7 },
    { label: 'S–Z', len: 7 },
  ];
  const expectedNumParts = [
    { label: '0–5', len: 6 },
    { label: '6–10', len: 5 },
    { label: '11–15', len: 5 },
    { label: '16–20', len: 5 },
  ];

  for (const code of langCodes) {
    const suites = [
      { id: `cfg_lang_audio_alpha_${code}`, expectedLen: 26, parts: expectedAlphaParts, isPromptAudio: true },
      { id: `cfg_lang_alpha_audio_${code}`, expectedLen: 26, parts: expectedAlphaParts, isPromptAudio: false },
      { id: `cfg_lang_audio_num_${code}`, expectedLen: 21, parts: expectedNumParts, isPromptAudio: true },
      { id: `cfg_lang_num_audio_${code}`, expectedLen: 21, parts: expectedNumParts, isPromptAudio: false },
    ];
    for (const s of suites) {
      const cfg = rt.getConfigById(s.id);
      assert.ok(cfg, `Missing kids audio config: ${s.id}`);
      assert.equal(cfg.category, 'lang');
      assert.deepEqual(Array.from(cfg.langs), [code]);
      assert.equal(cfg.items.length, s.expectedLen);

      const parts = rt.getPartsForBaseQuizConfig(cfg);
      assert.equal(parts.length, 4, `${s.id} should have 4 mini-parts`);
      const unionIdx = new Set();
      parts.forEach((p, idx) => {
        assert.equal(p.label, s.parts[idx].label);
        assert.equal(p.indices.length, s.parts[idx].len);
        p.indices.forEach((i) => unionIdx.add(i));
        const miniCfg = rt.getConfigById(`${s.id}_p${idx + 1}`);
        assert.ok(miniCfg && miniCfg.isMini, `Missing mini-config ${s.id}_p${idx + 1}`);
        assert.equal(miniCfg.partLabel, s.parts[idx].label);
        assert.equal(miniCfg.items.length, s.parts[idx].len);
        const dMiniIdx = rt.sampleQuizDistractorIndex(miniCfg, 0);
        const qMini = rt.buildQuizQuestionFromIndices(miniCfg, 0, dMiniIdx, 0);
        assert.notEqual(qMini.choices[0], qMini.choices[1], `${miniCfg.id}[0] duplicate choices`);
      });
      assert.equal(unionIdx.size, s.expectedLen, `${s.id} mini-parts union should cover all ${s.expectedLen} items`);

      for (let qIdx = 0; qIdx < cfg.items.length; qIdx++) {
        const dIdx = rt.sampleQuizDistractorIndex(cfg, qIdx);
        const q = rt.buildQuizQuestionFromIndices(cfg, qIdx, dIdx, qIdx % 2);
        assert.notEqual(q.choices[0], q.choices[1], `${s.id}[${qIdx}] duplicate choices`);
      }

      assert.ok(labelsMod.QUIZ_CONFIG_LABELS[s.id], `Missing QUIZ_CONFIG_LABELS for ${s.id}`);
      assert.ok(common.QUIZ_PREVIEW_SAMPLES[s.id], `Missing QUIZ_PREVIEW_SAMPLES for ${s.id}`);
      assert.equal(boardCard.renderLeaderboardCard([{ rank: 1, username: 'Kid', score: 25 }], s.id).type, 'div');
    }
  }

  assert.deepEqual(
    [1, 2, 3, 4].map((n) => labelsMod.getMiniPartLabel('cfg_lang_audio_alpha_en', n)),
    ['Vowels', 'B–J', 'K–R', 'S–Z']
  );
  assert.deepEqual(
    [1, 2, 3, 4].map((n) => labelsMod.getMiniPartLabel('cfg_lang_num_audio_fr', n)),
    ['0–5', '6–10', '11–15', '16–20']
  );
  assert.equal(labelsMod.formatConfigId('cfg_lang_audio_alpha_pt_p1'), '🇧🇷 🔊 Audio → Aa · Vowels');
  assert.equal(labelsMod.formatConfigId('cfg_lang_num_audio_de_p4'), '🇩🇪 123 → 🔊 Audio · 16–20');

  // Audio token helpers & review formatting
  assert.equal(rt.isAudioToken('audio:pt:bê|Bb'), true);
  assert.equal(rt.isAudioToken('chflag:ZH'), false);
  const parsedTok = rt.parseAudioToken('audio:de:sieben|7');
  assert.deepEqual({ ...parsedTok }, { lang: 'de', spoken: 'sieben', label: '7' });
  assert.equal(rt.formatQuizAnswerText('audio:fr:hache|Hh'), '🔊 Hh');
  assert.ok(rt.renderInlineQuizValHtml('audio:es:cinco|5', true).includes('review-slot-audio'));

  const alphaCfg = rt.getConfigById('cfg_lang_audio_alpha_pt');
  const alphaQ0 = rt.buildQuizQuestionFromIndices(alphaCfg, 7, 1, 0);
  assert.deepEqual({ ...rt.getStudyReviewSpeakPayload(alphaCfg, alphaQ0) }, { text: 'agá', lang: 'pt' });

  const numRevCfg = rt.getConfigById('cfg_lang_num_audio_de');
  const numQ7 = rt.buildQuizQuestionFromIndices(numRevCfg, 7, 2, 1);
  assert.deepEqual({ ...rt.getStudyReviewSpeakPayload(numRevCfg, numQ7) }, { text: 'sieben', lang: 'de' });

  // Time Attack decks for small 5-item mini-sets & full sets avoid consecutive repeats
  for (const miniId of ['cfg_lang_audio_alpha_en_p1', 'cfg_lang_num_audio_es_p2']) {
    const miniCfg = rt.getConfigById(miniId);
    assert.equal(rt.getAllModeTargetCount(miniCfg, 60), 60);
    const deck = rt.buildAllModeDeck(miniCfg, 60);
    assert.equal(deck.length, 60);
    assert.equal(new Set(deck).size, 5);
    for (let i = 1; i < deck.length; i++) {
      assert.notEqual(deck[i], deck[i - 1], `Cycled ${miniId} deck should avoid consecutive repeats`);
    }
  }

  // Replay encode/decode round-trip for Audio -> Aa and 123 -> Audio
  const audioReplayParam = rt.encodeReplayParam({
    username: 'Leo',
    configId: 'cfg_lang_audio_alpha_pt',
    score: 1,
    right: 1,
    wrong: 0,
    durationMs: 4000,
    questions: [{ ...alphaQ0, expected: alphaQ0.answer, answers: [alphaQ0.answer], wrongAnswers: [], right: 1, wrong: 0, durationMs: 850 }],
  });
  const audioReplayDecoded = await rt.decodeReplayParam(audioReplayParam);
  assert.equal(audioReplayDecoded.configId, 'cfg_lang_audio_alpha_pt');
  assert.equal(audioReplayDecoded.questions[0].prompt, 'audio:pt:agá|Hh');
  assert.equal(audioReplayDecoded.questions[0].expected, 'Hh');

  const choiceAudioReplayParam = rt.encodeReplayParam({
    username: 'Mia',
    configId: 'cfg_lang_num_audio_de',
    score: 1,
    right: 1,
    wrong: 0,
    durationMs: 4000,
    questions: [{ ...numQ7, expected: numQ7.answer, answers: [numQ7.answer], wrongAnswers: [], right: 1, wrong: 0, durationMs: 950 }],
  });
  const choiceAudioDecoded = await rt.decodeReplayParam(choiceAudioReplayParam);
  assert.equal(choiceAudioDecoded.configId, 'cfg_lang_num_audio_de');
  assert.equal(choiceAudioDecoded.questions[0].prompt, '7');
  assert.equal(choiceAudioDecoded.questions[0].expected, 'audio:de:sieben|7');

  // Auto-sequence playback order & cancellation with mocked SpeechSynthesis
  const spokenEvents = [];
  const activeIndices = [];
  let seqCompleted = false;
  let cancelCount = 0;
  function FakeUtterance(text) {
    this.text = text;
    this.lang = '';
    this.rate = 1;
    this.voice = null;
    this.onend = null;
    this.onerror = null;
  }
  const speechCtx = {
    STUDY_LANGUAGE_META,
    isSoundEnabled: true,
    setTimeout,
    clearTimeout,
    SpeechSynthesisUtterance: FakeUtterance,
    speechSynthesis: {
      getVoices: () => [{ lang: 'fr-FR', name: 'French', default: true }],
      cancel: () => { cancelCount += 1; },
      speak: (utt) => {
        spokenEvents.push({ text: utt.text, lang: utt.lang });
        setTimeout(() => { if (utt.onend) utt.onend(); }, 5);
      },
    },
    window: {},
    globalThis: {},
  };
  speechCtx.window = speechCtx;
  speechCtx.globalThis = speechCtx;
  vm.createContext(speechCtx);
  vm.runInContext(readRoot('js/audio-speech.js'), speechCtx, { filename: 'js/audio-speech.js' });

  await new Promise((resolve) => {
    const ok = speechCtx.playAudioChoiceSequence(['audio:fr:trois|3', 'audio:fr:sept|7'], {
      delayMs: 0,
      gapMs: 10,
      onChoiceActive: (idx) => activeIndices.push(idx),
      onComplete: () => {
        seqCompleted = true;
        resolve();
      },
    });
    assert.equal(ok, true);
  });
  assert.equal(seqCompleted, true);
  assert.deepEqual(spokenEvents, [
    { text: 'trois', lang: 'fr-FR' },
    { text: 'sept', lang: 'fr-FR' },
  ]);
  assert.deepEqual(activeIndices, [0, -1, 1, -1]);

  // Verify stopQuizAudioPlayback cancels a queued second choice before it speaks
  const cancelEvents = [];
  speechCtx.speechSynthesis.speak = (utt) => {
    cancelEvents.push(utt.text);
    setTimeout(() => { if (utt.onend) utt.onend(); }, 5);
  };
  let cancelledSeqCompleted = false;
  speechCtx.playAudioChoiceSequence(['audio:es:uno|1', 'audio:es:dos|2'], {
    delayMs: 0,
    gapMs: 40,
    onComplete: () => { cancelledSeqCompleted = true; },
  });
  await new Promise((r) => setTimeout(r, 15));
  const cancelBefore = cancelCount;
  speechCtx.stopQuizAudioPlayback();
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(cancelEvents, ['uno']);
  assert.equal(cancelledSeqCompleted, false);
  assert.ok(cancelCount > cancelBefore);
});

// 15. Typed Answer mode: eligibility, prefix-of-any-word trie, handleTypedCharInput, replays, rules & OG cards
await runAsyncCheck('Typed Answer mode: eligibility, prefix-of-any-word trie, handleTypedCharInput, replays, rules & OG cards', async () => {
  // Eligibility
  assert.equal(rt.isTypedEligibleConfig(rt.getConfigById('cfg_add-sub_0_10_0_10_0_20')), false);
  assert.equal(rt.isTypedEligibleConfig(rt.getConfigById('cfg_geo_country_flag')), false);
  assert.equal(rt.isTypedEligibleConfig(rt.getConfigById('cfg_geo_country_map')), false);
  assert.equal(rt.isTypedEligibleConfig(rt.getConfigById('cfg_geo_ch_canton_flag')), false);
  assert.equal(rt.isTypedEligibleConfig(rt.getConfigById('cfg_lang_en_emoji')), false);
  assert.equal(rt.isTypedEligibleConfig(rt.getConfigById('cfg_lang_alpha_audio_en')), false);

  for (const id of [
    'cfg_geo_flag_country',
    'cfg_geo_country_capital',
    'cfg_geo_ch_flag_canton',
    'cfg_lang_pt_en',
    'cfg_lang_emoji_en',
    'cfg_lang_audio_alpha_en',
    'cfg_lang_audio_num_en',
    'cfg_study_de_en_a1_vocab_en_de',
    'cfg_study_en_en_a1_articles',
    'cfg_chem_symbol_name',
    'cfg_other_char_morse',
  ]) {
    assert.equal(rt.isTypedEligibleConfig(rt.getConfigById(id)), true, `Expected typed-eligible: ${id}`);
  }

  // Incompatibility helpers & reasons for Option B (mark, don't hide)
  const mathCfg = rt.getConfigById('cfg_add-sub_0_10_0_10_0_20');
  const flagAnsCfg = rt.getConfigById('cfg_geo_country_flag');
  const mapAnsCfg = rt.getConfigById('cfg_geo_country_map');
  const emojiAnsCfg = rt.getConfigById('cfg_lang_en_emoji');
  const audioAnsCfg = rt.getConfigById('cfg_lang_alpha_audio_en');
  const typedOkCfg = rt.getConfigById('cfg_geo_flag_country');

  assert.equal(rt.isConfigIncompatibleWithInput(mathCfg, 'type'), true);
  assert.equal(rt.isConfigIncompatibleWithInput(mathCfg, 'choice'), false);
  assert.equal(rt.isConfigIncompatibleWithInput(flagAnsCfg, 'type'), true);
  assert.equal(rt.isConfigIncompatibleWithInput(mapAnsCfg, 'type'), true);
  assert.equal(rt.isConfigIncompatibleWithInput(emojiAnsCfg, 'type'), true);
  assert.equal(rt.isConfigIncompatibleWithInput(audioAnsCfg, 'type'), true);
  assert.equal(rt.isConfigIncompatibleWithInput(typedOkCfg, 'type'), false);
  assert.equal(rt.isConfigIncompatibleWithInput(flagAnsCfg, 'choice'), false);

  const reasons = [mathCfg, audioAnsCfg, mapAnsCfg, flagAnsCfg, emojiAnsCfg].map((c) => rt.getTypedIncompatibleReason(c));
  reasons.forEach((msg) => {
    assert.ok(typeof msg === 'string' && msg.length > 0 && msg.includes('Standard'), `Invalid incompatible reason: ${msg}`);
  });
  assert.equal(new Set(reasons).size, reasons.length, 'Expected distinct incompatibility messages per answer type');

  // Typed mode sorting puts compatible categories/configs first without hiding incompatible entries (and without recursion)
  const compatSortCtx = {
    window: {},
    globalThis: {},
    console,
    ALL_OPS: ['+', '-', '×', '÷'],
    STORAGE_KEYS: { localConfigs: 'local_cfg_test' },
    CONFIG_MIN_BOUND: -999,
    CONFIG_MAX_BOUND: 999,
    MAX_LOCAL_CONFIGS: 12,
    BUILTIN_QUIZ_CONFIGS: [
      { id: 'cfg_add-sub_0_10_0_10_0_20', category: 'math', type: 'math', ops: ['+', '-'], min1: 0, max1: 10, min2: 0, max2: 10, min3: 0, max3: 20 },
      { id: 'cfg_geo_country_flag', category: 'geo', type: 'quiz', label: 'Country → Flag', items: [['France', 'chflag:ZH'], ['Spain', 'chflag:BE']] },
      { id: 'cfg_geo_flag_country', category: 'geo', type: 'quiz', label: 'Flag → Country', items: [['🇫🇷', 'France'], ['🇪🇸', 'Spain']] },
    ],
    configs: [],
    configsByIdMap: new Map(),
    localConfigsCache: null,
    activeGameMode: '1min_type',
    activeConfigId: 'cfg_add-sub_0_10_0_10_0_20',
    leaderboardsMap: {
      'cfg_add-sub_0_10_0_10_0_20': { u1: { score: 10 }, u2: { score: 11 }, u3: { score: 12 } },
      cfg_geo_country_flag: { u1: { score: 8 }, u2: { score: 9 } },
    },
    timeLeaderboardsMap: {},
    typedLeaderboardsMap: {},
    typedTimeLeaderboardsMap: {},
    isVisualVal: rt.isVisualVal,
    localStorage: { getItem: () => null, setItem: () => {} },
  };
  compatSortCtx.window = compatSortCtx;
  compatSortCtx.globalThis = compatSortCtx;
  vm.createContext(compatSortCtx);
  vm.runInContext(readRoot('js/typed-input.js'), compatSortCtx, { filename: 'js/typed-input.js' });
  vm.runInContext(readRoot('js/configs.js'), compatSortCtx, { filename: 'js/configs.js' });
  compatSortCtx.configs = [...compatSortCtx.BUILTIN_QUIZ_CONFIGS];
  compatSortCtx.rebuildConfigsIndex();
  compatSortCtx.sortConfigsByLeaderboardSize();
  assert.equal(compatSortCtx.configs.length, 3, 'Incompatible configs must remain in configs list');
  assert.equal(compatSortCtx.configs[0].id, 'cfg_geo_flag_country', 'Compatible config should sort ahead in 1min_type mode');
  assert.ok(compatSortCtx.compareCategoriesByPopularity('geo', 'math') < 0, 'Compatible category should sort ahead of Math in 1min_type mode');
  const geoBaseIds = compatSortCtx.getBaseConfigsForCategory('geo').map((c) => c.id);
  assert.deepEqual(geoBaseIds, ['cfg_geo_flag_country', 'cfg_geo_country_flag']);

  // World Countries prefix-of-any-word trie
  const worldCfg = rt.getConfigById('cfg_geo_flag_country');
  const worldIdx = rt.getTypedPrefixIndex(worldCfg);
  assert.equal(worldIdx.keyboardType, 'qwerty');
  assert.equal(rt.getTypedValidNextChars(worldIdx, 'j').has('z'), false);
  assert.equal(rt.getTypedValidNextChars(worldIdx, 'j').has('a'), true);
  assert.equal(rt.evaluateTypedPrefix(worldIdx, '🇯🇵', 'Japan', 'jap').status, 'right');
  assert.equal(rt.evaluateTypedPrefix(worldIdx, '🇬🇧', 'United Kingdom', 'kin').status, 'right');
  assert.equal(rt.evaluateTypedPrefix(worldIdx, '🇨🇮', "Côte d'Ivoire", 'ivo').status, 'right');
  assert.equal(rt.evaluateTypedPrefix(worldIdx, '🇳🇪', 'Niger', 'niger').status, 'right');
  assert.equal(rt.evaluateTypedPrefix(worldIdx, '🇳🇬', 'Nigeria', 'niger').status, 'continue');
  assert.equal(rt.evaluateTypedPrefix(worldIdx, '🇳🇬', 'Nigeria', 'nigeri').status, 'right');
  assert.equal(rt.evaluateTypedPrefix(worldIdx, '🇰🇵', 'North Korea', 'korea').status, 'ambiguous');
  assert.equal(rt.evaluateTypedPrefix(worldIdx, '🇫🇷', 'France', 'g').status, 'wrong');

  // Study vocab (article stripping via word tails + exactIds resolution) & zero-article em-dash
  const deVocabIdx = rt.getTypedPrefixIndex(rt.getConfigById('cfg_study_de_en_a1_vocab_en_de'));
  assert.equal(rt.evaluateTypedPrefix(deVocabIdx, 'house', 'das Haus', 'hau').status, 'continue');
  assert.equal(rt.evaluateTypedPrefix(deVocabIdx, 'house', 'das Haus', 'haus').status, 'right');
  assert.equal(rt.evaluateTypedPrefix(deVocabIdx, 'homework', 'die Hausaufgabe', 'haus').status, 'continue');
  assert.equal(rt.evaluateTypedPrefix(deVocabIdx, 'homework', 'die Hausaufgabe', 'hausa').status, 'right');

  const enArtIdx = rt.getTypedPrefixIndex(rt.getConfigById('cfg_study_en_en_a1_articles'));
  assert.equal(enArtIdx.hasEmDash, true);
  assert.equal(rt.evaluateTypedPrefix(enArtIdx, 'I love ___ music.', '—', '—').status, 'right');
  assert.equal(rt.evaluateTypedPrefix(enArtIdx, 'I have ___ dog.', 'a', 'a').status, 'right');
  assert.equal(rt.evaluateTypedPrefix(enArtIdx, 'She ate ___ apple.', 'an', 'a').status, 'continue');
  assert.equal(rt.evaluateTypedPrefix(enArtIdx, 'She ate ___ apple.', 'an', 'an').status, 'right');

  // Morse & Digits keyboards + normalizeTypedKeyInput
  const morseIdx = rt.getTypedPrefixIndex(rt.getConfigById('cfg_other_char_morse'));
  assert.equal(morseIdx.keyboardType, 'morse');
  assert.equal(rt.normalizeTypedKeyInput('•', morseIdx), '.');
  assert.equal(rt.normalizeTypedKeyInput('−', morseIdx), '-');
  assert.equal(rt.evaluateTypedPrefix(morseIdx, 'A', '• −', '.-').status, 'right');

  const numIdx = rt.getTypedPrefixIndex(rt.getConfigById('cfg_lang_audio_num_en'));
  assert.equal(numIdx.keyboardType, 'digits');

  // Gameplay handleTypedCharInput: wrong clears & retries without skip or reveal; invalid letters ignored
  let nextQuestionCalls = 0;
  let penaltyFlashCalls = 0;
  const typedGameCtx = {
    isPlaying: true,
    isReplaying: false,
    isPracticeMode: false,
    activePlayMode: 'all_type',
    activeConfigId: 'cfg_geo_flag_country',
    userId: 'u_test',
    quizChoiceLockTimeout: null,
    rightCount: 0,
    wrongCount: 0,
    currentStreak: 0,
    typedAnswer: '',
    isWrong: false,
    isTypedAmbiguous: false,
    questionStartTime: Date.now() - 200,
    currentGameQuestions: [],
    allModeDeck: [1],
    allModeTargetCount: 2,
    gameStartTime: Date.now() - 2000,
    isRaceMode: false,
    ALL_MODE_WRONG_PENALTY_MS: 3000,
    hudScoreLabel: {},
    scoreDisplay: {},
    rightDisplay: {},
    wrongDisplay: {},
    timerDisplay: {},
    formatDurationMs: rt.formatDurationMs,
    currentQuestion: {
      nums: [0, 1, 0],
      op: '?',
      missingIndex: 0,
      prompt: '🇯🇵',
      answer: 'Japan',
      key: 'quiz_0',
    },
    currentQuestionRecord: {
      nums: [0, 1, 0],
      op: '?',
      missingIndex: 0,
      prompt: '🇯🇵',
      expected: 'Japan',
      answers: [],
      wrongAnswers: [],
      right: 0,
      wrong: 0,
      durationMs: 0,
    },
    getActiveConfig: () => worldCfg,
    getBaseConfig: (c) => c,
    isQuizConfig: (c) => Boolean(c && c.type === 'quiz'),
    isVisualVal: rt.isVisualVal,
    isAudioVal: () => false,
    stopQuizAudioPlayback: () => {},
    playKeyClickSound: () => {},
    playRightSound: () => {},
    playWrongSound: () => {},
    updateQuestionLastPerformance: () => {},
    window: {},
    globalThis: {},
  };
  typedGameCtx.window = typedGameCtx;
  typedGameCtx.globalThis = typedGameCtx;
  vm.createContext(typedGameCtx);
  vm.runInContext(readRoot('js/typed-input.js'), typedGameCtx, { filename: 'js/typed-input.js' });
  vm.runInContext(readRoot('js/game.js'), typedGameCtx, { filename: 'js/game.js' });
  typedGameCtx.flashTimerPenalty = () => { penaltyFlashCalls += 1; };
  typedGameCtx.renderQuestion = () => {};
  typedGameCtx.nextQuestion = () => { nextQuestionCalls += 1; };
  typedGameCtx.finishGame = () => {};

  // Wrong enabled letter 'g' for Japan -> marks wrong, +3s penalty flash, stays on same question
  typedGameCtx.handleTypedCharInput('g');
  assert.equal(typedGameCtx.wrongCount, 1);
  assert.equal(typedGameCtx.isWrong, true);
  assert.equal(typedGameCtx.typedAnswer, 'g');
  assert.equal(nextQuestionCalls, 0);
  assert.equal(penaltyFlashCalls, 1);

  // Disabled/non-existent prefix letter 'x' -> ignored with 0 penalty
  typedGameCtx.handleTypedCharInput('x');
  assert.equal(typedGameCtx.wrongCount, 1);
  assert.equal(typedGameCtx.isWrong, true);

  // Next valid keystroke 'j' clears wrong state and starts fresh prefix for Japan
  typedGameCtx.handleTypedCharInput('j');
  assert.equal(typedGameCtx.isWrong, false);
  assert.equal(typedGameCtx.typedAnswer, 'j');
  typedGameCtx.handleTypedCharInput('a');
  assert.equal(typedGameCtx.typedAnswer, 'ja');
  // 'z' after 'ja' is invalid in UN countries (only Jamaica/Japan) -> ignored
  typedGameCtx.handleTypedCharInput('z');
  assert.equal(typedGameCtx.typedAnswer, 'ja');
  assert.equal(typedGameCtx.wrongCount, 1);
  // 'p' -> 'jap' uniquely identifies Japan -> right, advances to next question
  typedGameCtx.handleTypedCharInput('p');
  assert.equal(typedGameCtx.rightCount, 1);
  assert.equal(nextQuestionCalls, 1);
  assert.equal(typedGameCtx.currentGameQuestions.length, 1);
  assert.deepEqual(Array.from(typedGameCtx.currentGameQuestions[0].wrongAnswers), ['g']);

  // Replay encode/decode + timeline for 1min_type and all_type (with retry-in-place wrong attempts)
  const typedAllSession = {
    username: 'Ada',
    configId: 'cfg_geo_flag_country',
    mode: 'all_type',
    targetCount: 2,
    score: 0,
    right: 2,
    wrong: 2,
    durationMs: 8500,
    questions: [
      { nums: [0, 0, 0], op: '?', missingIndex: 0, answers: ['x', 'y', 'Afghanistan'], wrongAnswers: ['x', 'y'], right: 1, wrong: 2, durationMs: 1500 },
      { nums: [1, 0, 1], op: '?', missingIndex: 0, answers: ['Albania'], wrongAnswers: [], right: 1, wrong: 0, durationMs: 1000 },
    ],
    opponent: {
      username: 'Grace',
      mode: 'all_type',
      targetCount: 2,
      score: 2,
      right: 2,
      wrong: 0,
      durationMs: 3200,
      questions: [
        { nums: [0, 0, 0], op: '?', missingIndex: 0, answers: ['Afghanistan'], wrongAnswers: [], right: 1, wrong: 0, durationMs: 1600 },
        { nums: [1, 0, 1], op: '?', missingIndex: 0, answers: ['Albania'], wrongAnswers: [], right: 1, wrong: 0, durationMs: 1600 },
      ],
    },
  };
  const encodedTypedAll = rt.encodeReplayParam(typedAllSession);
  const decodedTypedAll = await rt.decodeReplayParam(encodedTypedAll);
  assert.equal(decodedTypedAll.mode, 'all_type');
  assert.equal(decodedTypedAll.targetCount, 2);
  assert.deepEqual(Array.from(decodedTypedAll.questions[0].wrongAnswers), ['x', 'y']);
  assert.equal(decodedTypedAll.questions[0].right, 1);
  const typedTimeline = rt.buildReplayTimeline(decodedTypedAll, 'cfg_geo_flag_country');
  assert.equal(typedTimeline.totalDurationMs, 8500);
  assert.equal(typedTimeline.segments[0].endMs, 7500);

  // Firebase rules check for typed nodes
  const rules = JSON.parse(readRoot('database.rules.json'));
  assert.ok(rules.rules.typedLeaderboards.$configId.$userId['.validate']);
  assert.ok(rules.rules.typedReplays.$configId.$userId['.validate']);
  assert.ok(rules.rules.typedTimeLeaderboards.$configId.$userId['.validate'].includes("15000 + newData.child('wrong').val() * 3000"));
  assert.ok(rules.rules.typedTimeReplays.$configId.$userId['.validate']);

  // Middleware + OG cards for typed modes
  const [mwMod, replayCardMod, boardCardMod, profileCardMod, homeCardMod] = await Promise.all([
    import('../middleware.js'),
    import('../lib/og/replay-card.js'),
    import('../lib/og/leaderboard-card.js'),
    import('../lib/og/user-profile-card.js'),
    import('../lib/og/home-card.js'),
  ]);

  const mwTyped = await mwMod.default(new Request('https://math-leaderboard.vercel.app/?config=cfg_geo_flag_country&mode=1min_type'));
  const mwTypedHtml = await mwTyped.text();
  assert.ok(mwTypedHtml.includes('(Typed)'));
  assert.ok(mwTypedHtml.includes('mode=1min_type'));

  const mwTypedReplay = await mwMod.default(new Request(`https://math-leaderboard.vercel.app/?replay=${encodeURIComponent(encodedTypedAll)}`));
  const mwTypedReplayHtml = await mwTypedReplay.text();
  assert.ok(mwTypedReplayHtml.includes('Time Attack (Typed)'));

  const ogDecoded = replayCardMod.decodeReplay(encodedTypedAll);
  assert.equal(ogDecoded.mode, 'all_type');
  const ogReplayTree = JSON.stringify(replayCardMod.renderReplayCard(ogDecoded));
  assert.ok(ogReplayTree.includes('Time Attack · Typed'));

  const ogBoardTree = JSON.stringify(boardCardMod.renderLeaderboardCard([], 'cfg_geo_flag_country', '1min_type'));
  assert.ok(ogBoardTree.includes('1-Min · Typed'));

  const ogProfileTree = JSON.stringify(profileCardMod.renderUserProfileCard({
    userId: 'u1',
    mode: 'all_type',
    username: 'Ada',
    gamesRanked: 1,
    firstPlaceCount: 1,
    bestRank: 1,
    topScore: '12.3s',
    performances: [],
  }));
  assert.ok(ogProfileTree.includes('TIME ATTACK · TYPED'));

  const ogHomeTree = JSON.stringify(homeCardMod.renderHomeOverviewCard({ activeGames: 1, uniquePlayers: 1, featuredGames: [] }, 'all_type'));
  assert.ok(ogHomeTree.includes('Time Attack'));
});

// Global Stats page, computeGlobalStats(), middleware & OG card check
await runAsyncCheck('Global Stats aggregation, HTML link, middleware & OG card', async () => {
  const indexHtml = readRoot('index.html');
  assert.ok(indexHtml.includes('id="open-stats-link"'), 'Missing #open-stats-link in index.html');
  assert.ok(indexHtml.includes('id="stats-view"'), 'Missing #stats-view in index.html');

  const statsCtx = {
    window: {},
    globalThis: {},
    document: {},
    navigator: {},
    localStorage: { getItem: () => null, setItem: () => {} },
    resolveConfigIdAlias: (id) => resolveConfigIdAlias(id),
    isMiniConfig: (c) => Boolean(c && (c.isMini || c.parentId)),
    getConfigCategory: (c) => (c && c.category) || 'math',
    isTypedEligibleConfig: (c) => Boolean(c && c.category !== 'math'),
    formatConfigLabel: (c) => (c && c.label) || (c && c.id) || '',
    getCategoryIcon: (cat) => ({ math: '🔢', geo: '🌍', lang: '💬', study: '🎓', other: '🧩' }[cat] || '🔢'),
  };
  statsCtx.window = statsCtx;
  statsCtx.globalThis = statsCtx;
  vm.createContext(statsCtx);
  vm.runInContext(readRoot('js/stats.js'), statsCtx, { filename: 'js/stats.js' });

  const now = 1760000000000;
  const sampleConfigs = [
    { id: 'cfg_add-sub_0_10_0_10_0_20', category: 'math', type: 'math' },
    { id: 'cfg_geo_flag_country', category: 'geo', type: 'quiz', label: 'Flag → Country' },
    { id: 'cfg_geo_flag_country_p1', category: 'geo', type: 'quiz', parentId: 'cfg_geo_flag_country', isMini: true, label: 'Flag → Country · Americas' },
    { id: 'cfg_lang_pt_en', category: 'lang', type: 'quiz', label: 'PT → EN' },
  ];
  const sampleMaps = {
    '1min': {
      'cfg_add-sub_0_10_0_10_0_20': {
        u1: { userId: 'u1', username: 'Ada', score: 25, right: 25, wrong: 0, durationMs: 60000, updatedAt: now - 3600 * 1000, hasReplay: true },
        u2: { userId: 'u2', username: 'Bob', score: 25, right: 26, wrong: 1, durationMs: 60000, updatedAt: now - 2 * 24 * 3600 * 1000 },
      },
      'cfg_geo_flag_country': {
        u1: { userId: 'u1', username: 'Ada', score: 18, right: 19, wrong: 1, durationMs: 60000, updatedAt: now - 10 * 24 * 3600 * 1000, hasReplay: true },
      },
    },
    all: {
      'cfg_geo_flag_country_p1': {
        u3: { userId: 'u3', username: 'Cleo', durationMs: 42100, right: 60, wrong: 1, targetCount: 60, updatedAt: now - 5000, hasReplay: true },
      },
    },
    '1min_type': {
      'cfg_lang_pt_en': {
        u1: { userId: 'u1', username: 'Ada', score: 30, right: 30, wrong: 0, durationMs: 60000, updatedAt: now - 10000 },
      },
    },
    all_type: {},
  };

  const allStats = statsCtx.computeGlobalStats({
    mode: 'all_modes',
    scope: 'all',
    now,
    maps: sampleMaps,
    configList: sampleConfigs,
    cloudConfigIds: new Set(['cfg_add-sub_0_10_0_10_0_20', 'cfg_mul_2_9_2_9_4_81']),
  });

  assert.equal(allStats.activeLeaderboards, 4);
  assert.equal(allStats.uniqueGamesPlayed, 4);
  assert.equal(allStats.customMathConfigs, 1);
  assert.equal(allStats.uniquePlayers, 3);
  assert.equal(allStats.totalEntries, 5);
  assert.equal(allStats.replayEntries, 3);
  assert.equal(allStats.flawlessEntries, 2);
  assert.equal(allStats.totalRight, 160);
  assert.equal(allStats.totalWrong, 3);
  assert.equal(allStats.totalAnswers, 163);
  assert.equal(allStats.accuracyPct, 98.2);
  // u1 and u2 tied at #1 on math 1min, u1 also #1 on geo 1min and lang 1min_type -> 3 crowns
  assert.equal(allStats.topPlayers[0].userId, 'u1');
  assert.equal(allStats.topPlayers[0].crowns, 3);
  assert.equal(allStats.records.best1Min.score, 25);
  assert.equal(allStats.records.best1MinTyped.score, 30);
  assert.equal(allStats.records.fastestAll.durationMs, 42100);
  assert.equal(allStats.latestEntries[0].userId, 'u3');

  const fullOnlyStats = statsCtx.computeGlobalStats({
    mode: 'all_modes',
    scope: 'full',
    now,
    maps: sampleMaps,
    configList: sampleConfigs,
    cloudConfigIds: new Set(),
  });
  assert.equal(fullOnlyStats.activeLeaderboards, 3);
  assert.equal(fullOnlyStats.totalEntries, 4);

  const singleModeStats = statsCtx.computeGlobalStats({
    mode: 'all',
    scope: 'all',
    now,
    maps: sampleMaps,
    configList: sampleConfigs,
    cloudConfigIds: new Set(),
  });
  assert.equal(singleModeStats.activeLeaderboards, 1);
  assert.equal(singleModeStats.uniquePlayers, 1);

  const [mwMod, statsCardMod] = await Promise.all([
    import('../middleware.js'),
    import('../lib/og/stats-card.js'),
  ]);

  const mwStats = await mwMod.default(new Request('https://math-leaderboard.vercel.app/?stats=1'));
  const mwStatsHtml = await mwStats.text();
  assert.ok(mwStatsHtml.includes('Global Stats — 1-Minute Quiz'));
  assert.ok(mwStatsHtml.includes('/api/og?stats=1'));

  const mwStatsAll = await mwMod.default(new Request('https://math-leaderboard.vercel.app/?stats=1&mode=all'));
  const mwStatsAllHtml = await mwStatsAll.text();
  assert.ok(mwStatsAllHtml.includes('Global Stats (Time Attack) — 1-Minute Quiz'));
  assert.ok(mwStatsAllHtml.includes('/api/og?stats=1&amp;mode=all'));

  const ogStatsData = statsCardMod.computeGlobalStatsFromMaps({
    boardsByMode: sampleMaps,
    cloudConfigs: { 'cfg_mul_2_9_2_9_4_81': {} },
    modeFilter: 'all_modes',
    now,
  });
  assert.equal(ogStatsData.activeLeaderboards, 4);
  assert.equal(ogStatsData.uniquePlayers, 3);
  assert.equal(ogStatsData.totalEntries, 5);

  const ogStatsTree = JSON.stringify(statsCardMod.renderStatsCard(ogStatsData));
  assert.ok(ogStatsTree.includes('GLOBAL STATS'));
  assert.ok(ogStatsTree.includes('Leaderboards'));
  assert.ok(ogStatsTree.includes('Ranked Entries'));
  assert.ok(ogStatsTree.includes('Topics Breakdown'));
});

// Trophy consistency, unfiltered totals, current-player-relative filter, gameplay control lock & post-game shield
runCheck('Trophy consistency, unfiltered totals, player-relative filter & game lock', () => {
  // 1) Pruned custom Math board & typed-mode eligibility consistency across overview.js and stats.js
  const prunedMathId = 'cfg_mul_3_9_3_9_9_81';
  const baseConfigs = [
    { id: 'cfg_add-sub_0_10_0_10_0_20', category: 'math', type: 'math' },
    { id: 'cfg_geo_flag_country', category: 'geo', type: 'quiz', label: 'Flag → Country' },
    { id: 'cfg_geo_flag_country_p1', category: 'geo', type: 'quiz', parentId: 'cfg_geo_flag_country', isMini: true, label: 'Flag → Country · Set 1' },
  ];
  const boards = {
    '1min': {
      'cfg_add-sub_0_10_0_10_0_20': {
        me: { userId: 'me', username: 'Me', score: 30, updatedAt: 1 },
        other: { userId: 'other', username: 'Other', score: 20, updatedAt: 2 },
      },
      [prunedMathId]: {
        other: { userId: 'other', username: 'Other', score: 25, updatedAt: 1 },
        me: { userId: 'me', username: 'Me', score: 15, updatedAt: 2 },
      },
      cfg_geo_flag_country: {
        other: { userId: 'other', username: 'Other', score: 22, updatedAt: 1 },
        me: { userId: 'me', username: 'Me', score: 18, updatedAt: 2 },
      },
      cfg_geo_flag_country_p1: {
        other: { userId: 'other', username: 'Other', score: 12, updatedAt: 1 },
      },
    },
    all: {
      cfg_geo_flag_country: {
        other: { userId: 'other', username: 'Other', durationMs: 40000, right: 60, wrong: 0, targetCount: 60, updatedAt: 1 },
      },
    },
    '1min_type': {
      // Stray math board in typed map must be ignored by both stats.js and overview.js
      [prunedMathId]: {
        other: { userId: 'other', username: 'Other', score: 99, updatedAt: 1 },
      },
      cfg_geo_flag_country: {
        other: { userId: 'other', username: 'Other', score: 21, updatedAt: 1 },
      },
    },
    all_type: {},
  };

  const ovCtx = {
    VALID_LANG_FILTERS: ['en', 'pt', 'es', 'fr', 'de'],
    activeGameMode: '1min',
    userId: 'me',
    overviewExcludedTags: new Set(['topic:geo']),
    overviewIncludeNonFirst: false,
    configs: baseConfigs,
    leaderboardsMap: boards['1min'],
    timeLeaderboardsMap: boards.all,
    typedLeaderboardsMap: boards['1min_type'],
    typedTimeLeaderboardsMap: boards.all_type,
    getBestLocalSession: () => null,
    getConfigCategory: (cfg) => (cfg && cfg.category) || 'math',
    isMiniConfig: (cfg) => Boolean(cfg && (cfg.isMini || cfg.parentId)),
    isTypedEligibleConfig: (cfg) => Boolean(cfg && cfg.category !== 'math'),
    resolveConfigIdAlias: (id) => resolveConfigIdAlias(id),
    saveOverviewIncludeNonFirst: () => {},
    saveOverviewExcludedFilters: () => {},
    window: {},
    globalThis: {},
  };
  ovCtx.window = ovCtx;
  ovCtx.globalThis = ovCtx;
  vm.createContext(ovCtx);
  vm.runInContext(readRoot('js/typed-input.js'), ovCtx, { filename: 'js/typed-input.js' });
  ovCtx.isTypedEligibleConfig = (cfg) => Boolean(cfg && cfg.category !== 'math');
  vm.runInContext(readRoot('js/leaderboard.js'), ovCtx, { filename: 'js/leaderboard.js' });
  vm.runInContext(readRoot('js/overview.js'), ovCtx, { filename: 'js/overview.js' });

  const statsCtx = {
    window: {},
    globalThis: {},
    document: {},
    navigator: {},
    localStorage: { getItem: () => null, setItem: () => {} },
    resolveConfigIdAlias: (id) => resolveConfigIdAlias(id),
    isMiniConfig: (c) => Boolean(c && (c.isMini || c.parentId)),
    getConfigCategory: (c) => (c && c.category) || 'math',
    isTypedEligibleConfig: (c) => Boolean(c && c.category !== 'math'),
    formatConfigLabel: (c) => (c && c.label) || (c && c.id) || '',
    getCategoryIcon: (cat) => ({ math: '🔢', geo: '🌍', lang: '💬', study: '🎓', other: '🧩' }[cat] || '🔢'),
  };
  statsCtx.window = statsCtx;
  statsCtx.globalThis = statsCtx;
  vm.createContext(statsCtx);
  vm.runInContext(readRoot('js/stats.js'), statsCtx, { filename: 'js/stats.js' });

  const otherEligible1Min = ovCtx.getEligibleConfigsForUserMode('other', '1min');
  assert.ok(
    otherEligible1Min.some((c) => c.id === prunedMathId),
    'Pruned custom Math board must be included in getEligibleConfigsForUserMode'
  );
  const prunedFallback = otherEligible1Min.find((c) => c.id === prunedMathId);
  assert.equal(prunedFallback.type, 'math');
  assert.deepEqual(Array.from(prunedFallback.ops), ['×']);

  const otherEligibleTyped = ovCtx.getEligibleConfigsForUserMode('other', '1min_type');
  assert.ok(
    !otherEligibleTyped.some((c) => c.id === prunedMathId),
    'Math board must be excluded from typed eligible configs in overview.js'
  );

  const globalStatsAll = statsCtx.computeGlobalStats({
    mode: 'all_modes',
    scope: 'all',
    maps: boards,
    configList: baseConfigs,
  });
  const statsOther = globalStatsAll.topPlayers.find((p) => p.userId === 'other');
  assert.equal(statsOther.crowns, 5, 'Stats should count 5 crowns for other (math pruned + geo + geo_p1 in 1min, geo in all, geo in 1min_type), ignoring stray math in 1min_type');
  assert.equal(
    ovCtx.countUserFirstPlacesAcrossAllModes('other', 'all'),
    statsOther.crowns,
    'overview.js countUserFirstPlacesAcrossAllModes must match stats.js crowns'
  );
  assert.equal(
    ovCtx.countUserFirstPlacesAcrossAllModes('other', 'full'),
    4,
    'Full scope should exclude geo_p1 mini crown'
  );
  assert.equal(
    ovCtx.countUserFirstPlacesAcrossAllModes('other', 'mini'),
    1,
    'Mini scope should include only geo_p1 crown'
  );

  // 2) Unfiltered totals stay unchanged while filters narrow the list
  const otherItems = otherEligible1Min.map((cfg) => ({
    cfg,
    cat: cfg.category,
    perf: ovCtx.getUserConfigPerformance('other', cfg.id, '1min'),
  }));
  const unfiltered = ovCtx.splitOverviewItemsByScope(otherItems);
  const filteredOff = ovCtx.filterOverviewScopedItems(otherItems);
  assert.equal(unfiltered.allItems.length, 4);
  assert.equal(unfiltered.fullItems.length, 3);
  assert.equal(unfiltered.miniItems.length, 1);
  assert.equal(filteredOff.allItems.length, 2, 'Excluded topic:geo should narrow filtered list only');
  assert.equal(unfiltered.allItems.filter((it) => it.perf.rank === 1).length, 3);

  // 3) Current-player-relative filter when viewing another player
  ovCtx.overviewIncludeNonFirst = true;
  const filteredRelativeToMe = ovCtx.filterOverviewScopedItems(otherItems, {
    getFilterPerf: (it) => ovCtx.getUserConfigPerformance('me', it.cfg.id, '1min'),
  });
  const relIds = filteredRelativeToMe.allItems.map((it) => it.cfg.id);
  assert.ok(
    relIds.includes('cfg_geo_flag_country') && relIds.includes('cfg_geo_flag_country_p1'),
    'Viewing other player with non-first filter ON must include boards where current player (me) is not sole #1, even when other IS sole #1'
  );

  // 4) Post-game tap/key shield (Option A) and two-tap End Game guard
  const bodyClasses = new Set();
  const quitClasses = new Set();
  let fakeNow = 10000;
  let clearedCount = 0;
  let nextTimerId = 1;
  const scheduled = new Map();
  let finishCalls = [];
  let blurCalls = 0;

  const gameCtx = {
    Date: { now: () => fakeNow },
    Math,
    console,
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      scheduled.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id) => {
      clearedCount += 1;
      scheduled.delete(id);
    },
    document: {
      activeElement: { blur: () => { blurCalls += 1; } },
      body: {
        classList: {
          add: (c) => bodyClasses.add(c),
          remove: (c) => bodyClasses.delete(c),
          toggle: (c, force) => {
            if (force === undefined) {
              if (bodyClasses.has(c)) bodyClasses.delete(c);
              else bodyClasses.add(c);
            } else if (force) bodyClasses.add(c);
            else bodyClasses.delete(c);
          },
        },
      },
    },
    usernameInput: { disabled: false, blur: () => { blurCalls += 1; } },
    themeToggleBtn: { disabled: false },
    quitBtn: {
      textContent: 'End Game',
      classList: {
        add: (c) => quitClasses.add(c),
        remove: (c) => quitClasses.delete(c),
      },
    },
    isPlaying: true,
    isReplaying: false,
    isRaceMode: false,
    isPracticeMode: false,
    activePlayMode: '1min',
    isAllMode: (m) => m === 'all' || m === 'all_type',
    stopReplay: () => {},
  };
  gameCtx.window = gameCtx;
  gameCtx.globalThis = gameCtx;
  vm.createContext(gameCtx);
  vm.runInContext(readRoot('js/game.js'), gameCtx, { filename: 'js/game.js' });

  // Option A post-game shield
  assert.equal(gameCtx.isPostGameLocked(), false);
  gameCtx.activatePostGameLock(850);
  assert.equal(gameCtx.isPostGameLocked(), true);
  assert.ok(bodyClasses.has('post-game-lock'));
  assert.ok(blurCalls >= 1);
  fakeNow = 10900;
  assert.equal(gameCtx.isPostGameLocked(), false);
  gameCtx.clearPostGameLock();
  assert.ok(!bodyClasses.has('post-game-lock'));

  // Gameplay control locks
  gameCtx.setPlayingControlsLocked(true);
  assert.ok(bodyClasses.has('is-playing-lock'));
  assert.equal(gameCtx.usernameInput.disabled, true);
  assert.equal(gameCtx.themeToggleBtn.disabled, true);
  gameCtx.setPlayingControlsLocked(false);
  assert.ok(!bodyClasses.has('is-playing-lock'));
  assert.equal(gameCtx.usernameInput.disabled, false);
  assert.equal(gameCtx.themeToggleBtn.disabled, false);

  // Two-tap End Game confirm guard
  gameCtx.finishGame = (saveScore, opts) => {
    finishCalls.push({ saveScore, opts });
  };
  gameCtx.handleQuitButtonClick();
  assert.equal(finishCalls.length, 0, 'First tap must arm confirmation, not end game');
  assert.ok(quitClasses.has('is-confirming'));
  assert.equal(gameCtx.quitBtn.textContent, 'Tap again to end game');

  gameCtx.handleQuitButtonClick();
  assert.equal(finishCalls.length, 1, 'Second tap must confirm and end game');
  assert.equal(finishCalls[0].saveScore, true);
  assert.equal(finishCalls[0].opts.lockPostGame, false);
  assert.ok(!quitClasses.has('is-confirming'));
  assert.equal(gameCtx.quitBtn.textContent, 'End Game');
  assert.ok(clearedCount >= 1);
});

await runAsyncCheck('Corrupt suffixed board keys ignored & Stats primaryMode favors crowns/boards', async () => {
  const { mergeLeaderboardsWithAliases, mergeTimeLeaderboardsWithAliases } = await import('../lib/og/common.js');
  const rawScoreBoards = {
    cfg_geo_flag_country: {
      p1: { userId: 'p1', username: 'Alice', score: 20, updatedAt: 100 },
      p2: { userId: 'p2', username: 'Bob', score: 10, updatedAt: 200 },
    },
    cfg_geo_flag_country__type: {
      p2: { userId: 'p2', username: 'Bob', score: 1, updatedAt: 900 },
    },
  };
  const mergedScore = mergeLeaderboardsWithAliases(rawScoreBoards);
  assert.ok(mergedScore.cfg_geo_flag_country);
  assert.equal(mergedScore.cfg_geo_flag_country__type, undefined);

  const rawTimeBoards = {
    cfg_geo_flag_country: {
      p1: { userId: 'p1', username: 'Alice', durationMs: 40000, right: 60, wrong: 0, updatedAt: 100 },
    },
    cfg_geo_flag_country__all_type: {
      p2: { userId: 'p2', username: 'Bob', durationMs: 30000, right: 60, wrong: 0, updatedAt: 900 },
    },
  };
  const mergedTime = mergeTimeLeaderboardsWithAliases(rawTimeBoards);
  assert.ok(mergedTime.cfg_geo_flag_country);
  assert.equal(mergedTime.cfg_geo_flag_country__all_type, undefined);

  const sampleConfigs = [
    { id: 'cfg_geo_flag_country', category: 'geo', type: 'quiz', label: 'Flag → Country' },
    { id: 'cfg_lang_en_pt', category: 'lang', type: 'quiz', label: 'EN → PT' },
  ];
  const boards = {
    '1min': {
      cfg_geo_flag_country: {
        u1: { userId: 'u1', username: 'One', score: 30, updatedAt: 100 },
        u2: { userId: 'u2', username: 'Two', score: 20, updatedAt: 100 },
      },
      cfg_lang_en_pt: {
        u1: { userId: 'u1', username: 'One', score: 10, updatedAt: 100 },
        u2: { userId: 'u2', username: 'Two', score: 25, updatedAt: 100 },
      },
      cfg_geo_flag_country__type: {
        u2: { userId: 'u2', username: 'Two', score: 1, updatedAt: 999999 },
      },
    },
    all: {
      cfg_geo_flag_country: {
        // u1 plays more recently in 'all', but has 0 crowns here vs 1 crown in '1min'
        u1: { userId: 'u1', username: 'One', durationMs: 50000, right: 60, wrong: 0, targetCount: 60, updatedAt: 500000 },
        u2: { userId: 'u2', username: 'Two', durationMs: 40000, right: 60, wrong: 0, targetCount: 60, updatedAt: 400000 },
      },
    },
    '1min_type': {
      // u1 has a newer run in 1min_type with 0 crowns; primaryMode should still be '1min'
      cfg_geo_flag_country: {
        u1: { userId: 'u1', username: 'One', score: 5, updatedAt: 999999 },
        u2: { userId: 'u2', username: 'Two', score: 20, updatedAt: 900000 },
      },
    },
    all_type: {},
  };

  const statsCtx = {
    window: {},
    globalThis: {},
    document: {},
    navigator: {},
    localStorage: { getItem: () => null, setItem: () => {} },
    resolveConfigIdAlias: (id) => resolveConfigIdAlias(id),
    isMiniConfig: (c) => Boolean(c && (c.isMini || c.parentId)),
    getConfigCategory: (c) => (c && c.category) || 'math',
    isTypedEligibleConfig: (c) => Boolean(c && c.category !== 'math'),
    formatConfigLabel: (c) => (c && c.label) || (c && c.id) || '',
    getCategoryIcon: () => '🌍',
  };
  statsCtx.window = statsCtx;
  statsCtx.globalThis = statsCtx;
  vm.createContext(statsCtx);
  vm.runInContext(readRoot('js/stats.js'), statsCtx, { filename: 'js/stats.js' });

  const stats = statsCtx.computeGlobalStats({
    mode: 'all_modes',
    scope: 'all',
    maps: boards,
    configList: sampleConfigs,
  });
  const p1 = stats.topPlayers.find((p) => p.userId === 'u1');
  const p2 = stats.topPlayers.find((p) => p.userId === 'u2');
  assert.equal(p1.crowns, 1);
  assert.equal(p1.primaryMode, '1min', 'primaryMode must prefer mode with most crowns over latest timestamp');
  assert.equal(p2.crowns, 3, 'Corrupt cfg_geo_flag_country__type board must not add a phantom crown');

  const ovCtx = {
    VALID_LANG_FILTERS: ['en', 'pt', 'es', 'fr', 'de'],
    activeGameMode: '1min',
    userId: 'u1',
    overviewExcludedTags: new Set(),
    overviewIncludeNonFirst: false,
    configs: sampleConfigs,
    leaderboardsMap: boards['1min'],
    timeLeaderboardsMap: boards.all,
    typedLeaderboardsMap: boards['1min_type'],
    typedTimeLeaderboardsMap: boards.all_type,
    getBestLocalSession: () => null,
    getConfigCategory: (cfg) => (cfg && cfg.category) || 'math',
    isMiniConfig: (cfg) => Boolean(cfg && (cfg.isMini || cfg.parentId)),
    resolveConfigIdAlias: (id) => resolveConfigIdAlias(id),
    saveOverviewIncludeNonFirst: () => {},
    saveOverviewExcludedFilters: () => {},
    window: {},
    globalThis: {},
  };
  ovCtx.window = ovCtx;
  ovCtx.globalThis = ovCtx;
  vm.createContext(ovCtx);
  vm.runInContext(readRoot('js/typed-input.js'), ovCtx, { filename: 'js/typed-input.js' });
  ovCtx.isTypedEligibleConfig = (cfg) => Boolean(cfg && cfg.category !== 'math');
  vm.runInContext(readRoot('js/leaderboard.js'), ovCtx, { filename: 'js/leaderboard.js' });
  vm.runInContext(readRoot('js/overview.js'), ovCtx, { filename: 'js/overview.js' });

  const u2Eligible = ovCtx.getEligibleConfigsForUserMode('u2', '1min');
  assert.ok(!u2Eligible.some((c) => c.id === 'cfg_geo_flag_country__type'));
  assert.equal(ovCtx.countUserFirstPlacesAcrossAllModes('u2', 'all'), 3);
});

await runAsyncCheck('IndexedDB migration, per-bucket dirty flush, pre-hydration merge & user delete', async () => {
  // Build a minimal in-memory mock indexedDB supporting open/createObjectStore/transaction/getAllKeys/getAll/put/delete
  const createMockIndexedDb = (seedStores = {}) => {
    const stores = new Map();
    Object.entries(seedStores).forEach(([name, entries]) => {
      stores.set(name, new Map(Object.entries(entries)));
    });
    const txLog = [];
    const makeReq = (executor) => {
      const req = { result: undefined, error: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        try {
          req.result = executor();
          if (req.onsuccess) req.onsuccess({ target: req });
        } catch (err) {
          req.error = err;
          if (req.onerror) req.onerror({ target: req });
        }
      });
      return req;
    };
    const db = {
      objectStoreNames: {
        contains: (name) => stores.has(name),
      },
      createObjectStore: (name) => {
        if (!stores.has(name)) stores.set(name, new Map());
        return {};
      },
      transaction: (storeNames, mode) => {
        const names = Array.isArray(storeNames) ? storeNames : [storeNames];
        const ops = [];
        const tx = { oncomplete: null, onerror: null, onabort: null };
        let pending = 0;
        let doneScheduled = false;
        const scheduleComplete = () => {
          if (doneScheduled || pending > 0) return;
          doneScheduled = true;
          queueMicrotask(() => {
            txLog.push({ mode, names, ops });
            if (tx.oncomplete) tx.oncomplete({ target: tx });
          });
        };
        tx.objectStore = (name) => {
          const map = stores.get(name);
          return {
            getAllKeys: () => {
              pending++;
              return makeReq(() => {
                pending--;
                scheduleComplete();
                return Array.from(map.keys());
              });
            },
            getAll: () => {
              pending++;
              return makeReq(() => {
                pending--;
                scheduleComplete();
                return Array.from(map.values()).map((v) => structuredClone(v));
              });
            },
            put: (val, key) => {
              ops.push({ op: 'put', store: name, key });
              map.set(key, structuredClone(val));
              scheduleComplete();
              return {};
            },
            delete: (key) => {
              ops.push({ op: 'delete', store: name, key });
              map.delete(key);
              scheduleComplete();
              return {};
            },
          };
        };
        queueMicrotask(scheduleComplete);
        return tx;
      },
      close: () => {},
      onversionchange: null,
      onclose: null,
    };
    return {
      indexedDB: {
        open: () => {
          const req = { result: db, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
          queueMicrotask(() => {
            if (req.onupgradeneeded) req.onupgradeneeded({ target: req });
            if (req.onsuccess) req.onsuccess({ target: req });
          });
          return req;
        },
      },
      stores,
      txLog,
    };
  };

  const makeStorageEnv = (lsInitial, mockIdb) => {
    const lsMap = new Map(Object.entries(lsInitial));
    const lsWrites = [];
    const mockLocalStorage = {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => {
        lsWrites.push(k);
        lsMap.set(k, String(v));
      },
      removeItem: (k) => lsMap.delete(k),
    };
    const ctx = {
      STORAGE_KEYS: {
        gameHistory: 'math_game_history_v1',
        questionStats: 'math_question_stats_v1',
        activeConfigId: 'math_active_config_id',
        landscapeConfigs: 'math_landscape_configs_v1',
      },
      ALL_MODE_MAX_QUESTIONS: 60,
      ALL_MODE_MAX_DURATION_MS: 1800000,
      ALL_MODE_WRONG_PENALTY_MS: 3000,
      gameHistoryCache: null,
      questionStatsCache: null,
      questionStatsDirty: false,
      hasCompactedLegacyHistory: false,
      landscapeConfigsCache: null,
      activeConfigId: 'cfg_a',
      activeGameMode: '1min',
      bestLocalSessionCache: new Map(),
      getConfigById: () => ({ id: 'cfg_a' }),
      normalizeGameMode: (m) => m || '1min',
      isTypedMode: (m) => m === '1min_type' || m === 'all_type',
      isAllMode: (m) => m === 'all' || m === 'all_type',
      normalizeQuestionRecord: (q) => q,
      getQuestionKeyFromRecord: (q) => q.key,
      encodeCompactQuestionsList: (qs) => qs.map((q) => [q.nums[0], q.nums[1], q.nums[2], q.missingIndex, q.durationMs]),
      decodeCompactQuestionsList: (qs) => qs,
      resolveConfigIdAlias: (id) => id,
      localStorage: mockLocalStorage,
      indexedDB: mockIdb.indexedDB,
      console,
      window: {},
      globalThis: {},
    };
    ctx.window = ctx;
    ctx.globalThis = ctx;
    vm.createContext(ctx);
    vm.runInContext(readRoot('js/storage.js'), ctx, { filename: 'js/storage.js' });
    return { ctx, lsMap, lsWrites };
  };

  // Phase 1: Migrate legacy localStorage into IndexedDB and remove legacy keys after commit
  const mock1 = createMockIndexedDb();
  const env1 = makeStorageEnv(
    {
      math_game_history_v1: JSON.stringify({
        'u1__cfg_a': [{ userId: 'u1', configId: 'cfg_a', mode: '1min', score: 10, right: 10, wrong: 0, playedAt: 1000 }],
        'u2__cfg_b': [{ userId: 'u2', configId: 'cfg_b', mode: '1min', score: 20, right: 20, wrong: 0, playedAt: 2000 }],
      }),
      math_question_stats_v1: JSON.stringify({
        'u1__cfg_a': {
          '1+1=2?2': { key: '1+1=2?2', nums: [1, 1, 2], op: '+', missingIndex: 2, expected: 2, answers: ['2'], right: 1, wrong: 0, count: 1, totalDurationMs: 500, durationMs: 500, updatedAt: 1000 },
        },
        'u2__cfg_b': {
          '2+2=4?2': { key: '2+2=4?2', nums: [2, 2, 4], op: '+', missingIndex: 2, expected: 4, answers: ['4'], right: 1, wrong: 0, count: 1, totalDurationMs: 600, durationMs: 600, updatedAt: 2000 },
        },
      }),
    },
    mock1
  );

  let hydratedCalled = false;
  await env1.ctx.initPersistentStorage(() => { hydratedCalled = true; });
  assert.equal(hydratedCalled, true);
  assert.equal(env1.lsMap.has('math_game_history_v1'), false, 'Legacy gameHistory key must be removed after IDB commit');
  assert.equal(env1.lsMap.has('math_question_stats_v1'), false, 'Legacy questionStats key must be removed after IDB commit');
  assert.equal(mock1.stores.get('gameHistory').size, 2);
  assert.equal(mock1.stores.get('questionStats').size, 2);

  // Update ONE question in ONE bucket and verify only that 1 bucket is written to IDB (and 0 localStorage writes)
  const txCountBeforeUpdate = mock1.txLog.length;
  env1.ctx.updateQuestionLastPerformance('u1', 'cfg_a', {
    key: '1+1=2?2',
    nums: [1, 1, 2],
    op: '+',
    missingIndex: 2,
    expected: 2,
    answers: ['2'],
    right: 1,
    wrong: 0,
    durationMs: 300,
  }, '1min');
  env1.ctx.flushQuestionStatsToStorage();
  await new Promise((r) => setTimeout(r, 10));
  const updateTxs = mock1.txLog.slice(txCountBeforeUpdate);
  assert.equal(updateTxs.length, 1);
  assert.deepEqual(updateTxs[0].ops, [{ op: 'put', store: 'questionStats', key: 'u1__cfg_a' }]);
  assert.equal(env1.lsWrites.length, 0, 'Must never write questionStats back to localStorage');

  // Delete u1 and verify only u1 buckets are deleted
  const txCountBeforeDel = mock1.txLog.length;
  env1.ctx.deleteUserReviewFromStorage('u1');
  await new Promise((r) => setTimeout(r, 10));
  const delOps = mock1.txLog.slice(txCountBeforeDel).flatMap((t) => t.ops);
  assert.deepEqual(delOps, [
    { op: 'delete', store: 'gameHistory', key: 'u1__cfg_a' },
    { op: 'delete', store: 'questionStats', key: 'u1__cfg_a' },
  ]);
  assert.equal(mock1.stores.get('gameHistory').has('u2__cfg_b'), true);
  assert.equal(mock1.stores.get('questionStats').has('u2__cfg_b'), true);

  // Phase 2: Reload hydration merges pre-hydration edits on top of existing IDB data
  const mock2 = createMockIndexedDb({
    gameHistory: Object.fromEntries(mock1.stores.get('gameHistory').entries()),
    questionStats: Object.fromEntries(mock1.stores.get('questionStats').entries()),
  });
  const env2 = makeStorageEnv({}, mock2);
  env2.ctx.saveGameReviewToStorage({
    userId: 'u3',
    configId: 'cfg_c',
    mode: '1min',
    score: 5,
    right: 5,
    wrong: 0,
    playedAt: 3000,
  });
  await env2.ctx.initPersistentStorage();
  assert.equal(Object.keys(env2.ctx.getGameHistoryMap()).sort().join(','), 'u2__cfg_b,u3__cfg_c');
  assert.equal(mock2.stores.get('gameHistory').has('u3__cfg_c'), true);
  assert.equal(mock2.stores.get('gameHistory').has('u2__cfg_b'), true);
  assert.equal(env2.lsWrites.length, 0);
});

runCheck('Landscape typed mode CSS contains visual prompt sizing rules', () => {
  const css = readRoot('style.css');
  const mapVisualRule = css.match(
    /body\.game-landscape #game-view\.is-typed-mode \.quiz-prompt-text\.is-map,\s*body\.game-landscape #game-view\.is-typed-mode \.quiz-prompt-text\.is-visual-flag\s*\{([^}]*)\}/
  );
  assert.ok(mapVisualRule, 'Missing flex containment rule for map/visual-flag prompts in landscape typed mode');
  assert.match(mapVisualRule[1], /flex:\s*1\s*;/);
  assert.match(mapVisualRule[1], /min-height:\s*0\s*;/);
  assert.match(
    css,
    /body\.game-landscape #game-view\.is-typed-mode \.quiz-prompt-text\.is-flag\s*\{[^}]*font-size:/
  );
  assert.match(
    css,
    /body\.game-landscape #game-view\.is-typed-mode \.quiz-prompt-header\s*\{[^}]*flex-shrink:\s*0\s*;/
  );
  assert.match(
    css,
    /body\.game-landscape #game-view\.is-typed-mode \.typed-answer-bar\s*\{[^}]*flex-shrink:\s*0\s*;/
  );
});

console.log('');
console.log(`All ${passedCount} runtime smoke checks passed.`);
