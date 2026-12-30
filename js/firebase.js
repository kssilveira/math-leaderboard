// --- Firebase Realtime Database Sync, Protected Writes & Replay Fetching ---

function getFirebaseModeConfig(mode = activeGameMode) {
  const m = normalizeGameMode(mode);
  if (m === 'all_type') {
    return {
      mode: 'all_type',
      isAll: true,
      isTyped: true,
      boardRoot: 'typedTimeLeaderboards',
      replayRoot: 'typedTimeReplays',
      getBoardsMap: () => typedTimeLeaderboardsMap,
      setBoardsMap: (v) => {
        typedTimeLeaderboardsMap = v;
      },
      syncMap: typedTimeConfigSyncTimestamps,
      replayCache: typedTimeReplayCacheMap,
      isSupported: () => firebaseTypedTimeLeaderboardsSupported,
      markUnsupported: () => {
        firebaseTypedTimeLeaderboardsSupported = false;
      }
    };
  }
  if (m === '1min_type') {
    return {
      mode: '1min_type',
      isAll: false,
      isTyped: true,
      boardRoot: 'typedLeaderboards',
      replayRoot: 'typedReplays',
      getBoardsMap: () => typedLeaderboardsMap,
      setBoardsMap: (v) => {
        typedLeaderboardsMap = v;
      },
      syncMap: typedConfigSyncTimestamps,
      replayCache: typedReplayCacheMap,
      isSupported: () => firebaseTypedLeaderboardsSupported,
      markUnsupported: () => {
        firebaseTypedLeaderboardsSupported = false;
      }
    };
  }
  if (m === 'all') {
    return {
      mode: 'all',
      isAll: true,
      isTyped: false,
      boardRoot: 'timeLeaderboards',
      replayRoot: 'timeReplays',
      getBoardsMap: () => timeLeaderboardsMap,
      setBoardsMap: (v) => {
        timeLeaderboardsMap = v;
      },
      syncMap: timeConfigSyncTimestamps,
      replayCache: timeReplayCacheMap,
      isSupported: () => firebaseTimeLeaderboardsSupported,
      markUnsupported: () => {
        firebaseTimeLeaderboardsSupported = false;
      }
    };
  }
  return {
    mode: '1min',
    isAll: false,
    isTyped: false,
    boardRoot: 'leaderboards',
    replayRoot: 'replays',
    getBoardsMap: () => leaderboardsMap,
    setBoardsMap: (v) => {
      leaderboardsMap = v;
    },
    syncMap: configSyncTimestamps,
    replayCache: replayCacheMap,
    isSupported: () => true,
    markUnsupported: () => {}
  };
}

async function refreshSingleConfigLeaderboard(configId, force = false, mode = activeGameMode) {
  if (!configId) return;
  const mc = getFirebaseModeConfig(mode);
  if (!mc.isSupported()) return;
  if (typeof isTypedMode === 'function' && isTypedMode(mc.mode) && typeof isTypedEligibleConfig === 'function') {
    const targetCfg = typeof getConfigById === 'function' ? getConfigById(configId) : null;
    if (targetCfg && !isTypedEligibleConfig(targetCfg)) return;
  }
  const lastAt = Math.max(lastFullSyncAt, mc.syncMap.get(configId) || 0);
  if (!force && Date.now() - lastAt < CONFIG_REFRESH_TTL_MS) return;

  const targetMap = mc.getBoardsMap();

  try {
    const res = await fetch(`${FIREBASE_DB_URL}/${mc.boardRoot}/${encodeURIComponent(configId)}.json`);
    if (res && (res.status === 401 || res.status === 403) && mc.mode !== '1min') {
      mc.markUnsupported();
      return;
    }
    if (!res.ok) return;
    const boardData = await res.json();
    mc.syncMap.set(configId, Date.now());
    if (boardData && typeof boardData === 'object') {
      targetMap[configId] = boardData;
    } else {
      delete targetMap[configId];
    }
    invalidateRankedLeaderboardCache(configId, mc.mode);
    if (activeConfigId === configId && normalizeGameMode(activeGameMode) === mc.mode) {
      sortConfigsByLeaderboardSize();
      renderConfigsUI();
      renderLeaderboard();
    }
  } catch (_) {}
}

function isPlausibleLeaderboardSession(score, sessionData) {
  if (typeof score !== 'number' || score <= 0 || score > MAX_VALID_SCORE) return false;
  if (!sessionData) return true;
  const qs = Array.isArray(sessionData.questions)
    ? sessionData.questions
    : (Array.isArray(sessionData.q) ? sessionData.q : []);
  if (qs.length > 240) return false;
  if (qs.length >= 5) {
    const totalMs = qs.reduce((sum, item) => {
      const dur = Array.isArray(item) ? Number(item[4]) : Number(item && item.durationMs);
      return sum + (dur || 0);
    }, 0);
    if (totalMs / qs.length < MIN_AVG_QUESTION_MS) return false;
  }
  return true;
}

function isBetterTimeAttackResult(candDurationMs, candWrong, existingEntry) {
  if (typeof candDurationMs !== 'number' || candDurationMs <= 0) return false;
  if (!existingEntry || typeof existingEntry.durationMs !== 'number' || existingEntry.durationMs <= 0) {
    return true;
  }
  if (candDurationMs < existingEntry.durationMs) return true;
  if (candDurationMs === existingEntry.durationMs) {
    const nextWrong = typeof candWrong === 'number' && !Number.isNaN(candWrong) ? candWrong : 0;
    const prevWrong = typeof existingEntry.wrong === 'number' && !Number.isNaN(existingEntry.wrong)
      ? existingEntry.wrong
      : Infinity;
    return nextWrong < prevWrong;
  }
  return false;
}

function isPlausibleTimeSession(durationMs, sessionData) {
  const maxDurationMs = typeof ALL_MODE_MAX_DURATION_MS === 'number' ? ALL_MODE_MAX_DURATION_MS : 1800000;
  const expectedTarget = typeof ALL_MODE_MAX_QUESTIONS === 'number' ? ALL_MODE_MAX_QUESTIONS : 60;
  const minAvgMs = typeof MIN_AVG_QUESTION_MS === 'number' ? MIN_AVG_QUESTION_MS : 250;
  const wrongPenaltyMs = typeof ALL_MODE_WRONG_PENALTY_MS === 'number' ? ALL_MODE_WRONG_PENALTY_MS : 3000;
  if (typeof durationMs !== 'number' || durationMs < expectedTarget * minAvgMs || durationMs > maxDurationMs) {
    return false;
  }
  if (!sessionData) return true;
  if (sessionData.completedAll === false) return false;
  const targetCount = Number(sessionData.targetCount || sessionData.right || 0);
  if (targetCount !== expectedTarget) return false;
  if (typeof sessionData.right === 'number' && sessionData.right !== targetCount) return false;
  const wrong = typeof sessionData.wrong === 'number' ? sessionData.wrong : 0;
  if (wrong < 0 || wrong > 500) return false;
  const perWrongMinMs = isTypedMode(sessionData.mode) ? wrongPenaltyMs : (minAvgMs + wrongPenaltyMs);
  const minExpectedDurationMs = targetCount * minAvgMs + wrong * perWrongMinMs;
  if (durationMs < minExpectedDurationMs) return false;
  const qs = Array.isArray(sessionData.questions)
    ? sessionData.questions
    : (Array.isArray(sessionData.q) ? sessionData.q : []);
  if (qs.length > 600) return false;
  if (qs.length >= 5) {
    const totalMs = qs.reduce((sum, item) => {
      const dur = Array.isArray(item) ? Number(item[4]) : Number(item && item.durationMs);
      return sum + (dur || 0);
    }, 0);
    if (totalMs / qs.length < minAvgMs) return false;
  }
  return true;
}

