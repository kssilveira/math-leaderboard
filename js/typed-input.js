// --- Typed Answer Mode Helpers, Eligibility, Normalization & Prefix-of-Any-Word Trie ---

function normalizeGameMode(mode) {
  if (mode === 'all_type') return 'all_type';
  if (mode === '1min_type' || mode === 'type') return '1min_type';
  if (mode === 'all') return 'all';
  return '1min';
}

function isAllMode(mode = typeof activeGameMode !== 'undefined' ? activeGameMode : '1min') {
  const m = normalizeGameMode(mode);
  return m === 'all' || m === 'all_type';
}

function isTypedMode(mode = typeof activeGameMode !== 'undefined' ? activeGameMode : '1min') {
  const m = normalizeGameMode(mode);
  return m === '1min_type' || m === 'all_type';
}

function getTimingMode(mode = typeof activeGameMode !== 'undefined' ? activeGameMode : '1min') {
  return isAllMode(mode) ? 'all' : '1min';
}

function getInputMode(mode = typeof activeGameMode !== 'undefined' ? activeGameMode : '1min') {
  return isTypedMode(mode) ? 'type' : 'choice';
}

function combineGameMode(timingMode, inputMode) {
  const isAll = timingMode === 'all' || timingMode === 'all_type';
  const isType = inputMode === 'type' || inputMode === '1min_type' || inputMode === 'all_type';
  if (isAll) return isType ? 'all_type' : 'all';
  return isType ? '1min_type' : '1min';
}

function isTypedEligibleConfig(cfg) {
  if (!cfg || !isQuizConfig(cfg)) return false;
  if (cfg.isLazyStudy) return true;
  const base = (typeof getBaseConfig === 'function' ? getBaseConfig(cfg) : cfg) || cfg;
  const items = Array.isArray(base.items) ? base.items : [];
  if (items.length < 2) return false;
  const firstAns = String((items[0] && items[0][1]) ?? '').trim();
  if (!firstAns) return false;
  if (typeof isVisualVal === 'function' && isVisualVal(firstAns)) return false;
  if (!/[a-zA-Z0-9•−.\-—]/.test(firstAns)) return false;
  return true;
}

function getEffectiveGameModeForConfig(
  cfg,
  timingMode = typeof activeTimingMode !== 'undefined' ? activeTimingMode : '1min',
  inputMode = typeof activeInputMode !== 'undefined' ? activeInputMode : 'choice'
) {
  const resolvedInput = isTypedEligibleConfig(cfg) ? inputMode : 'choice';
  return combineGameMode(timingMode, resolvedInput);
}

function isConfigIncompatibleWithInput(
  cfg,
  inputMode = typeof activeInputMode !== 'undefined' ? activeInputMode : 'choice'
) {
  return Boolean(inputMode === 'type' && cfg && !isTypedEligibleConfig(cfg));
}

function getTypedIncompatibleReason(cfg) {
  if (!cfg || (typeof isQuizConfig === 'function' && !isQuizConfig(cfg))) {
    return "Math uses the numeric keypad and isn't available in ⌨️ Type mode. Switch Input to 👆 Standard to play.";
  }
  const base = (typeof getBaseConfig === 'function' ? getBaseConfig(cfg) : cfg) || cfg;
  const firstAns = String((base.items && base.items[0] && base.items[0][1]) ?? '').trim();
  if (typeof isAudioVal === 'function' && isAudioVal(firstAns)) {
    return "This game uses audio answers and isn't available in ⌨️ Type mode. Switch Input to 👆 Standard to play.";
  }
  if (typeof isMapVal === 'function' && isMapVal(firstAns)) {
    return "This game uses map answers and isn't available in ⌨️ Type mode. Switch Input to 👆 Standard to play.";
  }
  if (
    (typeof isFlagTokenVal === 'function' && isFlagTokenVal(firstAns)) ||
    /(?:^|_)flag(?:_p\d+)?$/.test(String(base.id || ''))
  ) {
    return "This game uses flag answers and isn't available in ⌨️ Type mode. Switch Input to 👆 Standard to play.";
  }
  return "This game uses visual answers and isn't available in ⌨️ Type mode. Switch Input to 👆 Standard to play.";
}

