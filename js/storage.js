// --- Local Storage / IndexedDB History, Compaction, Question Stats & Migrations ---

const MATH_IDB_NAME = 'math-leaderboard';
const MATH_IDB_VERSION = 1;
const MATH_IDB_HISTORY_STORE = 'gameHistory';
const MATH_IDB_STATS_STORE = 'questionStats';

let mathIdbPromise = null;
let mathIdbDb = null;
let persistentStorageHydrated = typeof indexedDB === 'undefined' || !indexedDB;
let persistentStorageUseFallback = typeof indexedDB === 'undefined' || !indexedDB;
let persistentStorageReadyPromise = null;

const dirtyQuestionStatsKeys = new Set();
const deletedQuestionStatsKeys = new Set();
const dirtyGameHistoryKeys = new Set();
const deletedGameHistoryKeys = new Set();

function openMathIdb() {
  if (mathIdbDb) return Promise.resolve(mathIdbDb);
  if (typeof indexedDB === 'undefined' || !indexedDB) {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (!mathIdbPromise) {
    mathIdbPromise = new Promise((resolve, reject) => {
      let req;
      try {
        req = indexedDB.open(MATH_IDB_NAME, MATH_IDB_VERSION);
      } catch (err) {
        mathIdbPromise = null;
        reject(err);
        return;
      }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MATH_IDB_HISTORY_STORE)) {
          db.createObjectStore(MATH_IDB_HISTORY_STORE);
        }
        if (!db.objectStoreNames.contains(MATH_IDB_STATS_STORE)) {
          db.createObjectStore(MATH_IDB_STATS_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        mathIdbDb = db;
        db.onversionchange = () => {
          db.close();
          if (mathIdbDb === db) mathIdbDb = null;
          mathIdbPromise = null;
        };
        db.onclose = () => {
          if (mathIdbDb === db) mathIdbDb = null;
          mathIdbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        mathIdbPromise = null;
        reject(req.error || new Error('Failed to open IndexedDB'));
      };
      req.onblocked = () => {
        mathIdbPromise = null;
        reject(new Error('IndexedDB open blocked'));
      };
    });
  }
  return mathIdbPromise;
}

function readStoreEntriesInTx(tx, storeName) {
  return new Promise((resolve, reject) => {
    const store = tx.objectStore(storeName);
    const keysReq = store.getAllKeys();
    const valsReq = store.getAll();
    let keys = null;
    let vals = null;
    const finishIfReady = () => {
      if (keys === null || vals === null) return;
      const map = {};
      for (let i = 0; i < keys.length; i++) {
        map[String(keys[i])] = vals[i];
      }
      resolve(map);
    };
    keysReq.onsuccess = () => {
      keys = keysReq.result || [];
      finishIfReady();
    };
    valsReq.onsuccess = () => {
      vals = valsReq.result || [];
      finishIfReady();
    };
    keysReq.onerror = () => reject(keysReq.error);
    valsReq.onerror = () => reject(valsReq.error);
  });
}

function readAllIdbMaps(db) {
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction([MATH_IDB_HISTORY_STORE, MATH_IDB_STATS_STORE], 'readonly');
    } catch (err) {
      reject(err);
      return;
    }
    let settled = false;
    const fail = (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };
    Promise.all([
      readStoreEntriesInTx(tx, MATH_IDB_HISTORY_STORE),
      readStoreEntriesInTx(tx, MATH_IDB_STATS_STORE),
    ])
      .then(([historyMap, statsMap]) => {
        if (!settled) {
          settled = true;
          resolve({ historyMap, statsMap });
        }
      })
      .catch(fail);
    tx.onerror = () => fail(tx.error);
    tx.onabort = () => fail(tx.error || new Error('IndexedDB read aborted'));
  });
}

function writeIdbBatch(db, { historyPut = [], historyDelete = [], statsPut = [], statsDelete = [] }) {
  const stores = [];
  if (historyPut.length > 0 || historyDelete.length > 0) stores.push(MATH_IDB_HISTORY_STORE);
  if (statsPut.length > 0 || statsDelete.length > 0) stores.push(MATH_IDB_STATS_STORE);
  if (stores.length === 0) return Promise.resolve();

  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(stores, 'readwrite');
    } catch (err) {
      reject(err);
      return;
    }
    if (historyPut.length > 0 || historyDelete.length > 0) {
      const hStore = tx.objectStore(MATH_IDB_HISTORY_STORE);
      for (let i = 0; i < historyPut.length; i++) {
        hStore.put(historyPut[i][1], historyPut[i][0]);
      }
      for (let i = 0; i < historyDelete.length; i++) {
        hStore.delete(historyDelete[i]);
      }
    }
    if (statsPut.length > 0 || statsDelete.length > 0) {
      const sStore = tx.objectStore(MATH_IDB_STATS_STORE);
      for (let i = 0; i < statsPut.length; i++) {
        sStore.put(statsPut[i][1], statsPut[i][0]);
      }
      for (let i = 0; i < statsDelete.length; i++) {
        sStore.delete(statsDelete[i]);
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
  });
}