async function ensureConfigPublishedInFirebase(configId) {
  const cfg = getConfigById(configId);
  if (!cfg || isQuizConfig(cfg) || knownCloudConfigIds.has(cfg.id)) return;
  const mathPayload = {
    id: cfg.id,
    ops: cfg.ops,
    min1: cfg.min1,
    max1: cfg.max1,
    min2: cfg.min2,
    max2: cfg.max2,
    min3: cfg.min3,
    max3: cfg.max3
  };
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/configs/${encodeURIComponent(cfg.id)}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mathPayload)
    });
    if (res && res.ok) {
      knownCloudConfigIds.add(cfg.id);
    }
  } catch (_) {}
}

async function syncFromFirebase() {
  try {
    const initialParams = new URLSearchParams(window.location.search);
    const urlReplayParam = initialParams.get('replay');
    const urlUserParam = initialParams.get('user');
    const urlConfigParam = initialParams.get('config');
    const urlStatsParam = initialParams.get('stats');
    const hasUrlStats = Boolean(urlStatsParam && urlStatsParam !== '0' && urlStatsParam !== 'false');

    if (
      urlReplayParam &&
      !urlUserParam &&
      (!urlConfigParam || getConfigById(resolveConfigIdAlias(urlConfigParam)))
    ) {
      checkUrlReplayOnLoad();
    }

    const configsPromise = fetch(`${FIREBASE_DB_URL}/configs.json`);
    const leaderboardsPromise = fetch(`${FIREBASE_DB_URL}/leaderboards.json`);
    const timeLeaderboardsPromise = fetch(`${FIREBASE_DB_URL}/timeLeaderboards.json`).catch(() => null);
    const typedLeaderboardsPromise = fetch(`${FIREBASE_DB_URL}/typedLeaderboards.json`).catch(() => null);
    const typedTimeLeaderboardsPromise = fetch(`${FIREBASE_DB_URL}/typedTimeLeaderboards.json`).catch(() => null);
    let fullSyncApplied = false;

    if (!urlUserParam && !urlReplayParam && !hasUrlStats && activeConfigId) {
      const initialConfigId = activeConfigId;
      const initialMc = getFirebaseModeConfig(activeGameMode);
      if (initialMc.isSupported()) {
        fetch(`${FIREBASE_DB_URL}/${initialMc.boardRoot}/${encodeURIComponent(initialConfigId)}.json`)
          .then((res) => (res && res.ok ? res.json() : null))
          .then((boardData) => {
            if (fullSyncApplied || !boardData || typeof boardData !== 'object') return;
            initialMc.getBoardsMap()[initialConfigId] = boardData;
            invalidateRankedLeaderboardCache(initialConfigId, initialMc.mode);
            initialMc.syncMap.set(initialConfigId, Date.now());
            if (activeConfigId === initialConfigId && normalizeGameMode(activeGameMode) === initialMc.mode && !isPlaying && !isReplaying) {
              renderLeaderboard({ skipOverview: true });
            }
          })
          .catch(() => {});
      }
    }

    const [configsRes, leaderboardsRes, timeLeaderboardsRes, typedLeaderboardsRes, typedTimeLeaderboardsRes] = await Promise.all([
      configsPromise,
      leaderboardsPromise,
      timeLeaderboardsPromise,
      typedLeaderboardsPromise,
      typedTimeLeaderboardsPromise
    ]);

    const cloudConfigs = configsRes.ok ? await configsRes.json() : null;
    const cloudLeaderboards = leaderboardsRes.ok ? await leaderboardsRes.json() : null;
    if (timeLeaderboardsRes && (timeLeaderboardsRes.status === 401 || timeLeaderboardsRes.status === 403)) {
      firebaseTimeLeaderboardsSupported = false;
    }
    const cloudTimeLeaderboards = timeLeaderboardsRes && timeLeaderboardsRes.ok
      ? await timeLeaderboardsRes.json()
      : null;
    if (typedLeaderboardsRes && (typedLeaderboardsRes.status === 401 || typedLeaderboardsRes.status === 403)) {
      firebaseTypedLeaderboardsSupported = false;
    }
    const cloudTypedLeaderboards = typedLeaderboardsRes && typedLeaderboardsRes.ok
      ? await typedLeaderboardsRes.json()
      : null;
    if (typedTimeLeaderboardsRes && (typedTimeLeaderboardsRes.status === 401 || typedTimeLeaderboardsRes.status === 403)) {
      firebaseTypedTimeLeaderboardsSupported = false;
    }
    const cloudTypedTimeLeaderboards = typedTimeLeaderboardsRes && typedTimeLeaderboardsRes.ok
      ? await typedTimeLeaderboardsRes.json()
      : null;

    const INVALID_BOARD_SUFFIX_RE = /(?:__type|__all|__all_type)$/;
    const mergeScoreBoards = (cloudBoards, localBoards, localUserIds) => {
      const merged = {};
      if (cloudBoards && typeof cloudBoards === 'object') {
        Object.entries(cloudBoards).forEach(([rawCfgId, boardObj]) => {
          if (!boardObj || typeof boardObj !== 'object') return;
          if (INVALID_BOARD_SUFFIX_RE.test(rawCfgId)) return;
          const cfgId = resolveConfigIdAlias(rawCfgId);
          if (INVALID_BOARD_SUFFIX_RE.test(cfgId)) return;
          if (!merged[cfgId]) merged[cfgId] = {};
          const targetBoard = merged[cfgId];
          Object.entries(boardObj).forEach(([uId, entry]) => {
            if (!entry || typeof entry !== 'object') return;
            const existing = targetBoard[uId];
            if (
              !existing ||
              (typeof entry.score === 'number' &&
                (typeof existing.score !== 'number' ||
                  entry.score > existing.score ||
                  (entry.score === existing.score && (entry.updatedAt || Infinity) < (existing.updatedAt || Infinity))))
            ) {
              targetBoard[uId] = entry;
            }
          });
        });
      }
      Object.entries(localBoards || {}).forEach(([cfgId, boardObj]) => {
        if (!boardObj || typeof boardObj !== 'object') return;
        if (INVALID_BOARD_SUFFIX_RE.test(cfgId)) return;
        Object.entries(boardObj).forEach(([uId, entry]) => {
          if (!localUserIds.has(uId) || !entry || typeof entry.score !== 'number') return;
          if (!merged[cfgId]) merged[cfgId] = {};
          const existing = merged[cfgId][uId];
          if (!existing || typeof existing.score !== 'number' || entry.score > existing.score) {
            merged[cfgId][uId] = entry;
          }
        });
      });
      return merged;
    };

    const mergeTimeBoards = (cloudBoards, localBoards, localUserIds) => {
      const merged = {};
      if (cloudBoards && typeof cloudBoards === 'object') {
        Object.entries(cloudBoards).forEach(([rawCfgId, boardObj]) => {
          if (!boardObj || typeof boardObj !== 'object') return;
          if (INVALID_BOARD_SUFFIX_RE.test(rawCfgId)) return;
          const cfgId = resolveConfigIdAlias(rawCfgId);
          if (INVALID_BOARD_SUFFIX_RE.test(cfgId)) return;
          if (!merged[cfgId]) merged[cfgId] = {};
          const targetBoard = merged[cfgId];
          Object.entries(boardObj).forEach(([uId, entry]) => {
            if (!entry || typeof entry !== 'object' || typeof entry.durationMs !== 'number' || entry.durationMs <= 0) {
              return;
            }
            const existing = targetBoard[uId];
            if (
              !existing ||
              entry.durationMs < existing.durationMs ||
              (entry.durationMs === existing.durationMs &&
                ((entry.wrong || 0) < (existing.wrong || 0) ||
                  ((entry.wrong || 0) === (existing.wrong || 0) &&
                    (entry.updatedAt || Infinity) < (existing.updatedAt || Infinity))))
            ) {
              targetBoard[uId] = entry;
            }
          });
        });
      }
      Object.entries(localBoards || {}).forEach(([cfgId, boardObj]) => {
        if (!boardObj || typeof boardObj !== 'object') return;
        if (INVALID_BOARD_SUFFIX_RE.test(cfgId)) return;
        Object.entries(boardObj).forEach(([uId, entry]) => {
          if (!localUserIds.has(uId) || !entry || typeof entry.durationMs !== 'number' || entry.durationMs <= 0) return;
          if (!merged[cfgId]) merged[cfgId] = {};
          const existing = merged[cfgId][uId];
          if (!existing || isBetterTimeAttackResult(entry.durationMs, entry.wrong || 0, existing)) {
            merged[cfgId][uId] = entry;
          }
        });
      });
      return merged;
    };

    const localUserIds = new Set(users.map((u) => u && u.userId).filter(Boolean));
    const mergedLeaderboards = mergeScoreBoards(cloudLeaderboards, leaderboardsMap, localUserIds);
    const mergedTimeLeaderboards = mergeTimeBoards(cloudTimeLeaderboards, timeLeaderboardsMap, localUserIds);
    const mergedTypedLeaderboards = mergeScoreBoards(cloudTypedLeaderboards, typedLeaderboardsMap, localUserIds);
    const mergedTypedTimeLeaderboards = mergeTimeBoards(cloudTypedTimeLeaderboards, typedTimeLeaderboardsMap, localUserIds);

    fullSyncApplied = true;
    leaderboardsMap = mergedLeaderboards;
    timeLeaderboardsMap = mergedTimeLeaderboards;
    typedLeaderboardsMap = mergedTypedLeaderboards;
    typedTimeLeaderboardsMap = mergedTypedTimeLeaderboards;
    invalidateRankedLeaderboardCache();
    lastFullSyncAt = Date.now();
    configSyncTimestamps.clear();
    timeConfigSyncTimestamps.clear();
    typedConfigSyncTimestamps.clear();
    typedTimeConfigSyncTimestamps.clear();

    const defaultCfg = createDefaultConfig();
    const byId = new Map();
    byId.set(defaultCfg.id, defaultCfg);

    getBuiltinQuizConfigs().forEach((qCfg) => {
      byId.set(qCfg.id, qCfg);
    });

    const normalizeCfgObj = (c) => {
      if (!c || !Array.isArray(c.ops)) return null;
      const normalized = {
        category: 'math',
        type: 'math',
        ops: ALL_OPS.filter(op => c.ops.includes(op)),
        min1: clampConfigBound(c.min1),
        max1: clampConfigBound(c.max1),
        min2: clampConfigBound(c.min2),
        max2: clampConfigBound(c.max2),
        min3: clampConfigBound(c.min3),
        max3: clampConfigBound(c.max3)
      };
      if (getValidSamplers(normalized).length === 0) return null;
      normalized.id = getConfigId(normalized);
      return normalized;
    };

    getLocalConfigs().forEach((c) => {
      const norm = normalizeCfgObj(c);
      if (norm) byId.set(norm.id, norm);
    });

    if (cloudConfigs && typeof cloudConfigs === 'object') {
      Object.entries(cloudConfigs).forEach(([key, c]) => {
        knownCloudConfigIds.add(key);
        const normalized = normalizeCfgObj(c);
        if (normalized) {
          knownCloudConfigIds.add(normalized.id);
          byId.set(normalized.id, normalized);

          // Publish under canonical key if not already present (Firebase rules disallow DELETE/overwrite on /configs)
          if (key !== normalized.id && !cloudConfigs[normalized.id]) {
            fetch(`${FIREBASE_DB_URL}/configs/${encodeURIComponent(normalized.id)}.json`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                id: normalized.id,
                ops: normalized.ops,
                min1: normalized.min1,
                max1: normalized.max1,
                min2: normalized.min2,
                max2: normalized.max2,
                min3: normalized.min3,
                max3: normalized.max3
              })
            }).catch(() => {});
          }
        }
      });
    }

    // Ensure the default config always exists in Firebase under its canonical key
    if (!cloudConfigs || !cloudConfigs[defaultCfg.id]) {
      ensureConfigPublishedInFirebase(defaultCfg.id);
    }

    configs = Array.from(byId.values());
    rebuildConfigsIndex();
    sortConfigsByLeaderboardSize();

    const activeUrlConfigParam = !hasHandledInitialUrlReplay ? urlConfigParam : null;
    const savedConfigId = resolveConfigIdAlias(
      activeUrlConfigParam ||
      localStorage.getItem(STORAGE_KEYS.activeConfigId) ||
      (isPlaying || replaySessionData ? activeConfigId : '')
    );
    const localIds = new Set(getLocalConfigs().map(c => c.id));
    let mathCount = 0;
    configs = configs.filter((c) => {
      if (isQuizConfig(c)) return true;
      const keep =
        c.id === defaultCfg.id ||
        c.id === savedConfigId ||
        localIds.has(c.id) ||
        ((getLeaderboardSize(c.id, '1min') > 0 || getLeaderboardSize(c.id, 'all') > 0) && mathCount < MAX_GLOBAL_CONFIGS);
      if (keep) mathCount += 1;
      return keep;
    });
    sortConfigsByLeaderboardSize();
    rebuildConfigsIndex();

    const activeCfg = (isPlaying || isReplaying)
      ? (configs.find(c => c.id === activeConfigId) || configs[0])
      : (configs.find(c => c.id === savedConfigId) || configs.find(c => !isMiniConfig(c)) || configs[0]);
    activeConfigId = activeCfg.id;
    activeCategory = getConfigCategory(activeCfg);
    if (typeof syncActiveGameMode === 'function') {
      syncActiveGameMode(activeCfg);
    }

    if (!isPlaying && !isReplaying) {
      localStorage.setItem(STORAGE_KEYS.activeConfigId, activeConfigId);
      localStorage.setItem(STORAGE_KEYS.activeCategory, activeCategory);
      renderConfigsUI();
      renderLeaderboard();
      renderReview();
      preloadStudyConfigInBackground(activeConfigId);
    }
    checkUrlReplayOnLoad();
    if (typeof renderStatsPage === 'function' && typeof statsView !== 'undefined' && statsView && statsView.classList.contains('active')) {
      renderStatsPage();
    }

    backfillLocalBestToLeaderboard()
      .then((didBackfill) => {
        if (!didBackfill) return;
        sortConfigsByLeaderboardSize();
        rebuildConfigsIndex();
        if (!isPlaying && !isReplaying) {
          renderConfigsUI();
          renderLeaderboard();
        }
        if (typeof renderStatsPage === 'function' && typeof statsView !== 'undefined' && statsView && statsView.classList.contains('active')) {
          renderStatsPage();
        }
      })
      .catch(() => {});
  } catch (err) {
    console.error('Failed to sync with Firebase:', err);
    if (typeof hasHandledInitialUrlReplay !== 'undefined' && !hasHandledInitialUrlReplay && typeof checkUrlReplayOnLoad === 'function') {
      checkUrlReplayOnLoad();
    }
  }
}