function foldTypedChars(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .replace(/ð/g, 'd')
    .replace(/þ/g, 'th');
}

function isMorseAnswerConfig(cfg) {
  const base = (typeof getBaseConfig === 'function' ? getBaseConfig(cfg) : cfg) || cfg;
  if (!base) return false;
  if (base.id === 'cfg_other_char_morse') return true;
  const items = Array.isArray(base.items) ? base.items : [];
  if (items.length === 0) return false;
  const sampleCount = Math.min(items.length, 10);
  for (let i = 0; i < sampleCount; i++) {
    const ans = String((items[i] && items[i][1]) ?? '').trim();
    if (!ans || !/^[•−.\-\s]+$/.test(ans)) return false;
  }
  return true;
}

function extractTypedTokens(rawAnswer, isMorse = false) {
  const trimmed = String(rawAnswer ?? '').trim();
  if (!trimmed) return { canonical: '', tokens: [] };
  if (isMorse) {
    const m = trimmed.replace(/\s+/g, '').replace(/•/g, '.').replace(/−/g, '-');
    return { canonical: m, tokens: m ? [m] : [] };
  }
  if (trimmed === '—' || trimmed === '–') {
    return { canonical: '—', tokens: ['—'] };
  }

  const folded = foldTypedChars(trimmed);
  const rawWords = folded
    .replace(/([a-z0-9])[’']([a-z0-9])/g, '$1\u0001$2')
    .split(/[^a-z0-9\u0001]+/)
    .filter(Boolean);

  const cleanWords = [];
  const elisionStems = new Map();
  rawWords.forEach((w, idx) => {
    if (w.includes('\u0001')) {
      const parts = w.split('\u0001').filter(Boolean);
      cleanWords.push(parts.join(''));
      if (parts.length >= 2 && parts[0].length <= 2 && parts[1].length >= 2) {
        elisionStems.set(idx, parts.slice(1).join(''));
      }
    } else {
      cleanWords.push(w);
    }
  });

  const tokenSet = new Set();
  for (let i = 0; i < cleanWords.length; i++) {
    const tail = cleanWords.slice(i).join('');
    if (tail) tokenSet.add(tail);
    if (elisionStems.has(i)) {
      const stemTail = elisionStems.get(i) + cleanWords.slice(i + 1).join('');
      if (stemTail) tokenSet.add(stemTail);
    }
  }

  const canonical = cleanWords.join('') || folded.replace(/[^a-z0-9]+/g, '');
  if (canonical) tokenSet.add(canonical);
  return { canonical, tokens: Array.from(tokenSet) };
}

const typedPrefixIndexCache = new Map();

function createTypedTrieNode() {
  return { c: Object.create(null), ids: new Set(), exactIds: new Set() };
}

function insertTypedToken(root, token, canonical) {
  if (!token || !canonical) return;
  let node = root;
  node.ids.add(canonical);
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (!node.c[ch]) {
      node.c[ch] = createTypedTrieNode();
    }
    node = node.c[ch];
    node.ids.add(canonical);
  }
  node.exactIds.add(canonical);
}

function getTypedPrefixIndex(cfg) {
  if (!cfg || !isQuizConfig(cfg)) return null;
  const baseCfg = (typeof getBaseConfig === 'function' ? getBaseConfig(cfg) : cfg) || cfg;
  const items = Array.isArray(baseCfg.items) ? baseCfg.items : [];
  if (items.length === 0) return null;

  const cacheKey = `${baseCfg.id}:${items.length}`;
  if (typedPrefixIndexCache.has(cacheKey)) {
    return typedPrefixIndexCache.get(cacheKey);
  }

  const isMorse = isMorseAnswerConfig(baseCfg);
  const root = createTypedTrieNode();
  const acceptedByPrompt = new Map();
  let hasAlpha = false;
  let hasDigits = false;
  let hasEmDash = false;

  for (let i = 0; i < items.length; i++) {
    const row = items[i];
    if (!row) continue;
    const promptKey = String(row[0] ?? '');
    const rawAns = String(row[1] ?? '');
    const { canonical, tokens } = extractTypedTokens(rawAns, isMorse);
    if (!canonical || tokens.length === 0) continue;

    let accSet = acceptedByPrompt.get(promptKey);
    if (!accSet) {
      accSet = new Set();
      acceptedByPrompt.set(promptKey, accSet);
    }
    accSet.add(canonical);

    for (let t = 0; t < tokens.length; t++) {
      const tok = tokens[t];
      if (!isMorse) {
        if (/[a-z]/.test(tok)) hasAlpha = true;
        if (/[0-9]/.test(tok)) hasDigits = true;
        if (tok.includes('—')) hasEmDash = true;
      }
      insertTypedToken(root, tok, canonical);
    }
  }

  let keyboardType = 'qwerty';
  if (isMorse) keyboardType = 'morse';
  else if (!hasAlpha && hasDigits) keyboardType = 'digits';

  const index = {
    configId: baseCfg.id,
    isMorse,
    keyboardType,
    hasAlpha,
    hasDigits,
    hasEmDash,
    root,
    acceptedByPrompt
  };
  typedPrefixIndexCache.set(cacheKey, index);
  return index;
}

function getTypedTrieNode(index, prefix) {
  if (!index || !index.root) return null;
  let node = index.root;
  const str = String(prefix || '');
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (!node.c[ch]) return null;
    node = node.c[ch];
  }
  return node;
}

