// --- Global Stats Aggregation & Stats Page Rendering ---

const STATS_MODE_DEFS = [
  { key: '1min', label: '⏱️ 1-Min', shortLabel: '1-Min', isAll: false, isTyped: false },
  { key: 'all', label: '🏁 60 Qs', shortLabel: '60 Qs', isAll: true, isTyped: false },
  { key: '1min_type', label: '⌨️ 1-Min Typed', shortLabel: '1-Min Typed', isAll: false, isTyped: true },
  { key: 'all_type', label: '⌨️ 60 Qs Typed', shortLabel: '60 Qs Typed', isAll: true, isTyped: true }
];

const STATS_CATEGORIES = [
  { key: 'math', icon: '🔢', label: 'Math' },
  { key: 'geo', icon: '🌍', label: 'Geo' },
  { key: 'lang', icon: '💬', label: 'Lang' },
  { key: 'study', icon: '🎓', label: 'Study' },
  { key: 'other', icon: '🧩', label: 'Other' }
];

let statsPageMode = 'all_modes'; // 'all_modes' | '1min' | 'all' | '1min_type' | 'all_type'
let statsPageScope = 'all'; // 'all' | 'full' | 'mini'
let statsHighlightTab = 'popular'; // 'popular' | 'players' | 'records' | 'latest'

function getStatsEl(id) {
  return typeof document !== 'undefined' && typeof document.getElementById === 'function'
    ? document.getElementById(id)
    : null;
}

function normalizeStatsPageMode(mode) {
  if (mode === '1min' || mode === 'all' || mode === '1min_type' || mode === 'all_type') {
    return mode;
  }
  return 'all_modes';
}

function isMiniStatsConfigId(cfgId, cfg = null) {
  if (cfg && typeof isMiniConfig === 'function') {
    return isMiniConfig(cfg);
  }
  return /_p\d+$/.test(String(cfgId || ''));
}

function inferStatsCategoryFromId(cfgId, cfg = null) {
  if (cfg && typeof getConfigCategory === 'function') {
    return getConfigCategory(cfg);
  }
  const id = String(cfgId || '');
  if (id.startsWith('cfg_geo_')) return 'geo';
  if (id.startsWith('cfg_lang_')) return 'lang';
  if (id.startsWith('cfg_study_')) return 'study';
  if (id.startsWith('cfg_chem_') || id.startsWith('cfg_other_')) return 'other';
  return 'math';
}

function getStatsConfigDisplayLabel(cfgId, cfgObj = null) {
  const cfg = cfgObj || (typeof getConfigById === 'function' ? getConfigById(cfgId) : null);
  const cat = inferStatsCategoryFromId(cfgId, cfg);
  let label = '';
  if (cfg && typeof formatConfigLabel === 'function') {
    label = formatConfigLabel(cfg);
  } else {
    const id = String(cfgId || '');
    const parts = id.startsWith('cfg_') ? id.slice(4).split('_') : [];
    const opMap = { add: '+', sub: '−', mul: '×', div: '÷' };
    if (parts.length >= 7 && parts[0].split('-').every((p) => opMap[p])) {
      const opsStr = parts[0].split('-').map((p) => opMap[p]).join(' ');
      label = `${opsStr} (${parts[1]}..${parts[2]}, ${parts[3]}..${parts[4]}, ${parts[5]}..${parts[6]})`;
    } else {
      label = id;
    }
  }
  const hasLeadingEmoji = /^(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}])/u.test(label);
  if (hasLeadingEmoji) return label;
  const icon = typeof getCategoryIcon === 'function'
    ? getCategoryIcon(cat)
    : (STATS_CATEGORIES.find((c) => c.key === cat)?.icon || '🔢');
  return `${icon} ${label}`;
}

function getStatsMapsSnapshot(overrideMaps = null) {
  if (overrideMaps && typeof overrideMaps === 'object') {
    return {
      '1min': overrideMaps['1min'] || {},
      all: overrideMaps.all || {},
      '1min_type': overrideMaps['1min_type'] || {},
      all_type: overrideMaps.all_type || {}
    };
  }
  return {
    '1min': typeof leaderboardsMap !== 'undefined' && leaderboardsMap ? leaderboardsMap : {},
    all: typeof timeLeaderboardsMap !== 'undefined' && timeLeaderboardsMap ? timeLeaderboardsMap : {},
    '1min_type': typeof typedLeaderboardsMap !== 'undefined' && typedLeaderboardsMap ? typedLeaderboardsMap : {},
    all_type: typeof typedTimeLeaderboardsMap !== 'undefined' && typedTimeLeaderboardsMap ? typedTimeLeaderboardsMap : {}
  };
}

function isStatsEntryReplayPresent(entry) {
  if (typeof entryHasReplay === 'function') return entryHasReplay(entry);
  return Boolean(
    entry &&
    (entry.hasReplay ||
      (Array.isArray(entry.questions) && entry.questions.length > 0) ||
      (Array.isArray(entry.q) && entry.q.length > 0))
  );
}