function markUserClaimed(uId) {
  if (!uId) return;
  claimedUserIds.add(uId);
  try {
    sessionStorage.setItem('math_claimed_users_v1', JSON.stringify(Array.from(claimedUserIds)));
  } catch (_) {}
}

function entryHasReplay(entry) {
  return Boolean(
    entry &&
    (entry.hasReplay ||
      (Array.isArray(entry.questions) && entry.questions.length > 0) ||
      (Array.isArray(entry.q) && entry.q.length > 0))
  );
}

async function writeProtectedLeaderboardEntry(cfgId, uId, slimRecord, normalizedQuestions = null, mode = '1min') {
  const mc = getFirebaseModeConfig(mode);
  if (!mc.isSupported()) {
    return { ok: false, mode: 'split', record: slimRecord };
  }
  const token = getUserSecret(uId);
  const compactQ = Array.isArray(normalizedQuestions) && normalizedQuestions.length > 0
    ? encodeCompactQuestionsList(normalizedQuestions, cfgId)
    : [];
  const recordToWrite = { ...slimRecord };
  delete recordToWrite.questions;
  delete recordToWrite.q;
  if (compactQ.length > 0) {
    recordToWrite.hasReplay = true;
    mc.replayCache.set(`${cfgId}__${uId}`, compactQ);
  }

  if (mc.isTyped || (compactQ.length > 0 && firebaseReplaysPathSupported)) {
    const splitPayload = {
      [`userSecrets/${uId}`]: {
        token,
        proof: `${token}_${recordToWrite.updatedAt}`
      },
      [`${mc.boardRoot}/${cfgId}/${uId}`]: recordToWrite
    };
    if (compactQ.length > 0) {
      splitPayload[`${mc.replayRoot}/${cfgId}/${uId}`] = {
        updatedAt: recordToWrite.updatedAt,
        q: compactQ
      };
    }
    try {
      const res = await fetch(`${FIREBASE_DB_URL}/.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(splitPayload)
      });
      if (res && res.ok) {
        markUserClaimed(uId);
        return { ok: true, mode: 'split', record: recordToWrite };
      }
      if (res && (res.status === 401 || res.status === 403)) {
        if (mc.isTyped) {
          mc.markUnsupported();
          return { ok: false, mode: 'split', record: recordToWrite };
        }
        firebaseReplaysPathSupported = false;
      } else {
        return { ok: false, mode: 'split', record: recordToWrite };
      }
    } catch (_) {
      return { ok: false, mode: 'split', record: recordToWrite };
    }
  }

  const fallbackRecord = compactQ.length > 0
    ? { ...recordToWrite, questions: normalizedQuestions }
    : recordToWrite;
  const fallbackPayload = {
    [`userSecrets/${uId}`]: {
      token,
      proof: `${token}_${fallbackRecord.updatedAt}`
    },
    [`${mc.boardRoot}/${cfgId}/${uId}`]: fallbackRecord
  };
  try {
    const res = await fetch(`${FIREBASE_DB_URL}/.json`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fallbackPayload)
    });
    if (res && res.ok) {
      markUserClaimed(uId);
      return { ok: true, mode: 'inline', record: fallbackRecord };
    }
  } catch (_) {}
  return { ok: false, mode: 'inline', record: fallbackRecord };
}

async function writeProtectedTimeLeaderboardEntry(cfgId, uId, slimRecord, normalizedQuestions = null, mode = 'all') {
  const mc = getFirebaseModeConfig(mode);
  if (!mc.isSupported()) {
    return { ok: false, mode: 'split', record: slimRecord };
  }
  const token = getUserSecret(uId);
  const compactQ = Array.isArray(normalizedQuestions) && normalizedQuestions.length > 0
    ? encodeCompactQuestionsList(normalizedQuestions, cfgId)
    : [];
  const recordToWrite = { ...slimRecord };
  delete recordToWrite.questions;
  delete recordToWrite.q;
  if (compactQ.length > 0) {
    recordToWrite.hasReplay = true;
    mc.replayCache.set(`${cfgId}__${uId}`, compactQ);
  }

  const splitPayload = {
    [`userSecrets/${uId}`]: {
      token,
      proof: `${token}_${recordToWrite.updatedAt}`
    },
    [`${mc.boardRoot}/${cfgId}/${uId}`]: recordToWrite
  };
  if (compactQ.length > 0) {
    splitPayload[`${mc.replayRoot}/${cfgId}/${uId}`] = {
      updatedAt: recordToWrite.updatedAt,
      q: compactQ
    };
  }

  try {
    const res = await fetch(`${FIREBASE_DB_URL}/.json`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(splitPayload)
    });
    if (res && res.ok) {
      markUserClaimed(uId);
      return { ok: true, mode: 'split', record: recordToWrite };
    }
    if (res && (res.status === 401 || res.status === 403)) {
      mc.markUnsupported();
    }
  } catch (_) {}
  return { ok: false, mode: 'split', record: recordToWrite };
}

async function claimLocalUsersInFirebase() {
  const unclaimed = users.filter(u => u && u.userId && !claimedUserIds.has(u.userId));
  if (unclaimed.length === 0) return;
  await Promise.all(
    unclaimed.map(async (u) => {
      const token = getUserSecret(u.userId);
      try {
        const res = await fetch(`${FIREBASE_DB_URL}/userSecrets/${encodeURIComponent(u.userId)}.json`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token,
            proof: `${token}_claim_${Date.now()}`
          })
        });
        if (res && res.ok) {
          markUserClaimed(u.userId);
        }
      } catch (_) {}
    })
  );
}

async function backfillLocalBestToLeaderboard() {
  if (hasRunInitialBackfill) return false;
  hasRunInitialBackfill = true;

  await claimLocalUsersInFirebase();
  if (typeof waitForPersistentStorage === 'function') {
    await waitForPersistentStorage();
  }
  const historyMap = getGameHistoryMap();
  const uploadsByUser = new Map();

  Object.keys(historyMap).forEach((compKey) => {
    const parsed = typeof parseHistoryBucketKey === 'function' ? parseHistoryBucketKey(compKey) : null;
    if (!parsed) return;
    const { uId, cfgId, mode } = parsed;
    const mc = getFirebaseModeConfig(mode);
    if (!mc.isSupported()) return;
    const boardsMap = mc.getBoardsMap();

    if (mc.isAll) {
      const bestLocal = getBestLocalSession(uId, cfgId, mc.mode);
      if (!bestLocal || !isPlausibleTimeSession(bestLocal.durationMs, bestLocal)) return;

      const existing = boardsMap[cfgId] && boardsMap[cfgId][uId];
      const hasExisting = existing && typeof existing.durationMs === 'number' && existing.durationMs > 0;
      const existingHasReplay = hasExisting && entryHasReplay(existing);
      const localHasQuestions = sessionHasQuestions(bestLocal);
      const isBetterLocal = isBetterTimeAttackResult(bestLocal.durationMs, bestLocal.wrong || 0, existing);

      const needsUpload =
        !hasExisting ||
        isBetterLocal ||
        (!existingHasReplay && localHasQuestions);

      if (!needsUpload) return;

      const userObj = users.find(u => u.userId === uId);
      const resolvedUsername = (userObj && userObj.username) || (existing && existing.username) || username || 'Player';
      const useLocalStats = !hasExisting || isBetterLocal;
      const bestDurationMs = hasExisting ? Math.min(existing.durationMs, bestLocal.durationMs) : bestLocal.durationMs;
      const targetCount = useLocalStats
        ? (bestLocal.targetCount || bestLocal.right || 0)
        : (existing.targetCount || existing.right || 0);
      const rawQuestions = localHasQuestions ? getSessionQuestions(bestLocal, cfgId) : [];
      const normalizedQuestions = rawQuestions.map(q => normalizeQuestionRecord(q, cfgId));
      const baseUpdatedAt = hasExisting
        ? Math.max((existing.updatedAt || 0) + 1, bestLocal.playedAt || Date.now())
        : (bestLocal.playedAt || Date.now());

      const slimRecord = {
        userId: uId,
        username: resolvedUsername,
        durationMs: bestDurationMs,
        right: useLocalStats ? (bestLocal.right || targetCount) : (existing.right || targetCount),
        wrong: useLocalStats ? (bestLocal.wrong || 0) : (existing.wrong || 0),
        targetCount,
        updatedAt: baseUpdatedAt
      };
      if (normalizedQuestions.length > 0) {
        slimRecord.hasReplay = true;
      }

      if (!boardsMap[cfgId]) {
        boardsMap[cfgId] = {};
      }
      boardsMap[cfgId][uId] = slimRecord;
      invalidateRankedLeaderboardCache(cfgId, mc.mode);

      if (!uploadsByUser.has(uId)) {
        uploadsByUser.set(uId, []);
      }
      uploadsByUser.get(uId).push(async () => {
        await ensureConfigPublishedInFirebase(cfgId);
        const res = await writeProtectedTimeLeaderboardEntry(cfgId, uId, slimRecord, normalizedQuestions, mc.mode);
        if (res && res.ok && res.record) {
          boardsMap[cfgId][uId] = res.record;
          invalidateRankedLeaderboardCache(cfgId, mc.mode);
        }
      });
      return;
    }

    const bestLocal = getBestLocalSession(uId, cfgId, mc.mode);
    if (!bestLocal || !isPlausibleLeaderboardSession(bestLocal.score, bestLocal)) return;

    const existing = boardsMap[cfgId] && boardsMap[cfgId][uId];
    const hasExisting = existing && typeof existing.score === 'number';
    const existingHasReplay = hasExisting && entryHasReplay(existing);
    const localHasQuestions = sessionHasQuestions(bestLocal);

    const needsUpload =
      !hasExisting ||
      bestLocal.score > existing.score ||
      (!existingHasReplay && localHasQuestions);

    if (!needsUpload) return;

    const userObj = users.find(u => u.userId === uId);
    const resolvedUsername = (userObj && userObj.username) || (existing && existing.username) || username || 'Player';
    const bestScore = hasExisting ? Math.max(existing.score, bestLocal.score) : bestLocal.score;
    const rawQuestions = localHasQuestions ? getSessionQuestions(bestLocal, cfgId) : [];
    const normalizedQuestions = rawQuestions.map(q => normalizeQuestionRecord(q, cfgId));
    const baseUpdatedAt = (hasExisting && bestLocal.score <= existing.score && existing.updatedAt)
      ? existing.updatedAt + 1
      : (bestLocal.playedAt || Date.now());

    const slimRecord = {
      userId: uId,
      username: resolvedUsername,
      score: bestScore,
      right: typeof bestLocal.right === 'number' ? bestLocal.right : 0,
      wrong: typeof bestLocal.wrong === 'number' ? bestLocal.wrong : 0,
      durationMs: typeof bestLocal.durationMs === 'number' ? bestLocal.durationMs : GAME_DURATION_SECONDS * 1000,
      updatedAt: baseUpdatedAt
    };
    if (normalizedQuestions.length > 0) {
      slimRecord.hasReplay = true;
    }

    if (!boardsMap[cfgId]) {
      boardsMap[cfgId] = {};
    }
    boardsMap[cfgId][uId] = slimRecord;
    invalidateRankedLeaderboardCache(cfgId, mc.mode);

    if (!uploadsByUser.has(uId)) {
      uploadsByUser.set(uId, []);
    }
    uploadsByUser.get(uId).push(async () => {
      await ensureConfigPublishedInFirebase(cfgId);
      const res = await writeProtectedLeaderboardEntry(cfgId, uId, slimRecord, normalizedQuestions, mc.mode);
      if (res && res.record) {
        boardsMap[cfgId][uId] = res.record;
        invalidateRankedLeaderboardCache(cfgId, mc.mode);
      }
    });
  });

  if (uploadsByUser.size === 0) return false;
  await Promise.all(
    Array.from(uploadsByUser.values()).map(async (userTasks) => {
      for (const runUpload of userTasks) {
        await runUpload();
      }
    })
  );
  return true;
}

async function submitScoreToLeaderboard(score, sessionData, mode = activeGameMode) {
  if (!isPlausibleLeaderboardSession(score, sessionData)) {
    return;
  }
  const mc = getFirebaseModeConfig(mode);
  const boardsMap = mc.getBoardsMap();
  const configId = activeConfigId;
  const cachedEntry = boardsMap[configId] && boardsMap[configId][userId];
  const cachedHasReplay = cachedEntry && entryHasReplay(cachedEntry);

  // Fast path: score didn't beat cached best and replay is already stored remotely
  if (
    cachedEntry &&
    typeof cachedEntry.score === 'number' &&
    score <= cachedEntry.score &&
    cachedHasReplay
  ) {
    lastResult.classList.remove('new-high-score');
    lastScoreLabel.textContent = 'Last Score';
    refreshSingleConfigLeaderboard(configId, true, mc.mode);
    return;
  }

  // Optimistic local update for immediate UI feedback
  const sessionQuestions = getSessionQuestions(sessionData, configId);
  const isOptimisticHigh = !cachedEntry || typeof cachedEntry.score !== 'number' || score > cachedEntry.score;
  const optimisticQuestions = sessionQuestions.map(q => normalizeQuestionRecord(q, configId));
  if (isOptimisticHigh || !cachedHasReplay) {
    const optimisticRecord = {
      userId,
      username,
      score: isOptimisticHigh ? score : cachedEntry.score,
      right: isOptimisticHigh ? rightCount : (cachedEntry.right ?? rightCount),
      wrong: isOptimisticHigh ? wrongCount : (cachedEntry.wrong ?? wrongCount),
      durationMs: isOptimisticHigh
        ? (sessionData && typeof sessionData.durationMs === 'number' ? sessionData.durationMs : GAME_DURATION_SECONDS * 1000)
        : (cachedEntry.durationMs || GAME_DURATION_SECONDS * 1000),
      updatedAt: Date.now()
    };
    if (optimisticQuestions.length > 0) {
      optimisticRecord.hasReplay = true;
      mc.replayCache.set(`${configId}__${userId}`, encodeCompactQuestionsList(optimisticQuestions, configId));
    }
    if (!boardsMap[configId]) boardsMap[configId] = {};
    boardsMap[configId][userId] = optimisticRecord;
    invalidateRankedLeaderboardCache(configId, mc.mode);
    sortConfigsByLeaderboardSize();
    renderConfigsUI();
    renderLeaderboard();
  }

  if (!mc.isSupported()) return;

  const userUrl = `${FIREBASE_DB_URL}/${mc.boardRoot}/${encodeURIComponent(configId)}/${encodeURIComponent(userId)}.json`;
  const [, existingRes] = await Promise.all([
    ensureConfigPublishedInFirebase(configId),
    fetch(userUrl).catch(() => null)
  ]);

  if (existingRes && (existingRes.status === 401 || existingRes.status === 403) && mc.mode !== '1min') {
    mc.markUnsupported();
    return;
  }

  const existing = existingRes && existingRes.ok ? await existingRes.json() : null;
  const hasExisting = existing && typeof existing.score === 'number';
  const isNewHighScore = !hasExisting || score > existing.score;
  const bestScore = hasExisting ? Math.max(existing.score, score) : score;

  lastResult.classList.toggle('new-high-score', isNewHighScore);
  lastScoreLabel.textContent = isNewHighScore ? '★ New High Score!' : 'Last Score';

  const existingHasReplay = hasExisting && entryHasReplay(existing);
  const useSessionQuestions = isNewHighScore || (score === existing.score && !existingHasReplay);
  const bestLocal = useSessionQuestions ? null : getBestLocalSession(userId, configId, mc.mode);
  const sourceSession = useSessionQuestions
    ? sessionData
    : (existingHasReplay ? existing : (bestLocal || sessionData));

  const sourceQuestions = getSessionQuestions(sourceSession, configId);
  const normalizedQuestions = sourceQuestions.map(q => normalizeQuestionRecord(q, configId));

  const nextUpdatedAt = isNewHighScore
    ? Date.now()
    : ((existing && existing.updatedAt ? existing.updatedAt : Date.now()) + 1);

  const slimRecord = {
    userId,
    username,
    score: bestScore,
    right: sourceSession && typeof sourceSession.right === 'number' ? sourceSession.right : rightCount,
    wrong: sourceSession && typeof sourceSession.wrong === 'number' ? sourceSession.wrong : wrongCount,
    durationMs: sourceSession && typeof sourceSession.durationMs === 'number'
      ? sourceSession.durationMs
      : GAME_DURATION_SECONDS * 1000,
    updatedAt: nextUpdatedAt
  };
  if (normalizedQuestions.length > 0 || existingHasReplay) {
    slimRecord.hasReplay = true;
  }

  if (isNewHighScore || useSessionQuestions) {
    const writeRes = await writeProtectedLeaderboardEntry(configId, userId, slimRecord, normalizedQuestions, mc.mode);
    if (!boardsMap[configId]) boardsMap[configId] = {};
    boardsMap[configId][userId] = (writeRes && writeRes.record) ? writeRes.record : slimRecord;
    invalidateRankedLeaderboardCache(configId, mc.mode);
  }

  await refreshSingleConfigLeaderboard(configId, true, mc.mode);
}

async function submitTimeToLeaderboard(durationMs, sessionData, mode = activeGameMode) {
  if (!isPlausibleTimeSession(durationMs, sessionData)) {
    return;
  }
  const mc = getFirebaseModeConfig(mode);
  const boardsMap = mc.getBoardsMap();
  const configId = activeConfigId;
  const targetCount = Number(sessionData.targetCount || sessionData.right || 0);
  const candWrong = typeof sessionData.wrong === 'number' ? sessionData.wrong : wrongCount;
  const cachedEntry = boardsMap[configId] && boardsMap[configId][userId];
  const cachedHasReplay = cachedEntry && entryHasReplay(cachedEntry);

  if (
    cachedEntry &&
    typeof cachedEntry.durationMs === 'number' &&
    cachedEntry.durationMs > 0 &&
    !isBetterTimeAttackResult(durationMs, candWrong, cachedEntry) &&
    cachedHasReplay
  ) {
    lastResult.classList.remove('new-high-score');
    lastScoreLabel.textContent = 'Last Time';
    refreshSingleConfigLeaderboard(configId, true, mc.mode);
    return;
  }

  const sessionQuestions = getSessionQuestions(sessionData, configId);
  const isOptimisticBest = isBetterTimeAttackResult(durationMs, candWrong, cachedEntry);
  const optimisticQuestions = sessionQuestions.map(q => normalizeQuestionRecord(q, configId));
  if (isOptimisticBest || !cachedHasReplay) {
    const optimisticRecord = {
      userId,
      username,
      durationMs: isOptimisticBest ? durationMs : cachedEntry.durationMs,
      right: isOptimisticBest ? targetCount : (cachedEntry.right ?? targetCount),
      wrong: isOptimisticBest ? wrongCount : (cachedEntry.wrong ?? wrongCount),
      targetCount: isOptimisticBest ? targetCount : (cachedEntry.targetCount ?? targetCount),
      updatedAt: Date.now()
    };
    if (optimisticQuestions.length > 0) {
      optimisticRecord.hasReplay = true;
      mc.replayCache.set(`${configId}__${userId}`, encodeCompactQuestionsList(optimisticQuestions, configId));
    }
    if (!boardsMap[configId]) boardsMap[configId] = {};
    boardsMap[configId][userId] = optimisticRecord;
    invalidateRankedLeaderboardCache(configId, mc.mode);
    sortConfigsByLeaderboardSize();
    renderConfigsUI();
    renderLeaderboard();
  }

  if (!mc.isSupported()) return;

  const userUrl = `${FIREBASE_DB_URL}/${mc.boardRoot}/${encodeURIComponent(configId)}/${encodeURIComponent(userId)}.json`;
  const [, existingRes] = await Promise.all([
    ensureConfigPublishedInFirebase(configId),
    fetch(userUrl).catch(() => null)
  ]);

  if (existingRes && (existingRes.status === 401 || existingRes.status === 403)) {
    mc.markUnsupported();
    return;
  }

  const existing = existingRes && existingRes.ok ? await existingRes.json() : null;
  const hasExisting = existing && typeof existing.durationMs === 'number' && existing.durationMs > 0;
  const isNewBestTime = isBetterTimeAttackResult(durationMs, candWrong, existing);
  const isFasterTime = !hasExisting || durationMs < existing.durationMs;
  const isCleanerTie =
    hasExisting &&
    isNewBestTime &&
    durationMs === existing.durationMs &&
    candWrong < (typeof existing.wrong === 'number' ? existing.wrong : Infinity);
  const bestDurationMs = hasExisting ? Math.min(existing.durationMs, durationMs) : durationMs;

  lastResult.classList.toggle('new-high-score', isNewBestTime);
  lastScoreLabel.textContent = isFasterTime
    ? '★ New Best Time!'
    : (isCleanerTie ? '★ New Best (Fewer Mistakes)!' : 'Last Time');

  const existingHasReplay = hasExisting && entryHasReplay(existing);
  const useSessionQuestions = isNewBestTime || (durationMs === existing.durationMs && !existingHasReplay);
  const bestLocal = useSessionQuestions ? null : getBestLocalSession(userId, configId, mc.mode);
  const sourceSession = useSessionQuestions
    ? sessionData
    : (existingHasReplay ? existing : (bestLocal || sessionData));

  const sourceQuestions = getSessionQuestions(sourceSession, configId);
  const normalizedQuestions = sourceQuestions.map(q => normalizeQuestionRecord(q, configId));

  const nextUpdatedAt = Math.max(
    Date.now(),
    existing && typeof existing.updatedAt === 'number' ? existing.updatedAt + 1 : 0
  );

  const sourceTargetCount = Number(
    (sourceSession && (sourceSession.targetCount || sourceSession.right)) || targetCount
  );
  const slimRecord = {
    userId,
    username,
    durationMs: bestDurationMs,
    right: sourceSession && typeof sourceSession.right === 'number' ? sourceSession.right : sourceTargetCount,
    wrong: sourceSession && typeof sourceSession.wrong === 'number' ? sourceSession.wrong : wrongCount,
    targetCount: sourceTargetCount,
    updatedAt: nextUpdatedAt
  };
  if (normalizedQuestions.length > 0 || existingHasReplay) {
    slimRecord.hasReplay = true;
  }

  if (isNewBestTime || useSessionQuestions) {
    const writeRes = await writeProtectedTimeLeaderboardEntry(configId, userId, slimRecord, normalizedQuestions, mc.mode);
    if (!boardsMap[configId]) boardsMap[configId] = {};
    boardsMap[configId][userId] = (writeRes && writeRes.record) ? writeRes.record : slimRecord;
    invalidateRankedLeaderboardCache(configId, mc.mode);
  }

  await refreshSingleConfigLeaderboard(configId, true, mc.mode);
}

async function updateUsernameInFirebase(targetUserId, newUsername) {
  const modeConfigs = ['1min', 'all', '1min_type', 'all_type'].map(m => getFirebaseModeConfig(m));
  const affectedByMode = [];
  let maxUpdatedAt = Date.now() - 1;

  modeConfigs.forEach((mc) => {
    const boardsMap = mc.getBoardsMap();
    const affected = [];
    Object.keys(boardsMap).forEach((cfgId) => {
      const existing = boardsMap[cfgId] && boardsMap[cfgId][targetUserId];
      if (existing) {
        affected.push({ cfgId, existing });
        if (typeof existing.updatedAt === 'number' && existing.updatedAt > maxUpdatedAt) {
          maxUpdatedAt = existing.updatedAt;
        }
      }
    });
    if (affected.length > 0) {
      affectedByMode.push({ mc, boardsMap, affected });
    }
  });

  if (affectedByMode.length === 0) return;

  const nextUpdatedAt = maxUpdatedAt + 1;
  const token = getUserSecret(targetUserId);
  const patchBody = {
    [`userSecrets/${targetUserId}`]: {
      token,
      proof: `${token}_${nextUpdatedAt}`
    }
  };

  affectedByMode.forEach(({ mc, boardsMap, affected }) => {
    affected.forEach(({ cfgId, existing }) => {
      const updatedRecord = {
        ...existing,
        userId: targetUserId,
        username: newUsername,
        updatedAt: nextUpdatedAt
      };
      boardsMap[cfgId][targetUserId] = updatedRecord;
      invalidateRankedLeaderboardCache(cfgId, mc.mode);
      if (mc.isSupported()) {
        patchBody[`${mc.boardRoot}/${cfgId}/${targetUserId}`] = updatedRecord;
      }
    });
  });

  renderLeaderboard();

  try {
    const res = await fetch(`${FIREBASE_DB_URL}/.json`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patchBody)
    });
    if (res && res.ok) {
      markUserClaimed(targetUserId);
      return;
    }
    if (res && (res.status === 401 || res.status === 403)) {
      const extraRoots = ['timeLeaderboards/', 'typedLeaderboards/', 'typedTimeLeaderboards/'];
      let stripped = false;
      Object.keys(patchBody).forEach((k) => {
        if (extraRoots.some(prefix => k.startsWith(prefix))) {
          delete patchBody[k];
          stripped = true;
        }
      });
      if (stripped && Object.keys(patchBody).length > 1) {
        const retryRes = await fetch(`${FIREBASE_DB_URL}/.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patchBody)
        }).catch(() => null);
        if (retryRes && retryRes.ok) {
          markUserClaimed(targetUserId);
        }
      }
    }
  } catch (_) {}
}