function mergeHistoryBucketLists(existingList, incomingList) {
  const base = Array.isArray(existingList) ? existingList : [];
  const extra = Array.isArray(incomingList) ? incomingList : [];
  if (base.length === 0) return extra.slice(0, 20);
  if (extra.length === 0) return base.slice(0, 20);

  const merged = [];
  const seen = new Set();
  const addSession = (s) => {
    if (!s || typeof s !== 'object') return;
    const sig = `${s.timestamp || s.playedAt || 0}|${s.score}|${s.durationMs || 0}|${s.right}|${s.wrong}|${s.isPractice ? 1 : 0}`;
    if (!seen.has(sig)) {
      seen.add(sig);
      merged.push(s);
    }
  };
  base.forEach(addSession);
  extra.forEach(addSession);
  merged.sort((a, b) => (Number(b && (b.playedAt || b.timestamp)) || 0) - (Number(a && (a.playedAt || a.timestamp)) || 0));
  return merged.slice(0, 20);
}

function mergeQuestionStatsBuckets(baseBucket, overlayBucket) {
  const base = baseBucket && typeof baseBucket === 'object' ? baseBucket : {};
  const overlay = overlayBucket && typeof overlayBucket === 'object' ? overlayBucket : {};
  const merged = { ...base };
  Object.keys(overlay).forEach((qKey) => {
    const incoming = overlay[qKey];
    if (!incoming || typeof incoming !== 'object') return;
    const existing = merged[qKey];
    if (!existing || typeof existing !== 'object') {
      merged[qKey] = incoming;
      return;
    }
    const existingLast = Number(existing.updatedAt || existing.lastPlayed || 0);
    const incomingLast = Number(incoming.updatedAt || incoming.lastPlayed || 0);
    if (incomingLast > existingLast) {
      merged[qKey] = incoming;
    } else if (incomingLast === existingLast) {
      const existingCount = Number(existing.count || 0);
      const incomingCount = Number(incoming.count || 0);
      if (incomingCount >= existingCount) {
        merged[qKey] = incoming;
      }
    }
  });
  return merged;
}

function parseLocalStorageObject(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch (_) {}
  return null;
}

function waitForPersistentStorage() {
  return persistentStorageReadyPromise || Promise.resolve();
}