function computeGlobalStats(options = {}) {
  const modeFilter = normalizeStatsPageMode(options.mode ?? statsPageMode);
  const scopeFilter = options.scope === 'full' || options.scope === 'mini' ? options.scope : 'all';
  const now = typeof options.now === 'number' && Number.isFinite(options.now) ? options.now : Date.now();
  const maps = getStatsMapsSnapshot(options.maps);
  const configList = Array.isArray(options.configList)
    ? options.configList
    : (typeof configs !== 'undefined' && Array.isArray(configs) ? configs : []);
  const rawCloudIds = options.cloudConfigIds !== undefined
    ? options.cloudConfigIds
    : (typeof knownCloudConfigIds !== 'undefined' ? knownCloudConfigIds : null);

  const matchesScope = (isMini) => {
    if (scopeFilter === 'full') return !isMini;
    if (scopeFilter === 'mini') return isMini;
    return true;
  };

  const configById = new Map();
  const matchingConfigs = [];
  configList.forEach((cfg) => {
    if (!cfg || !cfg.id) return;
    configById.set(cfg.id, cfg);
    if (matchesScope(isMiniStatsConfigId(cfg.id, cfg))) {
      matchingConfigs.push(cfg);
    }
  });

  const isTypedConfigEligible = (cfg) => {
    if (!cfg) return false;
    if (typeof isTypedEligibleConfig === 'function') return isTypedEligibleConfig(cfg);
    return inferStatsCategoryFromId(cfg.id, cfg) !== 'math';
  };

  const cloudMathSet = new Set();
  if (rawCloudIds && typeof rawCloudIds[Symbol.iterator] === 'function') {
    for (const rawId of rawCloudIds) {
      if (!rawId) continue;
      const cid = typeof resolveConfigIdAlias === 'function' ? resolveConfigIdAlias(rawId) : String(rawId);
      const cfg = configById.get(cid) || null;
      if (inferStatsCategoryFromId(cid, cfg) === 'math' && matchesScope(isMiniStatsConfigId(cid, cfg))) {
        cloudMathSet.add(cid);
      }
    }
  }
  const defaultMathId = 'cfg_add-sub_0_10_0_10_0_20';
  let customMathConfigs = 0;
  cloudMathSet.forEach((cid) => {
    if (cid !== defaultMathId) customMathConfigs += 1;
  });

  const selectedModeDefs = modeFilter === 'all_modes'
    ? STATS_MODE_DEFS
    : STATS_MODE_DEFS.filter((d) => d.key === modeFilter);

  const uniqueUserIds = new Set();
  const activeUsers24h = new Set();
  const activeUsers7d = new Set();
  const activeUsers30d = new Set();
  const uniqueGameIds = new Set();

  let activeLeaderboards = 0;
  let totalEntries = 0;
  let replayEntries = 0;
  let flawlessEntries = 0;
  let totalRight = 0;
  let totalWrong = 0;
  let totalDurationMs = 0;
  let recent24hEntries = 0;
  let recent7dEntries = 0;
  let recent30dEntries = 0;
  let latestUpdatedAt = 0;

  const dayMs = 24 * 60 * 60 * 1000;
  const weekMs = 7 * dayMs;
  const weekBucketCount = 12;
  const weeklyBuckets = Array.from({ length: weekBucketCount }, (_, idx) => {
    const weeksAgo = weekBucketCount - 1 - idx;
    const endTs = now - weeksAgo * weekMs;
    const startTs = endTs - weekMs;
    return { index: idx, startTs, endTs, count: 0 };
  });

  const catAggMap = new Map();
  STATS_CATEGORIES.forEach((cat) => {
    const catConfigs = matchingConfigs.filter((c) => inferStatsCategoryFromId(c.id, c) === cat.key);
    catAggMap.set(cat.key, {
      key: cat.key,
      icon: cat.icon,
      label: cat.label,
      knownGameIds: new Set(catConfigs.map((c) => c.id)),
      activeGameIds: new Set(),
      activeBoards: 0,
      uniqueUserIds: new Set(),
      entries: 0
    });
  });

  const gameAggMap = new Map();
  const playerAggMap = new Map();
  const allRecentEntries = [];

  const records = {
    best1Min: null,
    best1MinTyped: null,
    fastestAll: null,
    fastestAllTyped: null,
    bestFlawless1Min: null
  };

  const modeBreakdown = [];

  const getValidBoardEntries = (boardObj, modeDef) => {
    if (!boardObj || typeof boardObj !== 'object') return [];
    const raw = Object.values(boardObj).filter((e) =>
      modeDef.isAll
        ? Boolean(e && typeof e.durationMs === 'number' && e.durationMs > 0)
        : Boolean(e && typeof e.score === 'number')
    );
    if (raw.length === 0) return [];
    if (modeDef.isAll) {
      raw.sort((a, b) => {
        if (a.durationMs !== b.durationMs) return a.durationMs - b.durationMs;
        if ((a.wrong || 0) !== (b.wrong || 0)) return (a.wrong || 0) - (b.wrong || 0);
        return (a.updatedAt || 0) - (b.updatedAt || 0);
      });
    } else {
      raw.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (a.updatedAt || 0) - (b.updatedAt || 0);
      });
    }
    let currentRank = 1;
    return raw.map((entry, idx) => {
      if (idx > 0) {
        if (modeDef.isAll) {
          if (entry.durationMs > raw[idx - 1].durationMs) currentRank = idx + 1;
        } else if (entry.score < raw[idx - 1].score) {
          currentRank = idx + 1;
        }
      }
      return { ...entry, rank: currentRank };
    });
  };

  STATS_MODE_DEFS.forEach((modeDef) => {
    const boardMap = maps[modeDef.key] || {};
    const availableFromConfigs = matchingConfigs.filter(
      (cfg) => !modeDef.isTyped || isTypedConfigEligible(cfg)
    ).length;

    let modeActiveBoards = 0;
    let modeEntries = 0;
    let modeReplays = 0;
    const modeUsers = new Set();
    const includeInAggregate = modeFilter === 'all_modes' || modeFilter === modeDef.key;

    Object.entries(boardMap).forEach(([rawCfgId, boardObj]) => {
      const cfgId = typeof resolveConfigIdAlias === 'function' ? resolveConfigIdAlias(rawCfgId) : rawCfgId;
      if (/(?:__type|__all|__all_type)$/.test(cfgId)) return;
      const cfgObj = configById.get(cfgId) || null;
      if (
        modeDef.isTyped &&
        ((cfgObj && !isTypedConfigEligible(cfgObj)) ||
          (!cfgObj && inferStatsCategoryFromId(cfgId, null) === 'math'))
      ) {
        return;
      }
      const isMini = isMiniStatsConfigId(cfgId, cfgObj);
      if (!matchesScope(isMini)) return;

      const ranked = getValidBoardEntries(boardObj, modeDef);
      if (ranked.length === 0) return;

      modeActiveBoards += 1;
      modeEntries += ranked.length;
      ranked.forEach((e) => {
        if (e.userId) modeUsers.add(e.userId);
        if (isStatsEntryReplayPresent(e)) modeReplays += 1;
      });

      if (!includeInAggregate) return;

      activeLeaderboards += 1;
      uniqueGameIds.add(cfgId);
      totalEntries += ranked.length;

      const catKey = inferStatsCategoryFromId(cfgId, cfgObj);
      const catAgg = catAggMap.get(catKey);
      if (catAgg) {
        catAgg.knownGameIds.add(cfgId);
        catAgg.activeGameIds.add(cfgId);
        catAgg.activeBoards += 1;
        catAgg.entries += ranked.length;
      }

      let gameAgg = gameAggMap.get(cfgId);
      if (!gameAgg) {
        gameAgg = {
          cfgId,
          category: catKey,
          label: getStatsConfigDisplayLabel(cfgId, cfgObj),
          uniqueUserIds: new Set(),
          entries: 0,
          latestUpdatedAt: 0,
          primaryMode: modeDef.key,
          primaryModeEntries: 0
        };
        gameAggMap.set(cfgId, gameAgg);
      }
      gameAgg.entries += ranked.length;
      if (ranked.length > gameAgg.primaryModeEntries) {
        gameAgg.primaryMode = modeDef.key;
        gameAgg.primaryModeEntries = ranked.length;
      }

      ranked.forEach((entry) => {
        const uId = entry.userId || '';
        const uName = String(entry.username || 'Player');
        const ts = typeof entry.updatedAt === 'number' && entry.updatedAt > 0 ? entry.updatedAt : 0;
        const right = typeof entry.right === 'number'
          ? entry.right
          : (modeDef.isAll ? Number(entry.targetCount || 60) : Math.max(0, Number(entry.score || 0)));
        const wrong = typeof entry.wrong === 'number' && entry.wrong >= 0 ? entry.wrong : 0;
        const durMs = typeof entry.durationMs === 'number' && entry.durationMs > 0
          ? entry.durationMs
          : (modeDef.isAll ? 0 : 60000);
        const hasRep = isStatsEntryReplayPresent(entry);

        if (hasRep) replayEntries += 1;
        if (wrong === 0) flawlessEntries += 1;
        totalRight += right;
        totalWrong += wrong;
        totalDurationMs += durMs;

        if (uId) {
          uniqueUserIds.add(uId);
          gameAgg.uniqueUserIds.add(uId);
          if (catAgg) catAgg.uniqueUserIds.add(uId);

          let pAgg = playerAggMap.get(uId);
          if (!pAgg) {
            pAgg = {
              userId: uId,
              username: uName,
              crowns: 0,
              boards: 0,
              entries: 0,
              replays: 0,
              latestUpdatedAt: 0,
              primaryMode: modeDef.key,
              modeStats: {}
            };
            playerAggMap.set(uId, pAgg);
          }
          pAgg.entries += 1;
          pAgg.boards += 1;
          if (entry.rank === 1) pAgg.crowns += 1;
          if (hasRep) pAgg.replays += 1;
          if (!pAgg.modeStats[modeDef.key]) {
            pAgg.modeStats[modeDef.key] = { crowns: 0, boards: 0, latestUpdatedAt: 0 };
          }
          const ms = pAgg.modeStats[modeDef.key];
          ms.boards += 1;
          if (entry.rank === 1) ms.crowns += 1;
          if (ts > ms.latestUpdatedAt) ms.latestUpdatedAt = ts;
          if (ts >= pAgg.latestUpdatedAt) {
            pAgg.latestUpdatedAt = ts;
            pAgg.username = uName;
          }
        }

        if (ts > 0) {
          if (ts > latestUpdatedAt) latestUpdatedAt = ts;
          if (ts > gameAgg.latestUpdatedAt) gameAgg.latestUpdatedAt = ts;
          const ageMs = now - ts;
          if (ageMs >= 0) {
            if (ageMs <= dayMs) {
              recent24hEntries += 1;
              if (uId) activeUsers24h.add(uId);
            }
            if (ageMs <= weekMs) {
              recent7dEntries += 1;
              if (uId) activeUsers7d.add(uId);
            }
            if (ageMs <= 30 * dayMs) {
              recent30dEntries += 1;
              if (uId) activeUsers30d.add(uId);
            }
            for (let b = 0; b < weeklyBuckets.length; b++) {
              if (ts > weeklyBuckets[b].startTs && ts <= weeklyBuckets[b].endTs) {
                weeklyBuckets[b].count += 1;
                break;
              }
            }
          }
          allRecentEntries.push({
            userId: uId,
            username: uName,
            cfgId,
            cfgLabel: gameAgg.label,
            mode: modeDef.key,
            modeLabel: modeDef.shortLabel,
            isAll: modeDef.isAll,
            score: entry.score,
            durationMs: entry.durationMs,
            right,
            wrong,
            updatedAt: ts
          });
        }

        const recCandidate = {
          userId: uId,
          username: uName,
          cfgId,
          cfgLabel: gameAgg.label,
          mode: modeDef.key,
          modeLabel: modeDef.shortLabel,
          score: entry.score,
          durationMs: entry.durationMs,
          right,
          wrong,
          updatedAt: ts
        };

        if (modeDef.key === '1min') {
          if (!records.best1Min || entry.score > records.best1Min.score) {
            records.best1Min = recCandidate;
          }
        } else if (modeDef.key === '1min_type') {
          if (!records.best1MinTyped || entry.score > records.best1MinTyped.score) {
            records.best1MinTyped = recCandidate;
          }
        } else if (modeDef.key === 'all') {
          if (
            !records.fastestAll ||
            entry.durationMs < records.fastestAll.durationMs ||
            (entry.durationMs === records.fastestAll.durationMs && wrong < records.fastestAll.wrong)
          ) {
            records.fastestAll = recCandidate;
          }
        } else if (modeDef.key === 'all_type') {
          if (
            !records.fastestAllTyped ||
            entry.durationMs < records.fastestAllTyped.durationMs ||
            (entry.durationMs === records.fastestAllTyped.durationMs && wrong < records.fastestAllTyped.wrong)
          ) {
            records.fastestAllTyped = recCandidate;
          }
        }

        if (!modeDef.isAll && wrong === 0) {
          if (!records.bestFlawless1Min || entry.score > records.bestFlawless1Min.score) {
            records.bestFlawless1Min = recCandidate;
          }
        }
      });
    });

    modeBreakdown.push({
      key: modeDef.key,
      label: modeDef.label,
      shortLabel: modeDef.shortLabel,
      activeBoards: modeActiveBoards,
      availableBoards: Math.max(availableFromConfigs, modeActiveBoards),
      uniquePlayers: modeUsers.size,
      entries: modeEntries,
      replays: modeReplays
    });
  });

  const totalAvailableLeaderboards = selectedModeDefs.reduce((sum, modeDef) => {
    const row = modeBreakdown.find((m) => m.key === modeDef.key);
    return sum + (row ? row.availableBoards : 0);
  }, 0);

  const totalAvailableGames = Math.max(matchingConfigs.length, uniqueGameIds.size);
  const totalAnswers = totalRight + totalWrong;
  const accuracyPct = totalAnswers > 0 ? Math.round((totalRight / totalAnswers) * 1000) / 10 : 0;

  const categoryBreakdown = STATS_CATEGORIES.map((cat) => {
    const agg = catAggMap.get(cat.key);
    return {
      key: cat.key,
      icon: cat.icon,
      label: cat.label,
      activeBoards: agg ? agg.activeBoards : 0,
      activeGames: agg ? agg.activeGameIds.size : 0,
      totalGames: agg ? agg.knownGameIds.size : 0,
      uniquePlayers: agg ? agg.uniqueUserIds.size : 0,
      entries: agg ? agg.entries : 0
    };
  });

  const popularGames = Array.from(gameAggMap.values())
    .map((g) => ({
      cfgId: g.cfgId,
      category: g.category,
      label: g.label,
      uniquePlayers: g.uniqueUserIds.size,
      entries: g.entries,
      latestUpdatedAt: g.latestUpdatedAt,
      primaryMode: g.primaryMode
    }))
    .sort((a, b) => {
      if (b.uniquePlayers !== a.uniquePlayers) return b.uniquePlayers - a.uniquePlayers;
      if (b.entries !== a.entries) return b.entries - a.entries;
      return b.latestUpdatedAt - a.latestUpdatedAt;
    })
    .slice(0, 10);

  const topPlayers = Array.from(playerAggMap.values())
    .map((p) => {
      const modeEntries = Object.entries(p.modeStats || {});
      let bestMode = p.primaryMode;
      if (modeEntries.length > 0) {
        modeEntries.sort((a, b) => {
          if (b[1].crowns !== a[1].crowns) return b[1].crowns - a[1].crowns;
          if (b[1].boards !== a[1].boards) return b[1].boards - a[1].boards;
          return b[1].latestUpdatedAt - a[1].latestUpdatedAt;
        });
        bestMode = modeEntries[0][0];
      }
      const { modeStats: _unusedModeStats, ...rest } = p;
      return { ...rest, primaryMode: bestMode };
    })
    .sort((a, b) => {
      if (b.crowns !== a.crowns) return b.crowns - a.crowns;
      if (b.boards !== a.boards) return b.boards - a.boards;
      if (b.replays !== a.replays) return b.replays - a.replays;
      return b.latestUpdatedAt - a.latestUpdatedAt;
    })
    .slice(0, 10);

  const latestEntries = allRecentEntries
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 10);

  return {
    modeFilter,
    scopeFilter,
    activeLeaderboards,
    totalAvailableLeaderboards: Math.max(totalAvailableLeaderboards, activeLeaderboards),
    uniqueGamesPlayed: uniqueGameIds.size,
    totalAvailableGames,
    customMathConfigs,
    uniquePlayers: uniqueUserIds.size,
    activePlayers24h: activeUsers24h.size,
    activePlayers7d: activeUsers7d.size,
    activePlayers30d: activeUsers30d.size,
    totalEntries,
    replayEntries,
    flawlessEntries,
    totalRight,
    totalWrong,
    totalAnswers,
    accuracyPct,
    totalDurationMs,
    recent24hEntries,
    recent7dEntries,
    recent30dEntries,
    latestUpdatedAt,
    weeklyBuckets,
    modeBreakdown,
    categoryBreakdown,
    popularGames,
    topPlayers,
    records,
    latestEntries
  };
}