async function deleteUserFromFirebase(targetUserId, knownSecret) {
  const modeConfigs = ['1min', 'all', '1min_type', 'all_type'].map(m => getFirebaseModeConfig(m));
  const token = knownSecret || getUserSecret(targetUserId);
  const deleteProof = `${token}_delete_${Date.now()}`;
  const patchBody = {
    [`userSecrets/${targetUserId}`]: {
      token,
      proof: deleteProof
    }
  };
  let hasEntries = false;
  modeConfigs.forEach((mc) => {
    const boardsMap = mc.getBoardsMap();
    Object.keys(boardsMap).forEach((cfgId) => {
      if (boardsMap[cfgId] && boardsMap[cfgId][targetUserId]) {
        delete boardsMap[cfgId][targetUserId];
        invalidateRankedLeaderboardCache(cfgId, mc.mode);
        mc.replayCache.delete(`${cfgId}__${targetUserId}`);
        if (mc.isSupported()) {
          patchBody[`${mc.boardRoot}/${cfgId}/${targetUserId}`] = null;
          if (mc.mode !== '1min' || firebaseReplaysPathSupported) {
            patchBody[`${mc.replayRoot}/${cfgId}/${targetUserId}`] = null;
          }
          hasEntries = true;
        }
      }
    });
  });
  sortConfigsByLeaderboardSize();
  renderConfigsUI();
  renderLeaderboard();
  if (hasEntries) {
    try {
      const res = await fetch(`${FIREBASE_DB_URL}/.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patchBody)
      });
      if (res && (res.status === 401 || res.status === 403)) {
        const optionalPrefixes = [
          'timeLeaderboards/',
          'timeReplays/',
          'typedLeaderboards/',
          'typedReplays/',
          'typedTimeLeaderboards/',
          'typedTimeReplays/',
          'replays/'
        ];
        let changed = false;
        Object.keys(patchBody).forEach((k) => {
          if (optionalPrefixes.some(p => k.startsWith(p))) {
            delete patchBody[k];
            changed = true;
          }
        });
        if (changed && Object.keys(patchBody).length > 1) {
          await fetch(`${FIREBASE_DB_URL}/.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patchBody)
          }).catch(() => {});
        }
      }
    } catch (_) {}
  }
}