function initPersistentStorage(onHydrated) {
  if (persistentStorageReadyPromise) return persistentStorageReadyPromise;

  if (persistentStorageUseFallback) {
    persistentStorageHydrated = true;
    persistentStorageReadyPromise = Promise.resolve();
    return persistentStorageReadyPromise;
  }

  // Synchronously read legacy localStorage payloads so first paint stays instant while migrating.
  const legacyHistory = parseLocalStorageObject(STORAGE_KEYS.gameHistory);
  const legacyStats = parseLocalStorageObject(STORAGE_KEYS.questionStats);
  const hadLegacyHistory = Boolean(legacyHistory);
  const hadLegacyStats = Boolean(legacyStats);

  if (hadLegacyHistory) {
    gameHistoryCache = legacyHistory;
    bestLocalSessionCache.clear();
  } else if (!gameHistoryCache) {
    gameHistoryCache = {};
  }

  if (hadLegacyStats) {
    questionStatsCache = legacyStats;
  } else if (!questionStatsCache) {
    questionStatsCache = {};
  }

  persistentStorageReadyPromise = (async () => {
    let db;
    try {
      db = await openMathIdb();
    } catch (err) {
      console.warn('IndexedDB unavailable, falling back to localStorage:', err);
      persistentStorageUseFallback = true;
      persistentStorageHydrated = true;
      migrateRenamedConfigsInLocalStorage();
      migrateTimeAttackPenaltyInLocalStorage();
      if (typeof onHydrated === 'function') onHydrated();
      return;
    }

    let idbHistory = {};
    let idbStats = {};
    try {
      const maps = await readAllIdbMaps(db);
      idbHistory = maps.historyMap || {};
      idbStats = maps.statsMap || {};
    } catch (err) {
      console.warn('IndexedDB read failed, falling back to localStorage:', err);
      persistentStorageUseFallback = true;
      persistentStorageHydrated = true;
      migrateRenamedConfigsInLocalStorage();
      migrateTimeAttackPenaltyInLocalStorage();
      if (typeof onHydrated === 'function') onHydrated();
      return;
    }

    // Merge IDB state + legacy localStorage + any in-memory writes made before hydration finished.
    const nextHistory = { ...idbHistory };
    const nextStats = { ...idbStats };

    const preHydrationHistory = gameHistoryCache && typeof gameHistoryCache === 'object' ? gameHistoryCache : {};
    const preHydrationStats = questionStatsCache && typeof questionStatsCache === 'object' ? questionStatsCache : {};

    const pendingHistoryPuts = new Set();
    const pendingHistoryDeletes = new Set(deletedGameHistoryKeys);
    const pendingStatsPuts = new Set();
    const pendingStatsDeletes = new Set(deletedQuestionStatsKeys);

    if (hadLegacyHistory) {
      Object.keys(legacyHistory).forEach((k) => {
        if (pendingHistoryDeletes.has(k)) return;
        nextHistory[k] = mergeHistoryBucketLists(nextHistory[k], legacyHistory[k]);
        pendingHistoryPuts.add(k);
      });
    }
    dirtyGameHistoryKeys.forEach((k) => {
      if (pendingHistoryDeletes.has(k)) return;
      if (Object.prototype.hasOwnProperty.call(preHydrationHistory, k)) {
        nextHistory[k] = mergeHistoryBucketLists(nextHistory[k], preHydrationHistory[k]);
        pendingHistoryPuts.add(k);
      }
    });
    pendingHistoryDeletes.forEach((k) => {
      delete nextHistory[k];
      pendingHistoryPuts.delete(k);
    });

    if (hadLegacyStats) {
      Object.keys(legacyStats).forEach((k) => {
        if (pendingStatsDeletes.has(k)) return;
        nextStats[k] = mergeQuestionStatsBuckets(nextStats[k], legacyStats[k]);
        pendingStatsPuts.add(k);
      });
    }
    dirtyQuestionStatsKeys.forEach((k) => {
      if (pendingStatsDeletes.has(k)) return;
      if (Object.prototype.hasOwnProperty.call(preHydrationStats, k)) {
        nextStats[k] = mergeQuestionStatsBuckets(nextStats[k], preHydrationStats[k]);
        pendingStatsPuts.add(k);
      }
    });
    pendingStatsDeletes.forEach((k) => {
      delete nextStats[k];
      pendingStatsPuts.delete(k);
    });

    // Run idempotent data migrations in memory against the hydrated maps.
    const renamedDiff = migrateRenamedConfigsInDataMaps(nextHistory, nextStats);
    renamedDiff.historyChangedKeys.forEach((k) => {
      pendingHistoryPuts.add(k);
      pendingHistoryDeletes.delete(k);
    });
    renamedDiff.historyDeletedKeys.forEach((k) => {
      pendingHistoryDeletes.add(k);
      pendingHistoryPuts.delete(k);
    });
    renamedDiff.statsChangedKeys.forEach((k) => {
      pendingStatsPuts.add(k);
      pendingStatsDeletes.delete(k);
    });
    renamedDiff.statsDeletedKeys.forEach((k) => {
      pendingStatsDeletes.add(k);
      pendingStatsPuts.delete(k);
    });

    const penaltyChangedKeys = migrateTimeAttackPenaltyInHistoryMap(nextHistory);
    penaltyChangedKeys.forEach((k) => {
      pendingHistoryPuts.add(k);
      pendingHistoryDeletes.delete(k);
    });

    gameHistoryCache = nextHistory;
    questionStatsCache = nextStats;
    bestLocalSessionCache.clear();
    persistentStorageHydrated = true;

    const historyPutEntries = Array.from(pendingHistoryPuts)
      .filter((k) => Object.prototype.hasOwnProperty.call(nextHistory, k))
      .map((k) => [k, nextHistory[k]]);
    const historyDeleteKeys = Array.from(pendingHistoryDeletes);
    const statsPutEntries = Array.from(pendingStatsPuts)
      .filter((k) => Object.prototype.hasOwnProperty.call(nextStats, k))
      .map((k) => [k, nextStats[k]]);
    const statsDeleteKeys = Array.from(pendingStatsDeletes);

    dirtyGameHistoryKeys.clear();
    deletedGameHistoryKeys.clear();
    dirtyQuestionStatsKeys.clear();
    deletedQuestionStatsKeys.clear();
    questionStatsDirty = false;

    try {
      await writeIdbBatch(db, {
        historyPut: historyPutEntries,
        historyDelete: historyDeleteKeys,
        statsPut: statsPutEntries,
        statsDelete: statsDeleteKeys,
      });
      // Only remove legacy localStorage keys after IndexedDB commit succeeds.
      if (hadLegacyHistory || hadLegacyStats) {
        try {
          if (hadLegacyHistory) localStorage.removeItem(STORAGE_KEYS.gameHistory);
          if (hadLegacyStats) localStorage.removeItem(STORAGE_KEYS.questionStats);
        } catch (_) {}
      }
    } catch (err) {
      console.warn('Could not persist hydrated data to IndexedDB:', err);
      pendingHistoryPuts.forEach((k) => dirtyGameHistoryKeys.add(k));
      pendingHistoryDeletes.forEach((k) => deletedGameHistoryKeys.add(k));
      pendingStatsPuts.forEach((k) => dirtyQuestionStatsKeys.add(k));
      pendingStatsDeletes.forEach((k) => deletedQuestionStatsKeys.add(k));
      if (pendingStatsPuts.size > 0 || pendingStatsDeletes.size > 0) {
        questionStatsDirty = true;
      }
    }

    if (typeof onHydrated === 'function') {
      onHydrated();
    }
  })();

  return persistentStorageReadyPromise;
}

function getHistoryBucketKey(targetUserId, targetConfigId, mode = '1min') {
  const m = typeof normalizeGameMode === 'function' ? normalizeGameMode(mode) : (mode === 'all' ? 'all' : '1min');
  if (m === 'all_type') return `${targetUserId}__${targetConfigId}__all_type`;
  if (m === '1min_type') return `${targetUserId}__${targetConfigId}__type`;
  if (m === 'all') return `${targetUserId}__${targetConfigId}__all`;
  return `${targetUserId}__${targetConfigId}`;
}

function parseHistoryBucketKey(compKey) {
  const sep = String(compKey || '').indexOf('__');
  if (sep <= 0) return null;
  const uId = compKey.slice(0, sep);
  const rest = compKey.slice(sep + 2);
  let mode = '1min';
  let cfgId = rest;
  if (rest.endsWith('__all_type')) {
    mode = 'all_type';
    cfgId = rest.slice(0, -10);
  } else if (rest.endsWith('__type')) {
    mode = '1min_type';
    cfgId = rest.slice(0, -6);
  } else if (rest.endsWith('__all')) {
    mode = 'all';
    cfgId = rest.slice(0, -5);
  }
  if (!uId || !cfgId) return null;
  return { uId, cfgId, mode };
}