function getTypedValidNextChars(index, prefix) {
  const node = getTypedTrieNode(index, prefix);
  if (!node) return new Set();
  return new Set(Object.keys(node.c));
}

function evaluateTypedPrefix(index, prompt, expectedAnswer, prefix) {
  if (!index) return { status: 'wrong' };
  const p = String(prefix || '');
  const promptKey = String(prompt ?? '');
  const baseAccepted = index.acceptedByPrompt.get(promptKey);
  const expectedCanonical = extractTypedTokens(expectedAnswer, index.isMorse).canonical;

  const isAccepted = (cand) =>
    cand === expectedCanonical || Boolean(baseAccepted && baseAccepted.has(cand));

  const node = getTypedTrieNode(index, p);
  if (!node) return { status: 'wrong' };

  let hasMatch = false;
  let allMatch = node.ids.size > 0;
  for (const cand of node.ids) {
    if (isAccepted(cand)) {
      hasMatch = true;
    } else {
      allMatch = false;
    }
  }

  if (!hasMatch) {
    return { status: 'wrong' };
  }
  let allExactMatch = node.exactIds && node.exactIds.size > 0;
  if (allExactMatch) {
    for (const cand of node.exactIds) {
      if (!isAccepted(cand)) {
        allExactMatch = false;
        break;
      }
    }
  }
  if (allMatch || isAccepted(p) || allExactMatch) {
    return { status: 'right' };
  }

  const nextKeys = Object.keys(node.c);
  if (nextKeys.length === 0) {
    return { status: 'ambiguous' };
  }
  return { status: 'continue', validNextChars: new Set(nextKeys) };
}

function normalizeTypedKeyInput(rawKey, index) {
  if (rawKey === 'Backspace') return 'Backspace';
  const key = String(rawKey ?? '');
  if (!key) return null;

  if (index && index.isMorse) {
    if (key === '.' || key === '•') return '.';
    if (key === '-' || key === '−' || key === '—') return '-';
    return null;
  }

  if (key === '—' || key === '–' || (key === '-' && index && index.hasEmDash)) {
    return '—';
  }

  const folded = foldTypedChars(key);
  if (folded.length === 1 && /^[a-z0-9]$/.test(folded)) {
    return folded;
  }
  return null;
}