function formatStatsNumber(val) {
  return Number(val || 0).toLocaleString('en-US');
}

function formatStatsTotalTime(ms) {
  const totalSec = Math.max(0, Math.round((ms || 0) / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const totalMin = Math.floor(totalSec / 60);
  if (totalMin < 60) return `${totalMin}m`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function formatStatsRelativeTime(ts, now = Date.now()) {
  if (!ts || ts <= 0) return '—';
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo}mo ago`;
  return `${Math.floor(diffDay / 365)}y ago`;
}

function renderStatsActivitySvg(svgEl, weeklyBuckets) {
  if (!svgEl) return;
  svgEl.innerHTML = '';
  const buckets = Array.isArray(weeklyBuckets) ? weeklyBuckets : [];
  if (buckets.length === 0) return;

  const ns = 'http://www.w3.org/2000/svg';
  const width = 360;
  const height = 96;
  const padX = 10;
  const padTop = 14;
  const padBottom = 18;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;
  const maxCount = Math.max(1, ...buckets.map((b) => b.count || 0));
  const stepW = chartW / buckets.length;
  const barW = Math.max(10, Math.floor(stepW - 6));

  const baseLine = document.createElementNS(ns, 'line');
  baseLine.setAttribute('x1', String(padX));
  baseLine.setAttribute('y1', String(padTop + chartH));
  baseLine.setAttribute('x2', String(width - padX));
  baseLine.setAttribute('y2', String(padTop + chartH));
  baseLine.setAttribute('stroke', 'var(--border)');
  baseLine.setAttribute('stroke-width', '1');
  svgEl.appendChild(baseLine);

  buckets.forEach((b, idx) => {
    const count = b.count || 0;
    const barH = count > 0 ? Math.max(4, Math.round((count / maxCount) * chartH)) : 2;
    const x = Math.round(padX + idx * stepW + (stepW - barW) / 2);
    const y = padTop + chartH - barH;
    const isLatest = idx === buckets.length - 1;

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', String(y));
    rect.setAttribute('width', String(barW));
    rect.setAttribute('height', String(barH));
    rect.setAttribute('rx', '3');
    rect.setAttribute('fill', count === 0 ? 'var(--surface-subtle)' : (isLatest ? 'var(--primary)' : 'var(--primary-border)'));
    const title = document.createElementNS(ns, 'title');
    title.textContent = `${count} personal best${count === 1 ? '' : 's'}`;
    rect.appendChild(title);
    svgEl.appendChild(rect);

    if (count > 0 && (isLatest || count === maxCount)) {
      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', String(x + barW / 2));
      txt.setAttribute('y', String(Math.max(10, y - 3)));
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('font-size', '9');
      txt.setAttribute('font-weight', '700');
      txt.setAttribute('fill', isLatest ? 'var(--primary)' : 'var(--text-muted)');
      txt.textContent = String(count);
      svgEl.appendChild(txt);
    }
  });

  const leftLbl = document.createElementNS(ns, 'text');
  leftLbl.setAttribute('x', String(padX));
  leftLbl.setAttribute('y', String(height - 3));
  leftLbl.setAttribute('font-size', '9');
  leftLbl.setAttribute('fill', 'var(--text-muted)');
  leftLbl.textContent = '12w ago';
  svgEl.appendChild(leftLbl);

  const rightLbl = document.createElementNS(ns, 'text');
  rightLbl.setAttribute('x', String(width - padX));
  rightLbl.setAttribute('y', String(height - 3));
  rightLbl.setAttribute('text-anchor', 'end');
  rightLbl.setAttribute('font-size', '9');
  rightLbl.setAttribute('fill', 'var(--text-muted)');
  rightLbl.textContent = 'This week';
  svgEl.appendChild(rightLbl);
}

function openStatsPage(targetMode = null) {
  const stView = getStatsEl('stats-view');
  if (!stView) return;
  if (targetMode !== null && targetMode !== undefined) {
    statsPageMode = normalizeStatsPageMode(targetMode);
  }
  const hView = getStatsEl('home-view');
  const uView = getStatsEl('user-view');
  const gView = getStatsEl('game-view');
  if (hView) hView.classList.remove('active');
  if (uView) uView.classList.remove('active');
  if (gView) gView.classList.remove('active');
  if (typeof viewedUserId !== 'undefined') viewedUserId = null;
  stView.classList.add('active');
  renderStatsPage();
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

function closeStatsPage(selectConfigId = null, targetMode = null) {
  const stView = getStatsEl('stats-view');
  const hView = getStatsEl('home-view');
  if (stView) stView.classList.remove('active');
  if (hView) hView.classList.add('active');

  if (targetMode && targetMode !== 'all_modes') {
    const resolved = typeof normalizeGameMode === 'function' ? normalizeGameMode(targetMode) : targetMode;
    if (typeof activeTimingMode !== 'undefined' && typeof getTimingMode === 'function') {
      activeTimingMode = getTimingMode(resolved);
      try {
        localStorage.setItem(STORAGE_KEYS.activeGameMode, activeTimingMode);
      } catch (_) {}
    }
    if (typeof activeInputMode !== 'undefined' && typeof getInputMode === 'function') {
      activeInputMode = getInputMode(resolved);
      try {
        localStorage.setItem(STORAGE_KEYS.activeInputMode, activeInputMode);
      } catch (_) {}
    }
  }

  if (selectConfigId && typeof getConfigById === 'function') {
    const targetCfg = getConfigById(selectConfigId);
    if (targetCfg) {
      activeCategory = typeof getConfigCategory === 'function' ? getConfigCategory(targetCfg) : activeCategory;
      activeConfigId = targetCfg.id;
      leaderboardPage = 1;
      try {
        localStorage.setItem(STORAGE_KEYS.activeCategory, activeCategory);
        localStorage.setItem(STORAGE_KEYS.activeConfigId, activeConfigId);
      } catch (_) {}
      if (typeof syncActiveGameMode === 'function') syncActiveGameMode(targetCfg);
      if (typeof renderConfigsUI === 'function') renderConfigsUI();
      if (typeof renderLeaderboard === 'function') renderLeaderboard();
      if (typeof renderReview === 'function') renderReview();
      if (typeof refreshSingleConfigLeaderboard === 'function') refreshSingleConfigLeaderboard(targetCfg.id);
      if (typeof preloadStudyConfigInBackground === 'function') preloadStudyConfigInBackground(targetCfg.id);
    }
  } else {
    if (typeof syncActiveGameMode === 'function') syncActiveGameMode();
    if (typeof renderConfigsUI === 'function') renderConfigsUI();
    if (typeof renderLeaderboard === 'function') renderLeaderboard();
    if (typeof renderOverview === 'function') renderOverview();
  }

  if (typeof updateAllSwitcherRowsOverflow === 'function') {
    updateAllSwitcherRowsOverflow();
  }
  if (typeof window !== 'undefined' && window.location && window.location.search.includes('stats=')) {
    window.history.replaceState({}, '', window.location.pathname);
  }
}

function renderStatsPage() {
  const stView = getStatsEl('stats-view');
  if (!stView || !stView.classList.contains('active')) return;

  const stats = computeGlobalStats({ mode: statsPageMode, scope: statsPageScope });

  // Sync mode filter buttons
  const modeBtns = {
    all_modes: getStatsEl('stats-mode-all-modes-btn'),
    '1min': getStatsEl('stats-mode-1min-btn'),
    all: getStatsEl('stats-mode-all-btn'),
    '1min_type': getStatsEl('stats-mode-1min-type-btn'),
    all_type: getStatsEl('stats-mode-all-type-btn')
  };
  Object.entries(modeBtns).forEach(([key, btn]) => {
    if (!btn) return;
    const active = stats.modeFilter === key;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  // Sync scope filter buttons
  const scopeBtns = {
    all: getStatsEl('stats-scope-all-btn'),
    full: getStatsEl('stats-scope-full-btn'),
    mini: getStatsEl('stats-scope-mini-btn')
  };
  Object.entries(scopeBtns).forEach(([key, btn]) => {
    if (!btn) return;
    const active = stats.scopeFilter === key;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  // Banner & badges
  const subtitleEl = getStatsEl('stats-page-subtitle');
  const overviewBadgeEl = getStatsEl('stats-overview-badge');
  const modeLabelMap = {
    all_modes: 'All Modes',
    '1min': '⏱️ 1-Min',
    all: '🏁 60 Qs',
    '1min_type': '⌨️ 1-Min Typed',
    all_type: '⌨️ 60 Qs Typed'
  };
  if (overviewBadgeEl) {
    overviewBadgeEl.textContent = modeLabelMap[stats.modeFilter] || 'All Modes';
  }
  if (subtitleEl) {
    const syncSuffix = typeof lastFullSyncAt === 'number' && lastFullSyncAt > 0
      ? `Latest record ${formatStatsRelativeTime(stats.latestUpdatedAt)}`
      : 'Syncing global leaderboards…';
    subtitleEl.textContent = `${formatStatsNumber(stats.activeLeaderboards)} active leaderboards · ${formatStatsNumber(stats.uniquePlayers)} players · ${formatStatsNumber(stats.totalEntries)} entries · ${syncSuffix}`;
  }

  // KPI Grid
  const kpiGrid = getStatsEl('stats-kpi-grid');
  if (kpiGrid) {
    const boardPct = stats.totalAvailableLeaderboards > 0
      ? Math.round((stats.activeLeaderboards / stats.totalAvailableLeaderboards) * 100)
      : 0;
    const gamePct = stats.totalAvailableGames > 0
      ? Math.round((stats.uniqueGamesPlayed / stats.totalAvailableGames) * 100)
      : 0;
    const replayPct = stats.totalEntries > 0
      ? Math.round((stats.replayEntries / stats.totalEntries) * 100)
      : 0;
    const emptyBoards = Math.max(0, stats.totalAvailableLeaderboards - stats.activeLeaderboards);
    const customText = stats.customMathConfigs > 0
      ? ` · ${formatStatsNumber(stats.customMathConfigs)} custom Math`
      : '';

    const tiles = [
      {
        label: 'Leaderboards',
        value: formatStatsNumber(stats.activeLeaderboards),
        sub: `of ${formatStatsNumber(stats.totalAvailableLeaderboards)} (${boardPct}% · ${formatStatsNumber(emptyBoards)} empty)`,
        highlight: true
      },
      {
        label: 'Users',
        value: formatStatsNumber(stats.uniquePlayers),
        sub: `${formatStatsNumber(stats.activePlayers7d)} active 7d · ${formatStatsNumber(stats.activePlayers30d)} in 30d`,
        highlight: true
      },
      {
        label: 'Leaderboard Entries',
        value: formatStatsNumber(stats.totalEntries),
        sub: `${formatStatsNumber(stats.replayEntries)} replays (${replayPct}%) · ${formatStatsNumber(stats.flawlessEntries)} flawless`,
        highlight: true
      },
      {
        label: 'Games Played',
        value: `${formatStatsNumber(stats.uniqueGamesPlayed)} / ${formatStatsNumber(stats.totalAvailableGames)}`,
        sub: `${gamePct}% of games claimed${customText}`,
        highlight: false
      },
      {
        label: 'Best-Run Answers',
        value: formatStatsNumber(stats.totalAnswers),
        sub: `${stats.accuracyPct}% accuracy (${formatStatsNumber(stats.totalRight)}R / ${formatStatsNumber(stats.totalWrong)}W)`,
        highlight: false
      },
      {
        label: 'Best-Run Time',
        value: formatStatsTotalTime(stats.totalDurationMs),
        sub: `${formatStatsNumber(stats.recent24hEntries)} PBs in 24h · ${formatStatsNumber(stats.recent7dEntries)} in 7d`,
        highlight: false
      }
    ];

    kpiGrid.innerHTML = '';
    const frag = document.createDocumentFragment();
    tiles.forEach((tile) => {
      const card = document.createElement('div');
      card.className = 'stats-kpi-card' + (tile.highlight ? ' is-highlight' : '');

      const lbl = document.createElement('span');
      lbl.className = 'stats-kpi-label';
      lbl.textContent = tile.label;

      const val = document.createElement('span');
      val.className = 'stats-kpi-value';
      val.textContent = tile.value;

      const sub = document.createElement('span');
      sub.className = 'stats-kpi-sub';
      sub.textContent = tile.sub;

      card.append(lbl, val, sub);
      frag.appendChild(card);
    });
    kpiGrid.appendChild(frag);
  }

  // By Mode Card
  const modesCard = getStatsEl('stats-modes-card');
  const modesList = getStatsEl('stats-modes-list');
  const modesBadge = getStatsEl('stats-modes-badge');
  if (modesCard && modesList) {
    const showModes = stats.modeFilter === 'all_modes';
    modesCard.classList.toggle('hidden', !showModes);
    if (showModes) {
      const maxModeEntries = Math.max(1, ...stats.modeBreakdown.map((m) => m.entries));
      if (modesBadge) {
        modesBadge.textContent = `${stats.modeBreakdown.filter((m) => m.entries > 0).length}/4 active`;
      }
      modesList.innerHTML = '';
      const frag = document.createDocumentFragment();
      stats.modeBreakdown.forEach((m) => {
        const li = document.createElement('li');
        li.className = 'review-row stats-breakdown-row clickable';
        li.title = `Filter stats to ${m.label}`;
        li.addEventListener('click', () => {
          statsPageMode = m.key;
          renderStatsPage();
        });

        const top = document.createElement('div');
        top.className = 'stats-breakdown-top';

        const nameEl = document.createElement('span');
        nameEl.className = 'stats-breakdown-name';
        nameEl.textContent = m.label;

        const metaEl = document.createElement('span');
        metaEl.className = 'stats-breakdown-meta';
        metaEl.textContent = `${formatStatsNumber(m.activeBoards)}/${formatStatsNumber(m.availableBoards)} boards · ${formatStatsNumber(m.uniquePlayers)}p · ${formatStatsNumber(m.entries)} entries`;

        top.append(nameEl, metaEl);

        const barTrack = document.createElement('div');
        barTrack.className = 'stats-bar-track';
        const barFill = document.createElement('div');
        barFill.className = 'stats-bar-fill';
        const pct = m.entries > 0 ? Math.max(4, Math.round((m.entries / maxModeEntries) * 100)) : 0;
        barFill.style.width = `${pct}%`;
        barTrack.appendChild(barFill);

        li.append(top, barTrack);
        frag.appendChild(li);
      });
      modesList.appendChild(frag);
    }
  }

  // By Topic Card
  const topicsList = getStatsEl('stats-topics-list');
  const topicsBadge = getStatsEl('stats-topics-badge');
  if (topicsList) {
    const maxCatEntries = Math.max(1, ...stats.categoryBreakdown.map((c) => c.entries));
    if (topicsBadge) {
      topicsBadge.textContent = `${formatStatsNumber(stats.uniqueGamesPlayed)}/${formatStatsNumber(stats.totalAvailableGames)} games`;
    }
    topicsList.innerHTML = '';
    const frag = document.createDocumentFragment();
    stats.categoryBreakdown.forEach((c) => {
      const li = document.createElement('li');
      li.className = 'review-row stats-breakdown-row';

      const top = document.createElement('div');
      top.className = 'stats-breakdown-top';

      const nameEl = document.createElement('span');
      nameEl.className = 'stats-breakdown-name';
      nameEl.textContent = `${c.icon} ${c.label}`;

      const metaEl = document.createElement('span');
      metaEl.className = 'stats-breakdown-meta';
      metaEl.textContent = `${formatStatsNumber(c.activeGames)}/${formatStatsNumber(c.totalGames)} games · ${formatStatsNumber(c.activeBoards)} boards · ${formatStatsNumber(c.uniquePlayers)}p · ${formatStatsNumber(c.entries)} entries`;

      top.append(nameEl, metaEl);

      const barTrack = document.createElement('div');
      barTrack.className = 'stats-bar-track';
      const barFill = document.createElement('div');
      barFill.className = 'stats-bar-fill';
      const pct = c.entries > 0 ? Math.max(4, Math.round((c.entries / maxCatEntries) * 100)) : 0;
      barFill.style.width = `${pct}%`;
      barTrack.appendChild(barFill);

      li.append(top, barTrack);
      frag.appendChild(li);
    });
    topicsList.appendChild(frag);
  }

  // Recent Activity Card
  const activityBadge = getStatsEl('stats-activity-badge');
  const activityChart = getStatsEl('stats-activity-chart');
  const activityMeta = getStatsEl('stats-activity-meta');
  if (activityBadge) {
    activityBadge.textContent = `${formatStatsNumber(stats.recent30dEntries)} in 30d`;
  }
  if (activityChart) {
    renderStatsActivitySvg(activityChart, stats.weeklyBuckets);
  }
  if (activityMeta) {
    activityMeta.textContent = `Last 24h: ${formatStatsNumber(stats.recent24hEntries)} (${formatStatsNumber(stats.activePlayers24h)}p) · 7d: ${formatStatsNumber(stats.recent7dEntries)} (${formatStatsNumber(stats.activePlayers7d)}p) · 30d: ${formatStatsNumber(stats.recent30dEntries)} (${formatStatsNumber(stats.activePlayers30d)}p)`;
  }

  // Highlights Tabs & List
  const highlightTabBtns = {
    popular: getStatsEl('stats-tab-popular-btn'),
    players: getStatsEl('stats-tab-players-btn'),
    records: getStatsEl('stats-tab-records-btn'),
    latest: getStatsEl('stats-tab-latest-btn')
  };
  Object.entries(highlightTabBtns).forEach(([key, btn]) => {
    if (!btn) return;
    const active = statsHighlightTab === key;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  const highlightsList = getStatsEl('stats-highlights-list');
  const highlightsBadge = getStatsEl('stats-highlights-badge');
  if (highlightsList) {
    highlightsList.innerHTML = '';
    const frag = document.createDocumentFragment();

    const makeEmptyRow = (msg) => {
      const li = document.createElement('li');
      li.className = 'empty-row';
      li.textContent = msg;
      return li;
    };

    if (statsHighlightTab === 'popular') {
      if (highlightsBadge) highlightsBadge.textContent = `Top ${stats.popularGames.length}`;
      if (stats.popularGames.length === 0) {
        frag.appendChild(makeEmptyRow('No leaderboard entries yet.'));
      } else {
        stats.popularGames.forEach((g, idx) => {
          const li = document.createElement('li');
          li.className = 'review-row stats-highlight-row clickable';
          li.title = 'Tap to open this leaderboard';
          li.addEventListener('click', () => {
            const targetMode = statsPageMode === 'all_modes' ? g.primaryMode : statsPageMode;
            closeStatsPage(g.cfgId, targetMode);
          });

          const left = document.createElement('span');
          left.className = 'stats-hl-main';
          left.textContent = `#${idx + 1} ${g.label}`;

          const right = document.createElement('span');
          right.className = 'stats-hl-val';
          right.textContent = `${formatStatsNumber(g.uniquePlayers)}p · ${formatStatsNumber(g.entries)} entries`;

          li.append(left, right);
          frag.appendChild(li);
        });
      }
    } else if (statsHighlightTab === 'players') {
      if (highlightsBadge) highlightsBadge.textContent = `Top ${stats.topPlayers.length}`;
      if (stats.topPlayers.length === 0) {
        frag.appendChild(makeEmptyRow('No players ranked yet.'));
      } else {
        stats.topPlayers.forEach((p, idx) => {
          const li = document.createElement('li');
          li.className = 'review-row stats-highlight-row clickable';
          li.title = `Open ${p.username}'s profile`;
          li.addEventListener('click', () => {
            if (typeof openUserPage === 'function') {
              const targetMode = statsPageMode === 'all_modes' ? p.primaryMode : statsPageMode;
              openUserPage(p.userId, p.username, targetMode, statsPageScope);
            }
          });

          const left = document.createElement('span');
          left.className = 'stats-hl-main';
          left.textContent = `#${idx + 1} ${p.username}`;

          const right = document.createElement('span');
          right.className = 'stats-hl-val';
          right.textContent = `${p.crowns > 0 ? `🏆 ${p.crowns} · ` : ''}${formatStatsNumber(p.boards)} boards`;

          li.append(left, right);
          frag.appendChild(li);
        });
      }
    } else if (statsHighlightTab === 'records') {
      const recordRows = [];
      const fmtDur = (ms) => (typeof formatDurationMs === 'function' ? formatDurationMs(ms) : `${(ms / 1000).toFixed(1)}s`);
      if (stats.records.best1Min) {
        recordRows.push({
          title: '⏱️ Best 1-Min Score',
          rec: stats.records.best1Min,
          val: `${stats.records.best1Min.score} pts`
        });
      }
      if (stats.records.best1MinTyped) {
        recordRows.push({
          title: '⌨️ Best 1-Min Typed',
          rec: stats.records.best1MinTyped,
          val: `${stats.records.best1MinTyped.score} pts`
        });
      }
      if (stats.records.fastestAll) {
        recordRows.push({
          title: '🏁 Fastest 60 Qs',
          rec: stats.records.fastestAll,
          val: fmtDur(stats.records.fastestAll.durationMs)
        });
      }
      if (stats.records.fastestAllTyped) {
        recordRows.push({
          title: '⌨️ Fastest 60 Qs Typed',
          rec: stats.records.fastestAllTyped,
          val: fmtDur(stats.records.fastestAllTyped.durationMs)
        });
      }
      if (stats.records.bestFlawless1Min) {
        recordRows.push({
          title: '✨ Best Flawless (0W)',
          rec: stats.records.bestFlawless1Min,
          val: `${stats.records.bestFlawless1Min.score} pts`
        });
      }

      if (highlightsBadge) highlightsBadge.textContent = `${recordRows.length} records`;
      if (recordRows.length === 0) {
        frag.appendChild(makeEmptyRow('No records available for this filter.'));
      } else {
        recordRows.forEach(({ title, rec, val }) => {
          const li = document.createElement('li');
          li.className = 'review-row stats-highlight-row clickable';
          li.title = `Open ${rec.cfgLabel}`;
          li.addEventListener('click', () => closeStatsPage(rec.cfgId, rec.mode));

          const leftWrap = document.createElement('div');
          leftWrap.className = 'stats-hl-stack';

          const titleEl = document.createElement('span');
          titleEl.className = 'stats-hl-title';
          titleEl.textContent = title;

          const subEl = document.createElement('span');
          subEl.className = 'stats-hl-sub';
          subEl.textContent = `${rec.username} · ${rec.cfgLabel}`;

          leftWrap.append(titleEl, subEl);

          const right = document.createElement('span');
          right.className = 'stats-hl-val is-primary';
          right.textContent = val;

          li.append(leftWrap, right);
          frag.appendChild(li);
        });
      }
    } else {
      if (highlightsBadge) highlightsBadge.textContent = `Latest ${stats.latestEntries.length}`;
      if (stats.latestEntries.length === 0) {
        frag.appendChild(makeEmptyRow('No recent personal bests yet.'));
      } else {
        const fmtDur = (ms) => (typeof formatDurationMs === 'function' ? formatDurationMs(ms) : `${(ms / 1000).toFixed(1)}s`);
        stats.latestEntries.forEach((item) => {
          const li = document.createElement('li');
          li.className = 'review-row stats-highlight-row clickable';
          li.title = `Open ${item.cfgLabel} (${item.modeLabel})`;
          li.addEventListener('click', () => closeStatsPage(item.cfgId, item.mode));

          const leftWrap = document.createElement('div');
          leftWrap.className = 'stats-hl-stack';

          const titleEl = document.createElement('span');
          titleEl.className = 'stats-hl-title';
          titleEl.textContent = `${item.username} · ${item.cfgLabel}`;

          const subEl = document.createElement('span');
          subEl.className = 'stats-hl-sub';
          subEl.textContent = `${item.modeLabel} · ${formatStatsRelativeTime(item.updatedAt)}`;

          leftWrap.append(titleEl, subEl);

          const right = document.createElement('span');
          right.className = 'stats-hl-val';
          right.textContent = item.isAll ? fmtDur(item.durationMs) : `${item.score} pts`;

          li.append(leftWrap, right);
          frag.appendChild(li);
        });
      }
    }

    highlightsList.appendChild(frag);
  }
}