function getQuestionStatsBucketKey(
  targetUserId,
  targetConfigId,
  mode = (typeof activeGameMode !== 'undefined' ? activeGameMode : '1min')
) {
  const isTyped = typeof isTypedMode === 'function' && isTypedMode(mode);
  return isTyped ? `${targetUserId}__${targetConfigId}__type` : `${targetUserId}__${targetConfigId}`;
}

function getBestLocalSession(targetUserId, targetConfigId, mode = (typeof activeGameMode !== 'undefined' ? activeGameMode : '1min')) {
  const resolvedMode = typeof normalizeGameMode === 'function' ? normalizeGameMode(mode) : (mode === 'all' ? 'all' : '1min');
  const resolvedIsAll = typeof isAllMode === 'function' ? isAllMode(resolvedMode) : resolvedMode === 'all';
  const key = getHistoryBucketKey(targetUserId, targetConfigId, resolvedMode);
  if (bestLocalSessionCache.has(key)) {
    return bestLocalSessionCache.get(key);
  }
  const historyMap = getGameHistoryMap();
  const sessions = Array.isArray(historyMap[key]) ? historyMap[key] : [];
  const expectedTarget = typeof ALL_MODE_MAX_QUESTIONS === 'number' ? ALL_MODE_MAX_QUESTIONS : 60;
  const regular = resolvedIsAll
    ? sessions.filter(
        s =>
          s &&
          !s.isPractice &&
          s.completedAll !== false &&
          typeof s.durationMs === 'number' &&
          s.durationMs > 0 &&
          Number(s.targetCount || s.right || 0) === expectedTarget
      )
    : sessions.filter(s => s && !s.isPractice && typeof s.score === 'number');
  if (regular.length === 0) {
    bestLocalSessionCache.set(key, null);
    return null;
  }

  let best = regular[0];
  for (let i = 1; i < regular.length; i++) {
    const s = regular[i];
    if (resolvedIsAll) {
      if (s.durationMs < best.durationMs) {
        best = s;
      } else if (s.durationMs === best.durationMs) {
        const sWrong = s.wrong || 0;
        const bestWrong = best.wrong || 0;
        if (sWrong < bestWrong || (sWrong === bestWrong && !sessionHasQuestions(best) && sessionHasQuestions(s))) {
          best = s;
        }
      }
    } else if (s.score > best.score) {
      best = s;
    } else if (
      s.score === best.score &&
      !sessionHasQuestions(best) &&
      sessionHasQuestions(s)
    ) {
      best = s;
    }
  }
  bestLocalSessionCache.set(key, best);
  return best;
}

function sessionHasQuestions(session) {
  return Boolean(
    session &&
    ((Array.isArray(session.questions) && session.questions.length > 0) ||
      (Array.isArray(session.q) && session.q.length > 0))
  );
}

function getSessionQuestions(session, targetConfigId = activeConfigId) {
  if (!session) return [];
  const cfgId = targetConfigId || session.configId || activeConfigId;
  if (Array.isArray(session.questions) && session.questions.length > 0) {
    return session.questions;
  }
  if (Array.isArray(session.q) && session.q.length > 0) {
    return decodeCompactQuestionsList(session.q, cfgId);
  }
  return [];
}

function compactSessionForStorage(session) {
  if (!session || typeof session !== 'object') return session;
  const cfgId = session.configId || activeConfigId;
  const copy = { ...session };
  if (Array.isArray(copy.questions)) {
    copy.q = encodeCompactQuestionsList(copy.questions, cfgId);
    delete copy.questions;
  }
  if (copy.opponent && typeof copy.opponent === 'object' && Array.isArray(copy.opponent.questions)) {
    copy.opponent = {
      ...copy.opponent,
      q: encodeCompactQuestionsList(copy.opponent.questions, cfgId)
    };
    delete copy.opponent.questions;
  }
  return copy;
}

function getGameHistoryMap() {
  if (gameHistoryCache) return gameHistoryCache;
  if (persistentStorageUseFallback) {
    const parsed = parseLocalStorageObject(STORAGE_KEYS.gameHistory);
    if (parsed) {
      gameHistoryCache = parsed;
      return gameHistoryCache;
    }
  }
  gameHistoryCache = {};
  return gameHistoryCache;
}

function getQuestionStatsMap() {
  if (questionStatsCache) return questionStatsCache;
  if (persistentStorageUseFallback) {
    const parsed = parseLocalStorageObject(STORAGE_KEYS.questionStats);
    if (parsed) {
      questionStatsCache = parsed;
      return questionStatsCache;
    }
  }
  questionStatsCache = {};
  return questionStatsCache;
}

function stripRedundantQuizStatFields(statsMap) {
  Object.values(statsMap || {}).forEach((bucket) => {
    if (!bucket || typeof bucket !== 'object') return;
    Object.values(bucket).forEach((entry) => {
      if (entry && entry.op === '?') {
        delete entry.prompt;
        delete entry.expected;
        delete entry.distractor;
        delete entry.choices;
      }
    });
  });
}

