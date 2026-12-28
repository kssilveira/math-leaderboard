// Overview ("My Ranks & Scores") and Player Profile Page filters & rendering.

const OVERVIEW_PAGE_SIZE = 7;
const USER_PAGE_SIZE = 30;
let overviewPage = 1;
let overviewLastContextKey = '';
let userPage = 1;
let userPageLastContextKey = '';

function scrollCardTopIfAboveViewport(el) {
  if (!el) return;
  const card = el.closest('.leaderboard-card');
  if (!card || typeof card.getBoundingClientRect !== 'function') return;
  if (card.getBoundingClientRect().top < 0) {
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function getOverviewFilterSignature() {
  const excludedSig = Array.from(overviewExcludedTags).sort().join(',');
  return overviewIncludeNonFirst ? `${excludedSig}|inc_non_first` : excludedSig;
}

function getOverviewFilterGroups() {
  const cefrOrder =
    typeof window !== 'undefined' && Array.isArray(window.STUDY_CEFR_ORDER)
      ? window.STUDY_CEFR_ORDER
      : ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'];
  const langOrder = VALID_LANG_FILTERS;
  const sortLangCodes = (codes) =>
    Array.from(codes).sort((a, b) => {
      const ia = langOrder.indexOf(a);
      const ib = langOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

  const learnLangSet = new Set(VALID_LANG_FILTERS);
  const withLangSet = new Set();
  const cefrSet = new Set();
  configs.forEach((cfg) => {
    if (!cfg) return;
    if (cfg.studyLearn) learnLangSet.add(cfg.studyLearn);
    if (cfg.studyWith && cfg.studyWith !== cfg.studyLearn) withLangSet.add(cfg.studyWith);
    if (Array.isArray(cfg.langs)) {
      cfg.langs.forEach((code) => {
        if (code) learnLangSet.add(code);
      });
      if (cfg.langs.length === 2) {
        cfg.langs.forEach((code) => {
          if (code) withLangSet.add(code);
        });
      }
    }
    if (cfg.studyCefr) cefrSet.add(String(cfg.studyCefr).toLowerCase());
  });
  if (withLangSet.size === 0) {
    VALID_LANG_FILTERS.forEach((code) => withLangSet.add(code));
  }
  if (cefrSet.size === 0) {
    cefrSet.add('a1');
    cefrSet.add('a2');
  }
  const cefrOptions = Array.from(cefrSet)
    .sort((a, b) => {
      const ia = cefrOrder.indexOf(a);
      const ib = cefrOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    })
    .map((level) => ({ tag: `cefr:${level}`, label: level.toUpperCase() }));

  const langGroupDimmed = overviewExcludedTags.has('topic:lang') && overviewExcludedTags.has('topic:study');

  return [
    {
      label: 'Topic',
      dimmed: false,
      options: [
        { tag: 'topic:math', label: '🔢 Math' },
        { tag: 'topic:geo', label: '🌍 Geo' },
        { tag: 'topic:lang', label: '💬 Lang' },
        { tag: 'topic:study', label: '🎓 Study' },
        { tag: 'topic:other', label: '🧩 Other' }
      ]
    },
    {
      label: 'Learn',
      dimmed: langGroupDimmed,
      options: sortLangCodes(learnLangSet).map((code) => ({
        tag: `learn:${code}`,
        label: getStudyLangDisplay(code)
      }))
    },
    {
      label: 'With',
      dimmed: langGroupDimmed,
      options: sortLangCodes(withLangSet).map((code) => ({
        tag: `with:${code}`,
        label: getStudyLangDisplay(code)
      }))
    },
    {
      label: 'Lang',
      dimmed: overviewExcludedTags.has('topic:lang'),
      options: [
        { tag: 'lang_type:translate', label: '🔄 Translate' },
        { tag: 'lang_type:synonym', label: '🔗 Synonym' },
        { tag: 'lang_type:antonym', label: '↔️ Antonym' },
        { tag: 'lang_type:idiom', label: '💭 Idiom' },
        { tag: 'lang_type:emoji', label: '😀 Emoji' },
        { tag: 'lang_type:alphabet', label: '🔤 Alphabet' },
        { tag: 'lang_type:numbers', label: '🔢 Numbers' }
      ]
    },
    {
      label: 'CEFR',
      dimmed: overviewExcludedTags.has('topic:study'),
      options: cefrOptions
    },
    {
      label: 'Track',
      dimmed: overviewExcludedTags.has('topic:study'),
      options: [
        { tag: 'study_track:vocab', label: '🔤 Words' },
        { tag: 'study_track:phrases', label: '🗣️ Phrases' },
        { tag: 'study_track:grammar', label: '📐 Grammar' },
        { tag: 'study_track:verbs', label: '⚡ Verbs' },
        { tag: 'study_track:articles', label: '🏷️ Articles' }
      ]
    },
    {
      label: 'Region',
      dimmed: overviewExcludedTags.has('topic:geo'),
      options: [
        { tag: 'geo_region:world', label: '🌐 World' },
        { tag: 'geo_region:ch', label: '🇨🇭 Switzerland' }
      ]
    },
    {
      label: 'Geo',
      dimmed: overviewExcludedTags.has('topic:geo'),
      options: [
        { tag: 'geo:flag', label: '🚩 Flag' },
        { tag: 'geo:country', label: '🌐 Country' },
        { tag: 'geo:canton', label: '🏔️ Canton' },
        { tag: 'geo:code', label: '🏷️ Code' },
        { tag: 'geo:capital', label: '🏛️ Capital' },
        { tag: 'geo:map', label: '🗺️ Map' }
      ]
    },
    {
      label: 'Other',
      dimmed: overviewExcludedTags.has('topic:other'),
      options: [
        { tag: 'other:element', label: '⚛️ Element' },
        { tag: 'other:morse', label: '📡 Morse' }
      ]
    }
  ];
}

function sanitizeOverviewExcludedTags(groups) {
  if (overviewExcludedTags.size === 0) return;
  const validTags = new Set();
  groups.forEach((group) => {
    group.options.forEach((opt) => validTags.add(opt.tag));
  });
  let changed = false;
  overviewExcludedTags.forEach((tag) => {
    if (!validTags.has(tag)) {
      overviewExcludedTags.delete(tag);
      changed = true;
    }
  });
  if (changed) saveOverviewExcludedFilters();
}

function getOverviewConfigTags(cfg) {
  const cat = getConfigCategory(cfg);
  const tags = [`topic:${cat}`];
  const baseId = String((cfg && (cfg.parentId || cfg.id)) || '').replace(/__p\d+$/, '');

  if (cat === 'geo') {
    const isCh = (cfg && cfg.geoRegion === 'ch') || baseId.startsWith('cfg_geo_ch_');
    tags.push(isCh ? 'geo_region:ch' : 'geo_region:world');
    const geoTokens = baseId.replace(/^cfg_geo_(?:ch_)?/, '').split('_');
    geoTokens.forEach((tok) => {
      if (tok === 'flag' || tok === 'country' || tok === 'canton' || tok === 'code' || tok === 'capital' || tok === 'map') {
        tags.push(`geo:${tok}`);
      }
    });
  } else if (cat === 'lang') {
    if (Array.isArray(cfg && cfg.langs) && cfg.langs.length === 1 && cfg.langs[0]) {
      tags.push(`learn:${cfg.langs[0]}`);
    }
    if (baseId.startsWith('cfg_lang_synonym')) {
      tags.push('lang_type:synonym');
    } else if (baseId.startsWith('cfg_lang_antonym')) {
      tags.push('lang_type:antonym');
    } else if (baseId.startsWith('cfg_lang_idiom_meaning') || baseId.startsWith('cfg_lang_meaning_idiom')) {
      tags.push('lang_type:idiom');
    } else if (baseId.startsWith('cfg_lang_emoji_') || baseId.endsWith('_emoji')) {
      tags.push('lang_type:emoji');
    } else if (baseId.startsWith('cfg_lang_audio_alpha_') || baseId.startsWith('cfg_lang_alpha_audio_')) {
      tags.push('lang_type:alphabet');
    } else if (baseId.startsWith('cfg_lang_audio_num_') || baseId.startsWith('cfg_lang_num_audio_')) {
      tags.push('lang_type:numbers');
    } else if (baseId.startsWith('cfg_lang_')) {
      tags.push('lang_type:translate');
    }
  } else if (cat === 'study') {
    if (cfg && cfg.studyLearn) {
      tags.push(`learn:${cfg.studyLearn}`);
    }
    if (cfg && cfg.studyWith && cfg.studyWith !== cfg.studyLearn) {
      tags.push(`with:${cfg.studyWith}`);
    }
    if (cfg && cfg.studyCefr) {
      tags.push(`cefr:${String(cfg.studyCefr).toLowerCase()}`);
    }
    let trackTag = '';
    const trackKey = cfg && cfg.studyTrackKey ? cfg.studyTrackKey : '';
    if (trackKey === 'vocab_fwd' || trackKey === 'vocab_rev') trackTag = 'vocab';
    else if (trackKey === 'phrases_fwd' || trackKey === 'phrases_rev') trackTag = 'phrases';
    else if (trackKey) trackTag = trackKey;
    else {
      const m = baseId.match(/^cfg_study_[a-z]+_[a-z]+_[a-z0-9]+_(.+)$/);
      if (m) {
        if (m[1].startsWith('vocab_')) trackTag = 'vocab';
        else if (m[1].startsWith('phrases')) trackTag = 'phrases';
        else trackTag = m[1];
      }
    }
    if (trackTag) {
      tags.push(`study_track:${trackTag}`);
    }
  } else if (cat === 'other') {
    if (baseId.startsWith('cfg_chem_')) {
      tags.push('other:element');
    } else if (baseId.includes('morse')) {
      tags.push('other:morse');
    }
  }

  return tags;
}

function isOverviewConfigVisible(cfg) {
  if (overviewExcludedTags.size === 0) return true;
  if (getOverviewConfigTags(cfg).some((tag) => overviewExcludedTags.has(tag))) {
    return false;
  }
  if (getConfigCategory(cfg) === 'lang' && Array.isArray(cfg && cfg.langs) && cfg.langs.length === 2) {
    const [a, b] = cfg.langs;
    const fwdOk = !overviewExcludedTags.has(`learn:${a}`) && !overviewExcludedTags.has(`with:${b}`);
    const revOk = !overviewExcludedTags.has(`learn:${b}`) && !overviewExcludedTags.has(`with:${a}`);
    if (!fwdOk && !revOk) return false;
  }
  return true;
}

function createFallbackConfigForId(cfgId) {
  const id = String(cfgId || '');
  const opMap = { add: '+', sub: '-', mul: '×', div: '÷' };
  const mathMatch = id.match(/^cfg_([a-z-]+)_(-?\d+)_(-?\d+)_(-?\d+)_(-?\d+)_(-?\d+)_(-?\d+)$/);
  if (mathMatch) {
    const opTokens = mathMatch[1].split('-');
    if (opTokens.length > 0 && opTokens.every((tok) => Boolean(opMap[tok]))) {
      return {
        id,
        category: 'math',
        type: 'math',
        ops: opTokens.map((tok) => opMap[tok]),
        min1: Number(mathMatch[2]),
        max1: Number(mathMatch[3]),
        min2: Number(mathMatch[4]),
        max2: Number(mathMatch[5]),
        min3: Number(mathMatch[6]),
        max3: Number(mathMatch[7])
      };
    }
  }
  let category = 'math';
  if (id.startsWith('cfg_geo_')) category = 'geo';
  else if (id.startsWith('cfg_lang_')) category = 'lang';
  else if (id.startsWith('cfg_study_')) category = 'study';
  else if (id.startsWith('cfg_chem_') || id.startsWith('cfg_other_')) category = 'other';
  const label = typeof getStatsConfigDisplayLabel === 'function' ? getStatsConfigDisplayLabel(id) : id;
  return {
    id,
    category,
    type: category === 'math' ? 'math' : 'quiz',
    isMini: /_p\d+$/.test(id),
    label
  };
}

function isOverviewBoardTypedEligible(cfgId, cfgObj) {
  if (cfgObj) {
    return typeof isTypedEligibleConfig === 'function' ? isTypedEligibleConfig(cfgObj) : true;
  }
  if (typeof inferStatsCategoryFromId === 'function') {
    return inferStatsCategoryFromId(cfgId, null) !== 'math';
  }
  const id = String(cfgId || '');
  return (
    id.startsWith('cfg_geo_') ||
    id.startsWith('cfg_lang_') ||
    id.startsWith('cfg_study_') ||
    id.startsWith('cfg_chem_') ||
    id.startsWith('cfg_other_')
  );
}

function getEligibleConfigsForUserMode(targetUserId, mode) {
  const modeIsTyped = isTypedMode(mode);
  const configList = typeof configs !== 'undefined' && Array.isArray(configs) ? configs : [];
  const base = modeIsTyped && typeof isTypedEligibleConfig === 'function'
    ? configList.filter((cfg) => isTypedEligibleConfig(cfg))
    : [...configList];
  const seen = new Set(base.map((cfg) => cfg && cfg.id).filter(Boolean));
  if (!targetUserId || typeof getLeaderboardsMapForMode !== 'function') {
    return base;
  }
  const boardsMap = getLeaderboardsMapForMode(mode);
  if (!boardsMap || typeof boardsMap !== 'object') {
    return base;
  }
  Object.entries(boardsMap).forEach(([rawCfgId, boardObj]) => {
    if (!boardObj || !boardObj[targetUserId]) return;
    const cfgId = typeof resolveConfigIdAlias === 'function' ? resolveConfigIdAlias(rawCfgId) : rawCfgId;
    if (!cfgId || /(?:__type|__all|__all_type)$/.test(cfgId) || seen.has(cfgId)) return;
    const knownCfg = typeof getConfigById === 'function'
      ? getConfigById(cfgId)
      : (configList.find((c) => c && c.id === cfgId) || null);
    if (modeIsTyped && !isOverviewBoardTypedEligible(cfgId, knownCfg)) {
      return;
    }
    seen.add(cfgId);
    base.push(knownCfg || createFallbackConfigForId(cfgId));
  });
  return base;
}

function countUserFirstPlacesAcrossAllModes(targetUserId, scope = 'all') {
  if (!targetUserId || typeof getLeaderboardsMapForMode !== 'function' || typeof getRankedLeaderboard !== 'function') {
    return 0;
  }
  const configList = typeof configs !== 'undefined' && Array.isArray(configs) ? configs : [];
  let count = 0;
  const allModes = ['1min', 'all', '1min_type', 'all_type'];
  allModes.forEach((m) => {
    const boardsMap = getLeaderboardsMapForMode(m);
    if (!boardsMap || typeof boardsMap !== 'object') return;
    const modeIsTyped = isTypedMode(m);
    const seen = new Set();
    Object.entries(boardsMap).forEach(([rawCfgId, boardObj]) => {
      if (!boardObj || !boardObj[targetUserId]) return;
      const cfgId = typeof resolveConfigIdAlias === 'function' ? resolveConfigIdAlias(rawCfgId) : rawCfgId;
      if (!cfgId || /(?:__type|__all|__all_type)$/.test(cfgId) || seen.has(cfgId)) return;
      seen.add(cfgId);
      const knownCfg = typeof getConfigById === 'function'
        ? getConfigById(cfgId)
        : (configList.find((c) => c && c.id === cfgId) || null);
      if (modeIsTyped && !isOverviewBoardTypedEligible(cfgId, knownCfg)) return;
      const isMini = knownCfg && typeof isMiniConfig === 'function'
        ? isMiniConfig(knownCfg)
        : /_p\d+$/.test(cfgId);
      if (scope === 'full' && isMini) return;
      if (scope === 'mini' && !isMini) return;
      const ranked = getRankedLeaderboard(rawCfgId, m);
      const hit = ranked && ranked.byUserId ? ranked.byUserId.get(targetUserId) : null;
      if (hit && hit.entry && hit.entry.rank === 1) {
        count += 1;
      }
    });
  });
  return count;
}

function formatOverviewModeShortLabel(mode) {
  const m = normalizeGameMode(mode);
  if (m === 'all_type') return '60 Qs Typed';
  if (m === '1min_type') return '1-Min Typed';
  if (m === 'all') return '60 Qs';
  return '1-Min';
}

function splitOverviewItemsByScope(items) {
  const allItems = [];
  const fullItems = [];
  const miniItems = [];
  items.forEach((it) => {
    allItems.push(it);
    if (isMiniConfig(it.cfg)) {
      miniItems.push(it);
    } else {
      fullItems.push(it);
    }
  });
  return { allItems, fullItems, miniItems };
}

function isNonEmptyAndNotSoleFirst(perf) {
  return Boolean(perf && perf.totalPlayers > 0 && !perf.isSoleLeader);
}

function filterOverviewScopedItems(items, options = {}) {
  const getFilterPerf =
    typeof options.getFilterPerf === 'function'
      ? options.getFilterPerf
      : (it) => it.filterPerf || it.perf;
  const allItems = [];
  const fullItems = [];
  const miniItems = [];
  items.forEach((it) => {
    const visible =
      isOverviewConfigVisible(it.cfg) ||
      (overviewIncludeNonFirst && isNonEmptyAndNotSoleFirst(getFilterPerf(it)));
    if (!visible) return;
    allItems.push(it);
    if (isMiniConfig(it.cfg)) {
      miniItems.push(it);
    } else {
      fullItems.push(it);
    }
  });
  return { allItems, fullItems, miniItems };
}

function countNonEmptyNotSoleFirst(targetUserId, mode) {
  if (!targetUserId || typeof getLeaderboardsMapForMode !== 'function' || typeof configs === 'undefined') {
    return { total: 0, full: 0, mini: 0 };
  }
  const resolvedMode = normalizeGameMode(mode);
  const modeIsTyped = isTypedMode(resolvedMode);
  const boardsMap = getLeaderboardsMapForMode(resolvedMode);
  if (!boardsMap) return { total: 0, full: 0, mini: 0 };
  let full = 0;
  let mini = 0;
  configs.forEach((cfg) => {
    if (!cfg || !boardsMap[cfg.id]) return;
    if (modeIsTyped && !isTypedEligibleConfig(cfg)) return;
    const perf = getUserConfigPerformance(targetUserId, cfg.id, resolvedMode);
    if (!isNonEmptyAndNotSoleFirst(perf)) return;
    if (isMiniConfig(cfg)) mini += 1;
    else full += 1;
  });
  return { total: full + mini, full, mini };
}

function renderOverviewFilterControls(panelEl, toggleBtnEl, isOpen, onChanged, options = {}) {
  const groups = getOverviewFilterGroups();
  sanitizeOverviewExcludedTags(groups);
  const offCount = overviewExcludedTags.size;
  const hasActiveFilters = offCount > 0 || overviewIncludeNonFirst;
  const targetUserId = typeof userId !== 'undefined' && userId
    ? userId
    : ((options && options.targetUserId) || '');
  const mode = options && options.mode ? normalizeGameMode(options.mode) : '1min';
  const modeInput = getInputMode(mode);
  const mode1Min = combineGameMode('1min', modeInput);
  const modeAll = combineGameMode('all', modeInput);
  const counts1Min = (overviewIncludeNonFirst || isOpen) ? countNonEmptyNotSoleFirst(targetUserId, mode1Min) : null;
  const countsAll = (overviewIncludeNonFirst || isOpen) ? countNonEmptyNotSoleFirst(targetUserId, modeAll) : null;
  const curCounts = isAllMode(mode) ? countsAll : counts1Min;
  const otherCounts = isAllMode(mode) ? counts1Min : countsAll;
  const otherModeIcon = isAllMode(mode) ? '⏱️' : '🏁';

  if (toggleBtnEl) {
    const otherSuffix = otherCounts && otherCounts.total > 0 ? ` · ${otherModeIcon}${otherCounts.total}` : '';
    if (offCount > 0 && overviewIncludeNonFirst) {
      toggleBtnEl.textContent = `🎛️ Filters (${offCount} off · +not #1${otherSuffix})`;
    } else if (offCount > 0) {
      toggleBtnEl.textContent = `🎛️ Filters (${offCount} off)`;
    } else if (overviewIncludeNonFirst) {
      toggleBtnEl.textContent = `🎛️ Filters (+not #1${otherSuffix})`;
    } else {
      toggleBtnEl.textContent = '🎛️ Filters';
    }
    if (overviewIncludeNonFirst && counts1Min && countsAll) {
      toggleBtnEl.title = `Non-empty & not sole #1 — 1-Min: ${counts1Min.total} (${counts1Min.full} full, ${counts1Min.mini} mini) · 60 Qs: ${countsAll.total} (${countsAll.full} full, ${countsAll.mini} mini)`;
    } else {
      toggleBtnEl.title = '';
    }
    toggleBtnEl.classList.toggle('active', isOpen);
    toggleBtnEl.classList.toggle('has-filters', hasActiveFilters);
    toggleBtnEl.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  if (!panelEl) return;
  panelEl.classList.toggle('hidden', !isOpen);
  if (!isOpen) return;

  panelEl.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'overview-filters-header';

  const hint = document.createElement('span');
  hint.className = 'overview-filters-hint';
  if (offCount > 0 && overviewIncludeNonFirst) {
    hint.textContent = `${offCount} unselected · + non-empty not #1`;
  } else if (offCount > 0) {
    hint.textContent = `${offCount} unselected`;
  } else if (overviewIncludeNonFirst) {
    hint.textContent = 'Showing all games · + non-empty not #1';
  } else {
    hint.textContent = 'Showing all games';
  }
  header.appendChild(hint);

  const headerActions = document.createElement('div');
  headerActions.className = 'overview-filters-actions';

  const learnGroup = groups.find((g) => g.label === 'Learn');
  const withGroup = groups.find((g) => g.label === 'With');
  const activeLearnTag = activeLearnLang ? `learn:${activeLearnLang}` : '';
  const activeWithTag = activeWithLang ? `with:${activeWithLang}` : '';
  if (
    learnGroup &&
    withGroup &&
    learnGroup.options.length >= 2 &&
    withGroup.options.length >= 2 &&
    activeLearnTag &&
    activeWithTag &&
    learnGroup.options.some((opt) => opt.tag === activeLearnTag) &&
    withGroup.options.some((opt) => opt.tag === activeWithTag)
  ) {
    const isOnlyActivePair =
      !overviewExcludedTags.has(activeLearnTag) &&
      learnGroup.options.every((opt) => opt.tag === activeLearnTag || overviewExcludedTags.has(opt.tag)) &&
      !overviewExcludedTags.has(activeWithTag) &&
      withGroup.options.every((opt) => opt.tag === activeWithTag || overviewExcludedTags.has(opt.tag));
    const onlyPairBtn = document.createElement('button');
    onlyPairBtn.type = 'button';
    onlyPairBtn.className = 'inline-btn' + (isOnlyActivePair ? ' active' : '');
    const learnDisp = getStudyLangDisplay(activeLearnLang);
    const withDisp = getStudyLangDisplay(activeWithLang);
    onlyPairBtn.textContent = `${learnDisp} + ${withDisp}`;
    onlyPairBtn.title = `Show only Learn ${learnDisp} with ${withDisp} games`;
    onlyPairBtn.setAttribute('aria-pressed', isOnlyActivePair ? 'true' : 'false');
    onlyPairBtn.addEventListener('click', () => {
      if (isOnlyActivePair) {
        learnGroup.options.forEach((opt) => overviewExcludedTags.delete(opt.tag));
        withGroup.options.forEach((opt) => overviewExcludedTags.delete(opt.tag));
      } else {
        learnGroup.options.forEach((opt) => {
          if (opt.tag === activeLearnTag) {
            overviewExcludedTags.delete(opt.tag);
          } else {
            overviewExcludedTags.add(opt.tag);
          }
        });
        withGroup.options.forEach((opt) => {
          if (opt.tag === activeWithTag) {
            overviewExcludedTags.delete(opt.tag);
          } else {
            overviewExcludedTags.add(opt.tag);
          }
        });
      }
      saveOverviewExcludedFilters();
      onChanged();
    });
    headerActions.appendChild(onlyPairBtn);
  }

  if (offCount > 0 || overviewIncludeNonFirst) {
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'inline-btn';
    resetBtn.textContent = offCount > 0 ? 'Show all' : 'Reset';
    resetBtn.addEventListener('click', () => {
      overviewExcludedTags.clear();
      saveOverviewExcludedFilters();
      overviewIncludeNonFirst = false;
      saveOverviewIncludeNonFirst();
      onChanged();
    });
    headerActions.appendChild(resetBtn);
  }

  if (headerActions.children.length > 0) {
    header.appendChild(headerActions);
  }

  panelEl.appendChild(header);

  const includeRow = document.createElement('div');
  includeRow.className = 'overview-filter-row overview-filter-row-include';

  const includeLabelEl = document.createElement('span');
  includeLabelEl.className = 'overview-filter-label';
  includeLabelEl.textContent = 'Also';

  const includeChipsWrap = document.createElement('div');
  includeChipsWrap.className = 'overview-filter-chips';

  const includeBtn = document.createElement('button');
  includeBtn.type = 'button';
  includeBtn.className = 'pill-btn filter-chip' + (overviewIncludeNonFirst ? ' active' : '');
  includeBtn.textContent =
    curCounts && curCounts.total > 0
      ? `⚔️ Non-empty & not #1 (${curCounts.total})`
      : '⚔️ Non-empty & not #1';
  includeBtn.setAttribute('aria-pressed', overviewIncludeNonFirst ? 'true' : 'false');
  includeBtn.title =
    'Always include non-empty leaderboards where you are not sole #1 in the current mode & scope (ignoring tag filters)';
  includeBtn.addEventListener('click', () => {
    overviewIncludeNonFirst = !overviewIncludeNonFirst;
    saveOverviewIncludeNonFirst();
    onChanged();
  });

  includeChipsWrap.appendChild(includeBtn);
  if (counts1Min && countsAll && (counts1Min.total > 0 || countsAll.total > 0)) {
    const countsSpan = document.createElement('span');
    countsSpan.className = 'overview-include-counts';
    countsSpan.textContent = `⏱️ ${counts1Min.total} (${counts1Min.full}F·${counts1Min.mini}M) · 🏁 ${countsAll.total} (${countsAll.full}F·${countsAll.mini}M)`;
    countsSpan.title = `Non-empty & not sole #1 across modes — 1-Min: ${counts1Min.full} full, ${counts1Min.mini} mini · 60 Qs: ${countsAll.full} full, ${countsAll.mini} mini`;
    includeChipsWrap.appendChild(countsSpan);
  }
  includeRow.append(includeLabelEl, includeChipsWrap);
  panelEl.appendChild(includeRow);

  groups.forEach((group) => {
    const row = document.createElement('div');
    row.className = 'overview-filter-row' + (group.dimmed ? ' is-dimmed' : '');

    const labelEl = document.createElement('span');
    labelEl.className = 'overview-filter-label';
    labelEl.textContent = group.label;

    const chipsWrap = document.createElement('div');
    chipsWrap.className = 'overview-filter-chips';

    group.options.forEach((opt) => {
      const isSelected = !overviewExcludedTags.has(opt.tag);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn filter-chip' + (isSelected ? ' active' : '');
      btn.textContent = opt.label;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      btn.addEventListener('click', () => {
        if (overviewExcludedTags.has(opt.tag)) {
          overviewExcludedTags.delete(opt.tag);
        } else {
          overviewExcludedTags.add(opt.tag);
        }
        saveOverviewExcludedFilters();
        onChanged();
      });
      chipsWrap.appendChild(btn);
    });

    row.append(labelEl, chipsWrap);
    panelEl.appendChild(row);
  });
}

function createOverviewEmptyRow(onReset) {
  const li = document.createElement('li');
  li.className = 'empty-row overview-empty-row';

  const msg = document.createElement('span');
  msg.textContent = 'No games match your filters.';

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'inline-btn';
  resetBtn.textContent = 'Show all';
  resetBtn.addEventListener('click', () => {
    overviewExcludedTags.clear();
    saveOverviewExcludedFilters();
    onReset();
  });

  li.append(msg, resetBtn);
  return li;
}

function closeUserPage(selectConfigId = null) {
  viewedUserId = null;
  if (userView) userView.classList.remove('active');
  homeView.classList.add('active');
  if (selectConfigId) {
    const targetCfg = getConfigById(selectConfigId);
    if (targetCfg) {
      activeCategory = getConfigCategory(targetCfg);
      activeConfigId = targetCfg.id;
      leaderboardPage = 1;
      localStorage.setItem(STORAGE_KEYS.activeCategory, activeCategory);
      localStorage.setItem(STORAGE_KEYS.activeConfigId, activeConfigId);
      renderConfigsUI();
      renderLeaderboard();
      renderReview();
    }
  }
  renderOverview();
  updateAllSwitcherRowsOverflow();
  if (window.location.search.includes('user=')) {
    window.history.replaceState({}, '', window.location.pathname);
  }
}

function formatOverviewPerfValue(perf, mode) {
  if (!perf) return '—';
  if (isAllMode(mode)) {
    return typeof perf.bestTimeMs === 'number' && perf.bestTimeMs > 0
      ? formatDurationMs(perf.bestTimeMs)
      : '—';
  }
  return perf.bestScore !== null && perf.bestScore !== undefined ? String(perf.bestScore) : '—';
}

function getOverviewRankUpHintText(perf, mode) {
  if (!perf || perf.isSoleLeader || perf.nextRank === null) return '';
  if (isAllMode(mode)) {
    if (perf.msToBeatNext === null) return '';
    return perf.rank === 1
      ? 'Faster for sole #1'
      : `↑ −${formatDurationMs(perf.msToBeatNext)} to #${perf.nextRank}`;
  }
  if (perf.pointsToTieNext === null) return '';
  return perf.rank === 1
    ? '+1 for sole #1'
    : `↑ +${perf.pointsToTieNext} to #${perf.nextRank}`;
}

function sortOverviewPerformanceItems(items, sortMode, mode) {
  const isAll = isAllMode(mode);
  items.sort((a, b) => {
    const pa = a.perf;
    const pb = b.perf;

    if (sortMode === 'score') {
      const aPlayed = pa.hasPlayed ? 0 : 1;
      const bPlayed = pb.hasPlayed ? 0 : 1;
      if (aPlayed !== bPlayed) return aPlayed - bPlayed;
      if (isAll) {
        if (pa.bestTimeMs !== null && pb.bestTimeMs !== null && pa.bestTimeMs !== pb.bestTimeMs) {
          return pa.bestTimeMs - pb.bestTimeMs;
        }
      } else if (pa.bestScore !== null && pb.bestScore !== null && pb.bestScore !== pa.bestScore) {
        return pb.bestScore - pa.bestScore;
      }
      if ((pa.rank ?? 9999) !== (pb.rank ?? 9999)) {
        return (pa.rank ?? 9999) - (pb.rank ?? 9999);
      }
      return pb.totalPlayers - pa.totalPlayers;
    }

    if (sortMode === 'next') {
      const getBucket = (p) => {
        const diffVal = isAll ? p.msToBeatNext : p.pointsToTieNext;
        if (p.rank !== null && !p.isSoleLeader && diffVal !== null) return 0;
        if (!p.hasPlayed) return 1;
        if (p.rank === null) return 2;
        return 3;
      };
      const ba = getBucket(pa);
      const bb = getBucket(pb);
      if (ba !== bb) return ba - bb;
      if (ba === 0) {
        const da = isAll ? pa.msToBeatNext : pa.pointsToTieNext;
        const db = isAll ? pb.msToBeatNext : pb.pointsToTieNext;
        if (da !== db) return da - db;
        return pb.rank - pa.rank;
      }
      if (ba === 1) return pb.totalPlayers - pa.totalPlayers;
      if (isAll) {
        return (pb.bestTimeMs ?? 0) - (pa.bestTimeMs ?? 0);
      }
      return (pa.bestScore ?? 0) - (pb.bestScore ?? 0);
    }

    // Default: 'rank'
    const aRanked = pa.rank !== null ? 0 : (pa.hasPlayed ? 1 : 2);
    const bRanked = pb.rank !== null ? 0 : (pb.hasPlayed ? 1 : 2);
    if (aRanked !== bRanked) return aRanked - bRanked;
    if (pa.rank !== null && pb.rank !== null && pa.rank !== pb.rank) {
      return pa.rank - pb.rank;
    }
    if (isAll) {
      if ((pa.bestTimeMs ?? Infinity) !== (pb.bestTimeMs ?? Infinity)) {
        return (pa.bestTimeMs ?? Infinity) - (pb.bestTimeMs ?? Infinity);
      }
    } else if ((pb.bestScore ?? -999) !== (pa.bestScore ?? -999)) {
      return (pb.bestScore ?? -999) - (pa.bestScore ?? -999);
    }
    return pb.totalPlayers - pa.totalPlayers;
  });
}

function renderUserPage() {
  if (!userView || !viewedUserId || !userPageList) return;
  const mode = typeof userPageMode !== 'undefined' ? normalizeGameMode(userPageMode) : '1min';
  const modeIsAll = isAllMode(mode);
  const modeIsTyped = isTypedMode(mode);
  const isMe = viewedUserId === userId;
  renderOverviewFilterControls(userFiltersPanel, userFilterToggleBtn, isUserPageFiltersOpen, renderUserPage, {
    targetUserId: userId,
    mode,
    isOtherUser: false
  });
  const resolvedName = resolveUsernameForUserId(viewedUserId, viewedUsername);
  viewedUsername = resolvedName;

  if (userPageLabel) {
    userPageLabel.textContent = isMe ? 'Your Player Profile' : 'Player Profile';
  }
  if (userPageName) {
    userPageName.textContent = isMe ? `${resolvedName} (you)` : resolvedName;
  }

  if (typeof userMode1MinBtn !== 'undefined' && userMode1MinBtn) {
    userMode1MinBtn.classList.toggle('active', !modeIsAll);
    userMode1MinBtn.setAttribute('aria-selected', !modeIsAll ? 'true' : 'false');
  }
  if (typeof userModeAllBtn !== 'undefined' && userModeAllBtn) {
    userModeAllBtn.classList.toggle('active', modeIsAll);
    userModeAllBtn.setAttribute('aria-selected', modeIsAll ? 'true' : 'false');
  }
  if (typeof userInputChoiceBtn !== 'undefined' && userInputChoiceBtn) {
    userInputChoiceBtn.classList.toggle('active', !modeIsTyped);
    userInputChoiceBtn.setAttribute('aria-selected', !modeIsTyped ? 'true' : 'false');
  }
  if (typeof userInputTypeBtn !== 'undefined' && userInputTypeBtn) {
    userInputTypeBtn.classList.toggle('active', modeIsTyped);
    userInputTypeBtn.setAttribute('aria-selected', modeIsTyped ? 'true' : 'false');
  }

  if (userSortRankBtn) {
    userSortRankBtn.classList.toggle('active', userPageSortMode === 'rank');
    userSortRankBtn.setAttribute('aria-selected', userPageSortMode === 'rank' ? 'true' : 'false');
  }
  if (userSortScoreBtn) {
    userSortScoreBtn.textContent = modeIsAll ? '⚡ By Time' : '📈 By Score';
    userSortScoreBtn.classList.toggle('active', userPageSortMode === 'score');
    userSortScoreBtn.setAttribute('aria-selected', userPageSortMode === 'score' ? 'true' : 'false');
  }
  if (userSortNextBtn) {
    userSortNextBtn.classList.toggle('active', userPageSortMode === 'next');
    userSortNextBtn.setAttribute('aria-selected', userPageSortMode === 'next' ? 'true' : 'false');
  }

  const eligibleConfigs = getEligibleConfigsForUserMode(viewedUserId, mode);
  const allItems = eligibleConfigs.map((cfg) => ({
    cfg,
    cat: getConfigCategory(cfg),
    perf: getUserConfigPerformance(viewedUserId, cfg.id, mode)
  }));
  const {
    allItems: unfilteredAllItems,
    fullItems: unfilteredFullItems,
    miniItems: unfilteredMiniItems
  } = splitOverviewItemsByScope(allItems);
  const {
    allItems: filteredAllItems,
    fullItems,
    miniItems
  } = filterOverviewScopedItems(allItems, {
    getFilterPerf: (it) => (isMe ? it.perf : getUserConfigPerformance(userId, it.cfg.id, mode))
  });
  const fullPlayedCount = unfilteredFullItems.filter(it => it.perf.hasPlayed).length;
  const miniPlayedCount = unfilteredMiniItems.filter(it => it.perf.hasPlayed).length;
  const allPlayedCount = fullPlayedCount + miniPlayedCount;

  if (typeof userScopeAllBtn !== 'undefined' && userScopeAllBtn) {
    userScopeAllBtn.classList.toggle('active', userPageScope === 'all');
    userScopeAllBtn.setAttribute('aria-selected', userPageScope === 'all' ? 'true' : 'false');
    userScopeAllBtn.textContent = `All (${allPlayedCount}/${unfilteredAllItems.length})`;
  }
  if (userScopeFullBtn) {
    userScopeFullBtn.classList.toggle('active', userPageScope === 'full');
    userScopeFullBtn.setAttribute('aria-selected', userPageScope === 'full' ? 'true' : 'false');
    userScopeFullBtn.textContent = `Full (${fullPlayedCount}/${unfilteredFullItems.length})`;
  }
  if (userScopeMiniBtn) {
    userScopeMiniBtn.classList.toggle('active', userPageScope === 'mini');
    userScopeMiniBtn.setAttribute('aria-selected', userPageScope === 'mini' ? 'true' : 'false');
    userScopeMiniBtn.textContent = `Mini (${miniPlayedCount}/${unfilteredMiniItems.length})`;
  }

  const playedItems = allItems.filter(it => it.perf.hasPlayed);
  const firstCount = playedItems.filter(it => it.perf.rank === 1).length;
  const allModesFirstCount = countUserFirstPlacesAcrossAllModes(viewedUserId, 'all');
  const allModesSuffix = allModesFirstCount > firstCount ? ` (${allModesFirstCount} all modes)` : '';
  const modeLabel = formatOverviewModeShortLabel(mode);
  const bestRank = playedItems.reduce(
    (minR, it) => (it.perf.rank !== null && it.perf.rank < minR ? it.perf.rank : minR),
    Infinity
  );

  if (userPageStats) {
    const rankStr = bestRank < Infinity ? `Best rank: #${bestRank}` : 'Unranked';
    if (playedItems.length === 0) {
      userPageStats.textContent = modeIsAll
        ? `No Time Attack (${modeLabel}) runs recorded yet`
        : `No (${modeLabel}) games recorded yet`;
    } else if (modeIsAll) {
      const fastestMs = playedItems.reduce(
        (minMs, it) => (it.perf.bestTimeMs !== null && it.perf.bestTimeMs < minMs ? it.perf.bestTimeMs : minMs),
        Infinity
      );
      const fastestStr = fastestMs < Infinity ? formatDurationMs(fastestMs) : '—';
      userPageStats.textContent = `${playedItems.length} games completed (${modeLabel}) · ${firstCount} × 🏆 #1${allModesSuffix} · ${rankStr} · Fastest: ${fastestStr}`;
    } else {
      const topScore = playedItems.reduce(
        (maxS, it) => (it.perf.bestScore !== null && it.perf.bestScore > maxS ? it.perf.bestScore : maxS),
        0
      );
      userPageStats.textContent = `${playedItems.length} games played (${modeLabel}) · ${firstCount} × 🏆 #1${allModesSuffix} · ${rankStr} · Top score: ${topScore}`;
    }
  }

  const unfilteredScopedItems =
    userPageScope === 'all'
      ? unfilteredAllItems
      : (userPageScope === 'mini' ? unfilteredMiniItems : unfilteredFullItems);
  const scopedItems =
    userPageScope === 'all'
      ? filteredAllItems
      : (userPageScope === 'mini' ? miniItems : fullItems);
  const unfilteredScopedPlayed =
    userPageScope === 'all'
      ? allPlayedCount
      : (userPageScope === 'mini' ? miniPlayedCount : fullPlayedCount);
  const unfilteredScopedFirst = unfilteredScopedItems.filter(it => it.perf.rank === 1).length;
  const isListFiltered = scopedItems.length !== unfilteredScopedItems.length;
  if (userPageCountBadge) {
    const baseText = unfilteredScopedFirst > 0
      ? `${unfilteredScopedPlayed}/${unfilteredScopedItems.length} · ${unfilteredScopedFirst} × 🏆#1`
      : `${unfilteredScopedPlayed}/${unfilteredScopedItems.length} played`;
    userPageCountBadge.textContent = isListFiltered
      ? `${baseText} · ${scopedItems.length} shown`
      : baseText;
  }

  const itemsToShow = [...scopedItems];
  sortOverviewPerformanceItems(itemsToShow, userPageSortMode, mode);

  userPageList.innerHTML = '';
  if (itemsToShow.length === 0) {
    userPageList.appendChild(createOverviewEmptyRow(renderUserPage));
    if (userPagePagination) userPagePagination.classList.add('hidden');
    return;
  }
  const userContextKey = `${viewedUserId}|${mode}|${userPageScope}|${userPageSortMode}|${getOverviewFilterSignature()}`;
  if (userContextKey !== userPageLastContextKey) {
    userPage = 1;
    userPageLastContextKey = userContextKey;
  }
  const totalPages = Math.max(1, Math.ceil(itemsToShow.length / USER_PAGE_SIZE));
  userPage = Math.max(1, Math.min(totalPages, userPage));
  const startIdx = (userPage - 1) * USER_PAGE_SIZE;
  const visibleItems = itemsToShow.slice(startIdx, startIdx + USER_PAGE_SIZE);
  const fragment = document.createDocumentFragment();
  visibleItems.forEach(({ cfg, cat, perf }) => {
    const li = document.createElement('li');
    li.className = 'overview-row' + (cfg.id === activeConfigId ? ' is-active' : '');
    li.title = `Open ${formatConfigLabel(cfg)} leaderboard`;
    li.addEventListener('click', () => {
      if (typeof getConfigById === 'function' && !getConfigById(cfg.id) && cfg.type === 'math' && Array.isArray(cfg.ops)) {
        configs.push(cfg);
        if (typeof rebuildConfigsIndex === 'function') rebuildConfigsIndex();
      }
      activeTimingMode = getTimingMode(mode);
      activeInputMode = getInputMode(mode);
      localStorage.setItem(STORAGE_KEYS.activeGameMode, activeTimingMode);
      localStorage.setItem(STORAGE_KEYS.activeInputMode, activeInputMode);
      if (typeof syncActiveGameMode === 'function') syncActiveGameMode(cfg);
      if (typeof sortConfigsByLeaderboardSize === 'function') {
        sortConfigsByLeaderboardSize();
      }
      closeUserPage(cfg.id);
    });

    const nameSpan = document.createElement('span');
    nameSpan.className = 'overview-game-name';
    const labelStr = formatConfigLabel(cfg);
    const hasLeadingEmoji = /^(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}])/u.test(labelStr);
    nameSpan.textContent = hasLeadingEmoji ? labelStr : `${getCategoryIcon(cat)} ${labelStr}`;

    const rankSpan = document.createElement('span');
    rankSpan.className = 'overview-rank-info';
    if (perf.rank !== null) {
      const rText = document.createElement('span');
      if (perf.rank === 1) {
        rText.className = 'rank-leader';
        rText.textContent = `🏆 #1 of ${perf.totalPlayers}`;
      } else {
        rText.textContent = `#${perf.rank} of ${perf.totalPlayers}`;
      }
      rankSpan.appendChild(rText);

      const hintText = getOverviewRankUpHintText(perf, mode);
      if (hintText) {
        const upHint = document.createElement('span');
        upHint.className = 'rank-up-hint';
        upHint.textContent = hintText;
        rankSpan.appendChild(upHint);
      }
    } else if (perf.totalPlayers > 0) {
      rankSpan.textContent = `Unranked (${perf.totalPlayers}p)`;
    } else {
      rankSpan.textContent = 'Empty board';
    }

    const rightGroup = document.createElement('span');
    rightGroup.className = 'overview-right-group';

    if (perf.entry) {
      appendEntryActionButtons(rightGroup, perf.entry, cfg.id, mode);
    }

    const scoreSpan = document.createElement('span');
    scoreSpan.className = 'overview-score';
    scoreSpan.textContent = formatOverviewPerfValue(perf, mode);

    const playNowBtn = document.createElement('button');
    playNowBtn.type = 'button';
    playNowBtn.className = 'inline-btn';
    playNowBtn.textContent = 'Play';
    playNowBtn.title = `Play ${labelStr}`;
    playNowBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof getConfigById === 'function' && !getConfigById(cfg.id) && cfg.type === 'math' && Array.isArray(cfg.ops)) {
        configs.push(cfg);
        if (typeof rebuildConfigsIndex === 'function') rebuildConfigsIndex();
      }
      activeTimingMode = getTimingMode(mode);
      activeInputMode = getInputMode(mode);
      localStorage.setItem(STORAGE_KEYS.activeGameMode, activeTimingMode);
      localStorage.setItem(STORAGE_KEYS.activeInputMode, activeInputMode);
      if (typeof syncActiveGameMode === 'function') syncActiveGameMode(cfg);
      if (typeof sortConfigsByLeaderboardSize === 'function') {
        sortConfigsByLeaderboardSize();
      }
      closeUserPage(cfg.id);
      startGame(false);
    });

    rightGroup.append(scoreSpan, playNowBtn);
    const leftGroup = document.createElement('div');
    leftGroup.className = 'user-row-left';
    leftGroup.append(nameSpan, rankSpan);
    li.append(leftGroup, rightGroup);
    fragment.appendChild(li);
  });
  userPageList.appendChild(fragment);

  const activeIdx = itemsToShow.findIndex((it) => it.cfg.id === activeConfigId);
  const activePage = activeIdx >= 0 ? Math.floor(activeIdx / USER_PAGE_SIZE) + 1 : null;
  renderPaginationControls(userPagePagination, {
    currentPage: userPage,
    totalPages,
    onPageChange: (page) => {
      userPage = page;
      renderUserPage();
      scrollCardTopIfAboveViewport(userPageList);
    },
    extraAction: activePage && activePage !== userPage
      ? {
          label: `📍 Current (P${activePage})`,
          title: `Jump to current game (Page ${activePage})`,
          onClick: () => {
            userPage = activePage;
            renderUserPage();
            scrollCardTopIfAboveViewport(userPageList);
          }
        }
      : null
  });
}