async function fetchRemoteReplayQuestions(cfgId, targetUserId, mode = activeGameMode) {
  const mc = getFirebaseModeConfig(mode);
  const cacheMap = mc.replayCache;
  const cacheKey = `${cfgId}__${targetUserId}`;
  if (cacheMap.has(cacheKey)) {
    const cached = cacheMap.get(cacheKey);
    if (Array.isArray(cached) && cached.length > 0) {
      return Array.isArray(cached[0])
        ? decodeCompactQuestionsList(cached, cfgId)
        : cached.map(q => normalizeQuestionRecord(q, cfgId));
    }
    return [];
  }

  try {
    const res = await fetch(
      `${FIREBASE_DB_URL}/${mc.replayRoot}/${encodeURIComponent(cfgId)}/${encodeURIComponent(targetUserId)}.json`
    );
    if (!res.ok) return [];
    const data = await res.json();
    if (!data || typeof data !== 'object') return [];
    if (Array.isArray(data.q) && data.q.length > 0) {
      cacheMap.set(cacheKey, data.q);
      return decodeCompactQuestionsList(data.q, cfgId);
    }
    if (Array.isArray(data.questions) && data.questions.length > 0) {
      cacheMap.set(cacheKey, data.questions);
      return data.questions.map(q => normalizeQuestionRecord(q, cfgId));
    }
  } catch (_) {}
  return [];
}