function flushQuestionStatsToStorage(force = false) {
  if (!questionStatsCache) return;

  if (!persistentStorageUseFallback) {
    if (!force && !questionStatsDirty && dirtyQuestionStatsKeys.size === 0 && deletedQuestionStatsKeys.size === 0) {
      return;
    }
    const putKeys = Array.from(dirtyQuestionStatsKeys);
    const delKeys = Array.from(deletedQuestionStatsKeys);
    if (putKeys.length === 0 && delKeys.length === 0) {
      questionStatsDirty = false;
      return;
    }
    dirtyQuestionStatsKeys.clear();
    deletedQuestionStatsKeys.clear();
    questionStatsDirty = false;

    const statsPut = [];
    putKeys.forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(questionStatsCache, k)) {
        statsPut.push([k, questionStatsCache[k]]);
      }
    });

    const restoreOnError = (err) => {
      console.warn('Could not flush question stats to IndexedDB:', err);
      putKeys.forEach((k) => dirtyQuestionStatsKeys.add(k));
      delKeys.forEach((k) => deletedQuestionStatsKeys.add(k));
      questionStatsDirty = true;
    };

    if (mathIdbDb) {
      try {
        writeIdbBatch(mathIdbDb, { statsPut, statsDelete: delKeys }).catch(restoreOnError);
      } catch (err) {
        restoreOnError(err);
      }
    } else {
      openMathIdb()
        .then((db) => writeIdbBatch(db, { statsPut, statsDelete: delKeys }))
        .catch(restoreOnError);
    }
    return;
  }

  if (!force && !questionStatsDirty) return;
  try {
    localStorage.setItem(STORAGE_KEYS.questionStats, JSON.stringify(questionStatsCache));
    questionStatsDirty = false;
  } catch (_) {
    try {
      stripRedundantQuizStatFields(questionStatsCache);
      localStorage.setItem(STORAGE_KEYS.questionStats, JSON.stringify(questionStatsCache));
      questionStatsDirty = false;
    } catch (_) {}
  }
}

function compactAllLegacyHistoryEntries(map) {
  if (!map || typeof map !== 'object') return false;
  let changed = false;
  Object.keys(map).forEach((compKey) => {
    const list = map[compKey];
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && Array.isArray(list[i].questions)) {
        list[i] = compactSessionForStorage(list[i]);
        changed = true;
      }
    }
  });
  return changed;
}

function trimHistoryMapBuckets(map, maxPerBucket) {
  Object.keys(map).forEach((compKey) => {
    const list = map[compKey];
    if (!Array.isArray(list) || list.length <= maxPerBucket) return;
    const parsed = parseHistoryBucketKey(compKey);
    const isAllBucket = parsed ? isAllMode(parsed.mode) : compKey.endsWith('__all');
    let bestIdx = -1;
    let bestVal = isAllBucket ? Infinity : -Infinity;
    const expectedTarget = typeof ALL_MODE_MAX_QUESTIONS === 'number' ? ALL_MODE_MAX_QUESTIONS : 60;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s || s.isPractice) continue;
      if (isAllBucket) {
        if (
          s.completedAll !== false &&
          typeof s.durationMs === 'number' &&
          s.durationMs > 0 &&
          Number(s.targetCount || s.right || 0) === expectedTarget &&
          s.durationMs < bestVal
        ) {
          bestVal = s.durationMs;
          bestIdx = i;
        }
      } else if (typeof s.score === 'number' && s.score > bestVal) {
        bestVal = s.score;
        bestIdx = i;
      }
    }
    const kept = list.slice(0, maxPerBucket);
    if (bestIdx >= maxPerBucket && list[bestIdx]) {
      kept[maxPerBucket - 1] = list[bestIdx];
    }
    map[compKey] = kept;
  });
}

function persistGameHistoryMap() {
  const map = getGameHistoryMap();

  if (!persistentStorageUseFallback) {
    const putKeys = Array.from(dirtyGameHistoryKeys);
    const delKeys = Array.from(deletedGameHistoryKeys);
    if (putKeys.length === 0 && delKeys.length === 0) return true;

    dirtyGameHistoryKeys.clear();
    deletedGameHistoryKeys.clear();

    const historyPut = [];
    putKeys.forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(map, k)) {
        historyPut.push([k, map[k]]);
      }
    });

    const restoreOnError = (err) => {
      console.warn('Could not persist game history to IndexedDB:', err);
      putKeys.forEach((k) => dirtyGameHistoryKeys.add(k));
      delKeys.forEach((k) => deletedGameHistoryKeys.add(k));
    };

    if (mathIdbDb) {
      try {
        writeIdbBatch(mathIdbDb, { historyPut, historyDelete: delKeys }).catch(restoreOnError);
      } catch (err) {
        restoreOnError(err);
      }
    } else {
      openMathIdb()
        .then((db) => writeIdbBatch(db, { historyPut, historyDelete: delKeys }))
        .catch(restoreOnError);
    }
    return true;
  }

  try {
    localStorage.setItem(STORAGE_KEYS.gameHistory, JSON.stringify(map));
    return true;
  } catch (_) {
    compactAllLegacyHistoryEntries(map);
    try {
      localStorage.setItem(STORAGE_KEYS.gameHistory, JSON.stringify(map));
      return true;
    } catch (_) {
      for (const limit of [8, 3, 1]) {
        trimHistoryMapBuckets(map, limit);
        bestLocalSessionCache.clear();
        try {
          localStorage.setItem(STORAGE_KEYS.gameHistory, JSON.stringify(map));
          return true;
        } catch (_) {}
      }
    }
  }
  return false;
}