function updateOverviewCollapseUI() {
  if (overviewBody) {
    overviewBody.classList.toggle('hidden', !isOverviewExpanded);
  }
  if (overviewToggleBtn) {
    overviewToggleBtn.setAttribute('aria-expanded', isOverviewExpanded ? 'true' : 'false');
  }
  if (overviewChevron) {
    overviewChevron.textContent = isOverviewExpanded ? '▾' : '▸';
  }
}

function renderOverview() {
  if (!overviewCard || !overviewList) return;
  const mode = typeof activeGameMode !== 'undefined' ? normalizeGameMode(activeGameMode) : '1min';
  const modeIsAll = isAllMode(mode);
  const modeIsTyped = isTypedMode(mode);
  updateOverviewCollapseUI();
  renderOverviewFilterControls(overviewFiltersPanel, overviewFilterToggleBtn, isOverviewFiltersOpen, renderOverview, {
    targetUserId: userId,
    mode,
    isOtherUser: false
  });

  if (overviewSortNextBtn) {
    overviewSortNextBtn.classList.toggle('active', overviewSortMode === 'next');
    overviewSortNextBtn.setAttribute('aria-selected', overviewSortMode === 'next' ? 'true' : 'false');
  }
  if (overviewSortRankBtn) {
    overviewSortRankBtn.classList.toggle('active', overviewSortMode === 'rank');
    overviewSortRankBtn.setAttribute('aria-selected', overviewSortMode === 'rank' ? 'true' : 'false');
  }
  if (overviewSortScoreBtn) {
    overviewSortScoreBtn.textContent = modeIsAll ? '⚡ By Time' : '📈 By Score';
    overviewSortScoreBtn.classList.toggle('active', overviewSortMode === 'score');
    overviewSortScoreBtn.setAttribute('aria-selected', overviewSortMode === 'score' ? 'true' : 'false');
  }

  const eligibleConfigs = getEligibleConfigsForUserMode(userId, mode);
  const allItems = eligibleConfigs.map((cfg) => ({
    cfg,
    cat: getConfigCategory(cfg),
    perf: getUserConfigPerformance(userId, cfg.id, mode)
  }));
  const {
    allItems: unfilteredAllItems,
    fullItems: unfilteredFullItems,
    miniItems: unfilteredMiniItems
  } = splitOverviewItemsByScope(allItems);
  const {
    allItems: allOverviewItems,
    fullItems: fullOverviewItems,
    miniItems: miniOverviewItems
  } = filterOverviewScopedItems(allItems);
  const fullPlayedCount = unfilteredFullItems.filter(it => it.perf.hasPlayed).length;
  const miniPlayedCount = unfilteredMiniItems.filter(it => it.perf.hasPlayed).length;
  const allPlayedCount = fullPlayedCount + miniPlayedCount;

  if (typeof overviewScopeAllBtn !== 'undefined' && overviewScopeAllBtn) {
    overviewScopeAllBtn.classList.toggle('active', overviewScope === 'all');
    overviewScopeAllBtn.setAttribute('aria-selected', overviewScope === 'all' ? 'true' : 'false');
    overviewScopeAllBtn.textContent = `All (${allPlayedCount}/${unfilteredAllItems.length})`;
  }
  if (overviewScopeFullBtn) {
    overviewScopeFullBtn.classList.toggle('active', overviewScope === 'full');
    overviewScopeFullBtn.setAttribute('aria-selected', overviewScope === 'full' ? 'true' : 'false');
    overviewScopeFullBtn.textContent = `Full (${fullPlayedCount}/${unfilteredFullItems.length})`;
  }
  if (overviewScopeMiniBtn) {
    overviewScopeMiniBtn.classList.toggle('active', overviewScope === 'mini');
    overviewScopeMiniBtn.setAttribute('aria-selected', overviewScope === 'mini' ? 'true' : 'false');
    overviewScopeMiniBtn.textContent = `Mini (${miniPlayedCount}/${unfilteredMiniItems.length})`;
  }

  const unfilteredScopedItems =
    overviewScope === 'all'
      ? unfilteredAllItems
      : (overviewScope === 'mini' ? unfilteredMiniItems : unfilteredFullItems);
  const items =
    overviewScope === 'all'
      ? allOverviewItems
      : (overviewScope === 'mini' ? miniOverviewItems : fullOverviewItems);

  const playedCount = unfilteredScopedItems.filter(it => it.perf.hasPlayed).length;
  const firstPlaceCount = unfilteredScopedItems.filter(it => it.perf.rank === 1).length;
  const isListFiltered = items.length !== unfilteredScopedItems.length;
  if (overviewSummaryBadge) {
    if (firstPlaceCount > 0 && isListFiltered) {
      overviewSummaryBadge.textContent = `${playedCount}/${unfilteredScopedItems.length} · ${firstPlaceCount} × 🏆#1 · ${items.length} shown`;
    } else if (firstPlaceCount > 0) {
      overviewSummaryBadge.textContent = `${playedCount}/${unfilteredScopedItems.length} played · ${firstPlaceCount} × 🏆#1`;
    } else if (isListFiltered) {
      overviewSummaryBadge.textContent = `${playedCount}/${unfilteredScopedItems.length} played · ${items.length} shown`;
    } else {
      overviewSummaryBadge.textContent = `${playedCount}/${unfilteredScopedItems.length} played`;
    }
  }

  if (!isOverviewExpanded) {
    return;
  }

  sortOverviewPerformanceItems(items, overviewSortMode, mode);

  const overviewContextKey = `${userId}|${mode}|${overviewScope}|${overviewSortMode}|${getOverviewFilterSignature()}`;
  if (overviewContextKey !== overviewLastContextKey) {
    overviewPage = 1;
    overviewLastContextKey = overviewContextKey;
  }

  overviewList.innerHTML = '';
  if (items.length === 0) {
    overviewList.appendChild(createOverviewEmptyRow(renderOverview));
    if (overviewPagination) overviewPagination.classList.add('hidden');
    return;
  }
  const totalPages = Math.max(1, Math.ceil(items.length / OVERVIEW_PAGE_SIZE));
  overviewPage = Math.max(1, Math.min(totalPages, overviewPage));
  const startIdx = (overviewPage - 1) * OVERVIEW_PAGE_SIZE;
  const visibleItems = items.slice(startIdx, startIdx + OVERVIEW_PAGE_SIZE);
  const fragment = document.createDocumentFragment();
  visibleItems.forEach(({ cfg, cat, perf }) => {
    const li = document.createElement('li');
    li.className = 'overview-row' + (cfg.id === activeConfigId ? ' is-active' : '');
    li.title = 'Tap to view this leaderboard';
    li.addEventListener('click', () => {
      if (activeCategory !== cat) {
        activeCategory = cat;
        localStorage.setItem(STORAGE_KEYS.activeCategory, activeCategory);
      }
      switchConfig(cfg.id);
    });

    const nameSpan = document.createElement('span');
    nameSpan.className = 'overview-game-name';
    const labelStr = formatConfigLabel(cfg);
    const hasLeadingEmoji = /^(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}])/u.test(labelStr);
    nameSpan.textContent = hasLeadingEmoji ? labelStr : `${getCategoryIcon(cat)} ${labelStr}`;

    const rankSpan = document.createElement('span');
    rankSpan.className = 'overview-rank-info';
    if (perf.rank !== null) {
      const rText = document.createElement('span');
      if (perf.rank === 1) {
        rText.className = 'rank-leader';
        rText.textContent = `🏆 #1 of ${perf.totalPlayers}`;
      } else {
        rText.textContent = `#${perf.rank} of ${perf.totalPlayers}`;
      }
      rankSpan.appendChild(rText);

      const hintText = getOverviewRankUpHintText(perf, mode);
      if (hintText) {
        const upHint = document.createElement('span');
        upHint.className = 'rank-up-hint';
        upHint.textContent = hintText;
        rankSpan.appendChild(upHint);
      }
    } else if (perf.totalPlayers > 0) {
      rankSpan.textContent = `Unranked (${perf.totalPlayers}p)`;
    } else {
      rankSpan.textContent = 'Empty board';
    }

    const rightGroup = document.createElement('span');
    rightGroup.className = 'overview-right-group';

    const scoreSpan = document.createElement('span');
    scoreSpan.className = 'overview-score';
    scoreSpan.textContent = formatOverviewPerfValue(perf, mode);

    const playNowBtn = document.createElement('button');
    playNowBtn.type = 'button';
    playNowBtn.className = 'inline-btn';
    playNowBtn.textContent = 'Play';
    playNowBtn.title = `Play ${labelStr}`;
    playNowBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeCategory = cat;
      activeConfigId = cfg.id;
      leaderboardPage = 1;
      localStorage.setItem(STORAGE_KEYS.activeCategory, activeCategory);
      localStorage.setItem(STORAGE_KEYS.activeConfigId, activeConfigId);
      renderConfigsUI();
      renderLeaderboard();
      renderReview();
      startGame(false);
    });

    rightGroup.append(scoreSpan, playNowBtn);
    li.append(nameSpan, rankSpan, rightGroup);
    fragment.appendChild(li);
  });
  overviewList.appendChild(fragment);

  const activeIdx = items.findIndex((it) => it.cfg.id === activeConfigId);
  const activePage = activeIdx >= 0 ? Math.floor(activeIdx / OVERVIEW_PAGE_SIZE) + 1 : null;
  renderPaginationControls(overviewPagination, {
    currentPage: overviewPage,
    totalPages,
    onPageChange: (page) => {
      overviewPage = page;
      renderOverview();
      scrollCardTopIfAboveViewport(overviewList);
    },
    extraAction: activePage && activePage !== overviewPage
      ? {
          label: `📍 Current (P${activePage})`,
          title: `Jump to current game (Page ${activePage})`,
          onClick: () => {
            overviewPage = activePage;
            renderOverview();
            scrollCardTopIfAboveViewport(overviewList);
          }
        }
      : null
  });
}