async function resolveEntryReplaySession(entry, targetConfigId = activeConfigId, mode = activeGameMode) {
  if (!entry) return null;
  const resolvedMode = normalizeGameMode(entry.mode || mode);
  const resolvedIsAll = isAllMode(resolvedMode);
  if (typeof ensureStudyConfigLoaded === "function") {
    await ensureStudyConfigLoaded(targetConfigId);
  }
  let questions = null;
  if (Array.isArray(entry.questions) && entry.questions.length > 0) {
    questions = entry.questions.map(q => normalizeQuestionRecord(q, targetConfigId));
  } else if (Array.isArray(entry.q) && entry.q.length > 0) {
    questions = decodeCompactQuestionsList(entry.q, targetConfigId);
  } else if (entry.hasReplay && entry.userId) {
    questions = await fetchRemoteReplayQuestions(targetConfigId, entry.userId, resolvedMode);
  }
  if (!questions || questions.length === 0) return null;
  const targetCount = resolvedIsAll
    ? (Number(entry.targetCount || entry.right || questions.filter(q => q.right > 0).length) || 0)
    : undefined;
  return {
    username: entry.username,
    configId: targetConfigId,
    mode: resolvedMode,
    ...(targetCount ? { targetCount } : {}),
    score: typeof entry.score === 'number' ? entry.score : (entry.right || 0) - (entry.wrong || 0),
    right: entry.right,
    wrong: entry.wrong,
    durationMs: entry.durationMs || GAME_DURATION_SECONDS * 1000,
    questions
  };
}