function ensureQuestionStatsBucket(
  targetUserId,
  targetConfigId,
  mode = (typeof activeGameMode !== 'undefined' ? activeGameMode : '1min')
) {
  const statsMap = getQuestionStatsMap();
  const isTyped = typeof isTypedMode === 'function' && isTypedMode(mode);
  const compKey = getQuestionStatsBucketKey(targetUserId, targetConfigId, mode);
  if (!statsMap[compKey] || typeof statsMap[compKey] !== 'object') {
    if (!persistentStorageHydrated && !persistentStorageUseFallback) {
      return { statsMap, compKey, bucket: {} };
    }
    const targetCfg = getConfigById(targetConfigId);
    if (targetCfg && targetCfg.isLazyStudy && !targetCfg.studyDataLoaded) {
      return { statsMap, compKey, bucket: {} };
    }
    const bucket = {};
    const historyMap = getGameHistoryMap();
    const seedKeys = isTyped
      ? [
          getHistoryBucketKey(targetUserId, targetConfigId, '1min_type'),
          getHistoryBucketKey(targetUserId, targetConfigId, 'all_type')
        ]
      : [
          getHistoryBucketKey(targetUserId, targetConfigId, '1min'),
          getHistoryBucketKey(targetUserId, targetConfigId, 'all')
        ];
    const sessions = [];
    seedKeys.forEach((hk) => {
      if (Array.isArray(historyMap[hk])) {
        sessions.push(...[...historyMap[hk]].reverse());
      }
    });
    sessions.forEach((session) => {
      const sessionQs = getSessionQuestions(session, targetConfigId);
      if (sessionQs.length > 0) {
        sessionQs.forEach((q) => {
          if (q && Array.isArray(q.nums) && q.nums.length === 3) {
            const normQ = normalizeQuestionRecord(q, targetConfigId);
            const qKey = getQuestionKeyFromRecord(normQ);
            const existing = bucket[qKey];
            const prevCount = existing && typeof existing.count === 'number' && existing.count > 0 ? existing.count : 0;
            const prevTotalMs = existing && typeof existing.totalDurationMs === 'number'
              ? existing.totalDurationMs
              : (existing ? (existing.durationMs || 0) * prevCount : 0);
            const count = prevCount + 1;
            const totalDurationMs = prevTotalMs + (normQ.durationMs || 0);
            const avgDurationMs = Math.round(totalDurationMs / count);

            const entry = {
              key: qKey,
              nums: [...normQ.nums],
              op: normQ.op,
              missingIndex: normQ.missingIndex,
              answers: Array.isArray(normQ.answers) ? [...normQ.answers] : [],
              right: normQ.right || 0,
              wrong: normQ.wrong || 0,
              count,
              totalDurationMs,
              durationMs: avgDurationMs,
              updatedAt: session.playedAt || Date.now()
            };
            if (normQ.op !== '?') {
              entry.expected = normQ.expected;
            }
            bucket[qKey] = entry;
          }
        });
      }
    });
    statsMap[compKey] = bucket;
    dirtyQuestionStatsKeys.add(compKey);
    deletedQuestionStatsKeys.delete(compKey);
    questionStatsDirty = true;
    flushQuestionStatsToStorage();
  }
  return { statsMap, compKey, bucket: statsMap[compKey] };
}

function updateQuestionLastPerformance(
  targetUserId,
  targetConfigId,
  qRecord,
  mode = (typeof activeGameMode !== 'undefined' ? activeGameMode : '1min')
) {
  if (!qRecord || !Array.isArray(qRecord.nums) || qRecord.nums.length !== 3) return;
  const normQ = normalizeQuestionRecord(qRecord, targetConfigId);
  const { statsMap, compKey, bucket } = ensureQuestionStatsBucket(targetUserId, targetConfigId, mode);
  const qKey = getQuestionKeyFromRecord(normQ);
  const existing = bucket[qKey];
  const prevCount = existing
    ? (typeof existing.count === 'number' && existing.count > 0 ? existing.count : 1)
    : 0;
  const prevTotalMs = existing
    ? (typeof existing.totalDurationMs === 'number' ? existing.totalDurationMs : (existing.durationMs || 0) * prevCount)
    : 0;
  const count = prevCount + 1;
  const totalDurationMs = prevTotalMs + (normQ.durationMs || 0);
  const avgDurationMs = Math.round(totalDurationMs / count);

  const entry = {
    key: qKey,
    nums: [...normQ.nums],
    op: normQ.op,
    missingIndex: normQ.missingIndex,
    answers: Array.isArray(normQ.answers) ? [...normQ.answers] : [],
    right: normQ.right || 0,
    wrong: normQ.wrong || 0,
    count,
    totalDurationMs,
    durationMs: avgDurationMs,
    updatedAt: Date.now()
  };
  if (normQ.op !== '?') {
    entry.expected = normQ.expected;
  }
  bucket[qKey] = entry;
  statsMap[compKey] = bucket;
  dirtyQuestionStatsKeys.add(compKey);
  deletedQuestionStatsKeys.delete(compKey);
  questionStatsDirty = true;
}

function getTrackedQuestions(
  targetUserId,
  targetConfigId,
  mode = (typeof activeGameMode !== 'undefined' ? activeGameMode : '1min')
) {
  const { bucket } = ensureQuestionStatsBucket(targetUserId, targetConfigId, mode);
  return Object.values(bucket).sort((a, b) => {
    const aMistake = a.wrong > 0 || a.right === 0 ? 1 : 0;
    const bMistake = b.wrong > 0 || b.right === 0 ? 1 : 0;
    if (bMistake !== aMistake) return bMistake - aMistake;
    if (b.wrong !== a.wrong) return b.wrong - a.wrong;
    return (b.durationMs || 0) - (a.durationMs || 0);
  });
}

function saveGameReviewToStorage(gameSession) {
  const map = getGameHistoryMap();
  if (!hasCompactedLegacyHistory) {
    hasCompactedLegacyHistory = true;
    compactAllLegacyHistoryEntries(map);
  }
  const mode = typeof normalizeGameMode === 'function'
    ? normalizeGameMode(gameSession && gameSession.mode)
    : (gameSession && gameSession.mode === 'all' ? 'all' : '1min');
  const key = getHistoryBucketKey(gameSession.userId, gameSession.configId, mode);
  const historyList = Array.isArray(map[key]) ? map[key] : [];
  historyList.unshift(compactSessionForStorage(gameSession));
  map[key] = historyList.slice(0, 20); // Keep last 20 games per user+config+mode
  bestLocalSessionCache.delete(key);
  dirtyGameHistoryKeys.add(key);
  deletedGameHistoryKeys.delete(key);
  persistGameHistoryMap();
}

function deleteUserReviewFromStorage(targetUserId) {
  const map = getGameHistoryMap();
  Object.keys(map).forEach((key) => {
    if (key.startsWith(`${targetUserId}__`)) {
      delete map[key];
      dirtyGameHistoryKeys.delete(key);
      deletedGameHistoryKeys.add(key);
    }
  });
  bestLocalSessionCache.clear();
  persistGameHistoryMap();

  const statsMap = getQuestionStatsMap();
  Object.keys(statsMap).forEach((key) => {
    if (key.startsWith(`${targetUserId}__`)) {
      delete statsMap[key];
      dirtyQuestionStatsKeys.delete(key);
      deletedQuestionStatsKeys.add(key);
    }
  });
  questionStatsDirty = true;
  flushQuestionStatsToStorage(true);
}

function mergeQuestionStatEntry(existing, incoming) {
  if (!existing || typeof existing !== 'object') return incoming;
  if (!incoming || typeof incoming !== 'object') return existing;
  const existingLast = Number(existing.lastPlayed || existing.updatedAt || 0);
  const incomingLast = Number(incoming.lastPlayed || incoming.updatedAt || 0);
  const newer = incomingLast >= existingLast ? incoming : existing;
  const merged = { ...newer };
  ['right', 'wrong', 'attempts'].forEach((k) => {
    if (typeof existing[k] === 'number' || typeof incoming[k] === 'number') {
      merged[k] = (Number(existing[k]) || 0) + (Number(incoming[k]) || 0);
    }
  });
  return merged;
}

function migrateRenamedConfigsInDataMaps(historyMap, statsMap) {
  const historyChangedKeys = [];
  const historyDeletedKeys = [];
  const statsChangedKeys = [];
  const statsDeletedKeys = [];

  if (typeof resolveConfigIdAlias !== 'function') {
    return { historyChangedKeys, historyDeletedKeys, statsChangedKeys, statsDeletedKeys };
  }

  if (historyMap && typeof historyMap === 'object' && !Array.isArray(historyMap)) {
    Object.keys(historyMap).forEach((compKey) => {
      const parsed = parseHistoryBucketKey(compKey);
      if (!parsed) return;
      const { uId, cfgId, mode } = parsed;
      const canonical = resolveConfigIdAlias(cfgId);
      if (canonical === cfgId) return;

      const oldList = Array.isArray(historyMap[compKey]) ? historyMap[compKey] : [];
      const targetKey = getHistoryBucketKey(uId, canonical, mode);
      const targetList = mergeHistoryBucketLists(
        Array.isArray(historyMap[targetKey]) ? historyMap[targetKey] : [],
        oldList.map((s) => (s && typeof s === 'object' ? { ...s, configId: canonical } : s))
      );
      historyMap[targetKey] = targetList;
      delete historyMap[compKey];
      historyChangedKeys.push(targetKey);
      historyDeletedKeys.push(compKey);
    });
  }

  if (statsMap && typeof statsMap === 'object' && !Array.isArray(statsMap)) {
    Object.keys(statsMap).forEach((compKey) => {
      const sep = compKey.indexOf('__');
      if (sep <= 0) return;
      const uId = compKey.slice(0, sep);
      const rest = compKey.slice(sep + 2);
      const isTypeSuffix = rest.endsWith('__type');
      const cfgId = isTypeSuffix ? rest.slice(0, -6) : rest;
      const canonical = resolveConfigIdAlias(cfgId);
      if (canonical === cfgId) return;

      const oldBucket = statsMap[compKey];
      const targetKey = isTypeSuffix ? `${uId}__${canonical}__type` : `${uId}__${canonical}`;
      const targetBucket =
        statsMap[targetKey] && typeof statsMap[targetKey] === 'object' ? { ...statsMap[targetKey] } : {};
      if (oldBucket && typeof oldBucket === 'object') {
        Object.entries(oldBucket).forEach(([qKey, entry]) => {
          targetBucket[qKey] = mergeQuestionStatEntry(targetBucket[qKey], entry);
        });
      }
      statsMap[targetKey] = targetBucket;
      delete statsMap[compKey];
      statsChangedKeys.push(targetKey);
      statsDeletedKeys.push(compKey);
    });
  }

  return { historyChangedKeys, historyDeletedKeys, statsChangedKeys, statsDeletedKeys };
}