async function resolveMyBestReplaySession(mode = activeGameMode) {
  const mc = getFirebaseModeConfig(mode);
  const resolvedMode = mc.mode;
  const resolvedIsAll = mc.isAll;
  if (typeof ensureStudyConfigLoaded === "function") {
    await ensureStudyConfigLoaded(activeConfigId);
  }
  const boardObj = mc.getBoardsMap()[activeConfigId] || {};
  const myEntry = boardObj[userId];
  const bestLocal = getBestLocalSession(userId, activeConfigId, resolvedMode);

  if (myEntry) {
    if (
      (Array.isArray(myEntry.questions) && myEntry.questions.length > 0) ||
      (Array.isArray(myEntry.q) && myEntry.q.length > 0)
    ) {
      return await resolveEntryReplaySession(myEntry, activeConfigId, resolvedMode);
    }
    const localBeatsOrMatchesRemote = bestLocal && (
      resolvedIsAll
        ? (typeof bestLocal.durationMs === 'number' && bestLocal.durationMs > 0 && bestLocal.durationMs <= myEntry.durationMs)
        : (typeof bestLocal.score === 'number' && bestLocal.score >= myEntry.score)
    );
    if (localBeatsOrMatchesRemote && sessionHasQuestions(bestLocal)) {
      return {
        username: myEntry.username || username,
        configId: activeConfigId,
        mode: resolvedMode,
        ...(resolvedIsAll ? { targetCount: bestLocal.targetCount || bestLocal.right } : {}),
        score: bestLocal.score,
        right: bestLocal.right,
        wrong: bestLocal.wrong,
        durationMs: bestLocal.durationMs || GAME_DURATION_SECONDS * 1000,
        questions: getSessionQuestions(bestLocal, activeConfigId).map(q => normalizeQuestionRecord(q, activeConfigId))
      };
    }
    if (myEntry.hasReplay) {
      const remote = await resolveEntryReplaySession(myEntry, activeConfigId, resolvedMode);
      if (remote) return remote;
    }
  }

  if (bestLocal && sessionHasQuestions(bestLocal)) {
    return {
      username,
      configId: activeConfigId,
      mode: resolvedMode,
      ...(resolvedIsAll ? { targetCount: bestLocal.targetCount || bestLocal.right } : {}),
      score: bestLocal.score,
      right: bestLocal.right,
      wrong: bestLocal.wrong,
      durationMs: bestLocal.durationMs || GAME_DURATION_SECONDS * 1000,
      questions: getSessionQuestions(bestLocal, activeConfigId).map(q => normalizeQuestionRecord(q, activeConfigId))
    };
  }
  return null;
}