function migrateRenamedConfigsInLocalStorage() {
  try {
    const savedActive = localStorage.getItem(STORAGE_KEYS.activeConfigId);
    if (savedActive) {
      const canonical = resolveConfigIdAlias(savedActive);
      if (canonical !== savedActive) {
        localStorage.setItem(STORAGE_KEYS.activeConfigId, canonical);
      }
    }
  } catch (_) {}

  try {
    const rawLandscape = localStorage.getItem(STORAGE_KEYS.landscapeConfigs);
    if (rawLandscape) {
      const parsed = JSON.parse(rawLandscape);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        let changed = false;
        Object.keys(parsed).forEach((k) => {
          const canonical = resolveConfigIdAlias(k);
          if (canonical !== k) {
            parsed[canonical] = Boolean(parsed[canonical] || parsed[k]);
            delete parsed[k];
            changed = true;
          }
        });
        if (changed) {
          landscapeConfigsCache = parsed;
          localStorage.setItem(STORAGE_KEYS.landscapeConfigs, JSON.stringify(parsed));
        }
      }
    }
  } catch (_) {}

  if (!persistentStorageUseFallback) return;

  try {
    const map = parseLocalStorageObject(STORAGE_KEYS.gameHistory);
    if (map) {
      const diff = migrateRenamedConfigsInDataMaps(map, null);
      if (diff.historyChangedKeys.length > 0 || diff.historyDeletedKeys.length > 0) {
        gameHistoryCache = map;
        bestLocalSessionCache.clear();
        localStorage.setItem(STORAGE_KEYS.gameHistory, JSON.stringify(map));
      }
    }
  } catch (_) {}

  try {
    const statsMap = parseLocalStorageObject(STORAGE_KEYS.questionStats);
    if (statsMap) {
      const diff = migrateRenamedConfigsInDataMaps(null, statsMap);
      if (diff.statsChangedKeys.length > 0 || diff.statsDeletedKeys.length > 0) {
        questionStatsCache = statsMap;
        questionStatsDirty = false;
        localStorage.setItem(STORAGE_KEYS.questionStats, JSON.stringify(statsMap));
      }
    }
  } catch (_) {}
}

function applyLegacyWrongPenaltyToAllSession(session, penaltyMs, maxDurationMs, cutoffMs) {
  if (!session || typeof session !== 'object') return false;
  let changed = false;
  if (session.opponent && typeof session.opponent === 'object') {
    if (applyLegacyWrongPenaltyToAllSession(session.opponent, penaltyMs, maxDurationMs, cutoffMs)) {
      changed = true;
    }
  }
  const wrong = typeof session.wrong === 'number' ? session.wrong : 0;
  if (wrong <= 0 || typeof session.durationMs !== 'number' || session.durationMs <= 0 || session.wrongPenaltyApplied) {
    return changed;
  }
  const qList = Array.isArray(session.q) && session.q.length > 0
    ? session.q
    : (Array.isArray(session.questions) && session.questions.length > 0 ? session.questions : null);

  let needsMigration = false;
  if (qList) {
    const sumQ = qList.reduce((sum, item) => {
      const dur = Array.isArray(item) ? Number(item[4]) : Number(item && item.durationMs);
      return sum + (dur || 0);
    }, 0);
    if ((session.durationMs - sumQ) / wrong < 2000) {
      needsMigration = true;
    }
  } else {
    const playedAt = Number(session.playedAt || session.timestamp || 0);
    if (playedAt > 0 && playedAt < cutoffMs) {
      needsMigration = true;
    }
  }

  if (needsMigration) {
    session.durationMs = Math.min(maxDurationMs, session.durationMs + wrong * penaltyMs);
    if (!qList) {
      session.wrongPenaltyApplied = true;
    }
    changed = true;
  }
  return changed;
}

function migrateTimeAttackPenaltyInHistoryMap(map) {
  const penaltyMs = typeof ALL_MODE_WRONG_PENALTY_MS === 'number' ? ALL_MODE_WRONG_PENALTY_MS : 3000;
  const maxDurationMs = typeof ALL_MODE_MAX_DURATION_MS === 'number' ? ALL_MODE_MAX_DURATION_MS : 1800000;
  const cutoffMs = 1795941000000; // 2026-11-29T08:30:00Z
  const changedKeys = [];

  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    return changedKeys;
  }

  Object.keys(map).forEach((compKey) => {
    if (!compKey.endsWith('__all') && !compKey.endsWith('__all_type')) return;
    const list = map[compKey];
    if (!Array.isArray(list)) return;
    let bucketChanged = false;
    list.forEach((session) => {
      if (applyLegacyWrongPenaltyToAllSession(session, penaltyMs, maxDurationMs, cutoffMs)) {
        bucketChanged = true;
      }
    });
    if (bucketChanged) {
      changedKeys.push(compKey);
    }
  });

  return changedKeys;
}

function migrateTimeAttackPenaltyInLocalStorage() {
  if (!persistentStorageUseFallback) return false;
  try {
    const map = parseLocalStorageObject(STORAGE_KEYS.gameHistory);
    if (!map) return false;
    const changedKeys = migrateTimeAttackPenaltyInHistoryMap(map);
    if (changedKeys.length > 0) {
      gameHistoryCache = map;
      bestLocalSessionCache.clear();
      localStorage.setItem(STORAGE_KEYS.gameHistory, JSON.stringify(map));
      return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}
