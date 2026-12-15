import {
  FIREBASE_BASE_URL,
  h,
  mergeLeaderboardsWithAliases,
  mergeTimeLeaderboardsWithAliases,
  getConfigCategory,
  getCategoryIcon,
  truncateText,
} from './common.js';
import { formatConfigId, resolveConfigIdAlias } from '../config-labels.js';

const OG_STATS_MODES = [
  { key: '1min', label: '⏱️ 1-Min', isAll: false },
  { key: 'all', label: '🏁 60 Qs', isAll: true },
  { key: '1min_type', label: '⌨️ 1-Min Typed', isAll: false },
  { key: 'all_type', label: '⌨️ 60 Qs Typed', isAll: true },
];

const OG_STATS_CATEGORIES = [
  { key: 'math', icon: '🔢', label: 'Math' },
  { key: 'geo', icon: '🌍', label: 'Geo' },
  { key: 'lang', icon: '💬', label: 'Lang' },
  { key: 'study', icon: '🎓', label: 'Study' },
  { key: 'other', icon: '🧩', label: 'Other' },
];

function normalizeStatsOgMode(raw) {
  if (raw === '1min' || raw === 'all' || raw === '1min_type' || raw === 'all_type') {
    return raw;
  }
  return 'all_modes';
}

function fmtNum(val) {
  return Number(val || 0).toLocaleString('en-US');
}

function fmtTotalTime(ms) {
  const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const totalMin = Math.floor(totalSec / 60);
  if (totalMin < 60) return `${totalMin}m`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function computeGlobalStatsFromMaps({
  boardsByMode = {},
  cloudConfigs = null,
  modeFilter = 'all_modes',
  now = Date.now(),
} = {}) {
  const resolvedMode = normalizeStatsOgMode(modeFilter);
  const dayMs = 24 * 60 * 60 * 1000;
  const uniqueUsers = new Set();
  const activeUsers30d = new Set();
  const uniqueGames = new Set();
  const gameAgg = new Map();
  const catAgg = new Map();

  OG_STATS_CATEGORIES.forEach((c) => {
    catAgg.set(c.key, {
      key: c.key,
      icon: c.icon,
      label: c.label,
      activeBoards: 0,
      entries: 0,
      uniqueUsers: new Set(),
    });
  });

  const defaultMathId = 'cfg_add-sub_0_10_0_10_0_20';
  const customMathSet = new Set();
  if (cloudConfigs && typeof cloudConfigs === 'object') {
    Object.keys(cloudConfigs).forEach((k) => {
      const cid = resolveConfigIdAlias(k);
      if (cid && cid !== defaultMathId && getConfigCategory(cid) === 'math') {
        customMathSet.add(cid);
      }
    });
  }

  let activeLeaderboards = 0;
  let totalEntries = 0;
  let replayEntries = 0;
  let flawlessEntries = 0;
  let totalRight = 0;
  let totalWrong = 0;
  let totalDurationMs = 0;

  const modeBreakdown = OG_STATS_MODES.map((mDef) => {
    const boardMap = boardsByMode[mDef.key] || {};
    const include = resolvedMode === 'all_modes' || resolvedMode === mDef.key;
    let modeBoards = 0;
    let modeEntries = 0;
    const modeUsers = new Set();

    Object.entries(boardMap).forEach(([cfgId, boardObj]) => {
      if (!boardObj || typeof boardObj !== 'object') return;
      const entries = Object.values(boardObj).filter((e) =>
        mDef.isAll
          ? Boolean(e && typeof e.durationMs === 'number' && e.durationMs > 0)
          : Boolean(e && typeof e.score === 'number')
      );
      if (entries.length === 0) return;

      modeBoards += 1;
      modeEntries += entries.length;
      entries.forEach((e) => {
        if (e.userId) modeUsers.add(e.userId);
      });

      if (!include) return;

      activeLeaderboards += 1;
      uniqueGames.add(cfgId);
      totalEntries += entries.length;

      const catKey = getConfigCategory(cfgId);
      const catEntry = catAgg.get(catKey);
      if (catEntry) {
        catEntry.activeBoards += 1;
        catEntry.entries += entries.length;
      }

      let g = gameAgg.get(cfgId);
      if (!g) {
        g = {
          cfgId,
          category: catKey,
          label: formatConfigId(cfgId),
          uniqueUsers: new Set(),
          entries: 0,
        };
        gameAgg.set(cfgId, g);
      }
      g.entries += entries.length;

      entries.forEach((e) => {
        const right = typeof e.right === 'number'
          ? e.right
          : (mDef.isAll ? Number(e.targetCount || 60) : Math.max(0, Number(e.score || 0)));
        const wrong = typeof e.wrong === 'number' && e.wrong >= 0 ? e.wrong : 0;
        const durMs = typeof e.durationMs === 'number' && e.durationMs > 0
          ? e.durationMs
          : (mDef.isAll ? 0 : 60000);
        const hasRep = Boolean(
          e.hasReplay ||
            (Array.isArray(e.questions) && e.questions.length > 0) ||
            (Array.isArray(e.q) && e.q.length > 0)
        );
        if (hasRep) replayEntries += 1;
        if (wrong === 0) flawlessEntries += 1;
        totalRight += right;
        totalWrong += wrong;
        totalDurationMs += durMs;

        if (e.userId) {
          uniqueUsers.add(e.userId);
          g.uniqueUsers.add(e.userId);
          if (catEntry) catEntry.uniqueUsers.add(e.userId);
          if (typeof e.updatedAt === 'number' && e.updatedAt > 0 && now - e.updatedAt <= 30 * dayMs) {
            activeUsers30d.add(e.userId);
          }
        }
      });
    });

    return {
      key: mDef.key,
      label: mDef.label,
      activeBoards: modeBoards,
      uniquePlayers: modeUsers.size,
      entries: modeEntries,
    };
  });

  const totalAnswers = totalRight + totalWrong;
  const accuracyPct = totalAnswers > 0 ? Math.round((totalRight / totalAnswers) * 1000) / 10 : 0;

  const categoryBreakdown = OG_STATS_CATEGORIES.map((c) => {
    const agg = catAgg.get(c.key);
    return {
      key: c.key,
      icon: c.icon,
      label: c.label,
      activeBoards: agg ? agg.activeBoards : 0,
      uniquePlayers: agg ? agg.uniqueUsers.size : 0,
      entries: agg ? agg.entries : 0,
    };
  });

  const topGames = Array.from(gameAgg.values())
    .map((g) => ({
      cfgId: g.cfgId,
      category: g.category,
      label: g.label,
      uniquePlayers: g.uniqueUsers.size,
      entries: g.entries,
    }))
    .sort((a, b) => {
      if (b.uniquePlayers !== a.uniquePlayers) return b.uniquePlayers - a.uniquePlayers;
      return b.entries - a.entries;
    })
    .slice(0, 4);

  return {
    modeFilter: resolvedMode,
    activeLeaderboards,
    uniqueGamesPlayed: uniqueGames.size,
    customMathConfigs: customMathSet.size,
    uniquePlayers: uniqueUsers.size,
    activePlayers30d: activeUsers30d.size,
    totalEntries,
    replayEntries,
    flawlessEntries,
    totalAnswers,
    accuracyPct,
    totalDurationMs,
    modeBreakdown,
    categoryBreakdown,
    topGames,
  };
}

export async function fetchGlobalStatsForOg(modeFilter = 'all_modes') {
  const resolvedMode = normalizeStatsOgMode(modeFilter);
  try {
    const [res1Min, resAll, res1MinType, resAllType, resConfigs] = await Promise.all([
      fetch(`${FIREBASE_BASE_URL}/leaderboards.json`).catch(() => null),
      fetch(`${FIREBASE_BASE_URL}/timeLeaderboards.json`).catch(() => null),
      fetch(`${FIREBASE_BASE_URL}/typedLeaderboards.json`).catch(() => null),
      fetch(`${FIREBASE_BASE_URL}/typedTimeLeaderboards.json`).catch(() => null),
      fetch(`${FIREBASE_BASE_URL}/configs.json`).catch(() => null),
    ]);

    const boards1Min = res1Min && res1Min.ok ? mergeLeaderboardsWithAliases(await res1Min.json()) : {};
    const boardsAll = resAll && resAll.ok ? mergeTimeLeaderboardsWithAliases(await resAll.json()) : {};
    const boards1MinType = res1MinType && res1MinType.ok ? mergeLeaderboardsWithAliases(await res1MinType.json()) : {};
    const boardsAllType = resAllType && resAllType.ok ? mergeTimeLeaderboardsWithAliases(await resAllType.json()) : {};
    const cloudConfigs = resConfigs && resConfigs.ok ? await resConfigs.json() : null;

    return computeGlobalStatsFromMaps({
      boardsByMode: {
        '1min': boards1Min,
        all: boardsAll,
        '1min_type': boards1MinType,
        all_type: boardsAllType,
      },
      cloudConfigs,
      modeFilter: resolvedMode,
    });
  } catch (_) {
    return computeGlobalStatsFromMaps({ modeFilter: resolvedMode });
  }
}

export function renderStatsCard(stats = {}) {
  const modeFilter = normalizeStatsOgMode(stats.modeFilter);
  const modeBadgeLabel = {
    all_modes: 'GLOBAL STATS',
    '1min': 'GLOBAL STATS · 1-MIN',
    all: 'GLOBAL STATS · 60 QS',
    '1min_type': 'GLOBAL STATS · TYPED',
    all_type: 'GLOBAL STATS · 60 QS TYPED',
  }[modeFilter];

  const kpiTile = (label, value, sub, highlight = true) =>
    h(
      'div',
      {
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        border: highlight ? '2px solid #bfd7fb' : '1px solid #dbe2ea',
        borderRadius: '18px',
        padding: '16px 18px',
        gap: '4px',
      },
      [
        h(
          'span',
          {
            fontSize: '13px',
            fontWeight: 800,
            color: '#627084',
            textTransform: 'uppercase',
          },
          label
        ),
        h(
          'span',
          {
            fontSize: '40px',
            fontWeight: 900,
            color: highlight ? '#1264e1' : '#1b222c',
            lineHeight: 1.08,
          },
          String(value)
        ),
        h(
          'span',
          {
            fontSize: '13px',
            fontWeight: 700,
            color: '#627084',
          },
          sub
        ),
      ]
    );

  const replayPct = stats.totalEntries > 0
    ? Math.round((stats.replayEntries / stats.totalEntries) * 100)
    : 0;

  const modeRows = (stats.modeBreakdown || OG_STATS_MODES.map((m) => ({ ...m, activeBoards: 0, entries: 0 })));
  const catRows = (stats.categoryBreakdown || OG_STATS_CATEGORIES.map((c) => ({ ...c, activeBoards: 0, entries: 0 })));
  const maxCatEntries = Math.max(1, ...catRows.map((c) => c.entries || 0));
  const topGames = Array.isArray(stats.topGames) ? stats.topGames : [];

  return h(
    'div',
    {
      width: '1200px',
      height: '630px',
      display: 'flex',
      padding: '32px 42px',
      backgroundColor: '#eef3f9',
      fontFamily: 'sans-serif',
      gap: '28px',
    },
    [
      // Left Column: Header + 2x2 KPI Grid + Mode Summary Strip
      h(
        'div',
        {
          width: '545px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '14px',
        },
        [
          h(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            },
            [
              h(
                'span',
                { fontSize: '36px', fontWeight: 900, color: '#1b222c' },
                '1-Min Quiz'
              ),
              h(
                'span',
                {
                  fontSize: '13px',
                  fontWeight: 800,
                  color: '#ffffff',
                  backgroundColor: '#1264e1',
                  padding: '6px 14px',
                  borderRadius: '999px',
                  whiteSpace: 'nowrap',
                },
                modeBadgeLabel
              ),
            ]
          ),
          h(
            'div',
            { display: 'flex', gap: '12px', flex: 1 },
            [
              kpiTile(
                'Leaderboards',
                fmtNum(stats.activeLeaderboards),
                `${fmtNum(stats.uniqueGamesPlayed)} games · ${fmtNum(stats.customMathConfigs)} custom`,
                true
              ),
              kpiTile(
                'Users',
                fmtNum(stats.uniquePlayers),
                `${fmtNum(stats.activePlayers30d)} active in last 30d`,
                true
              ),
            ]
          ),
          h(
            'div',
            { display: 'flex', gap: '12px', flex: 1 },
            [
              kpiTile(
                'Ranked Entries',
                fmtNum(stats.totalEntries),
                `${fmtNum(stats.replayEntries)} replays (${replayPct}%) · ${fmtNum(stats.flawlessEntries)} 0W`,
                true
              ),
              kpiTile(
                'Best-Run Answers',
                fmtNum(stats.totalAnswers),
                `${stats.accuracyPct || 0}% accuracy · ${fmtTotalTime(stats.totalDurationMs)}`,
                false
              ),
            ]
          ),
          h(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#ffffff',
              border: '1px solid #dbe2ea',
              borderRadius: '14px',
              padding: '11px 14px',
              gap: '8px',
            },
            modeRows.map((m) =>
              h(
                'div',
                {
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '2px',
                  backgroundColor: modeFilter === m.key ? '#e8f1fd' : '#f8fafc',
                  borderRadius: '10px',
                  padding: '7px 6px',
                },
                [
                  h(
                    'span',
                    {
                      fontSize: '12px',
                      fontWeight: 800,
                      color: modeFilter === m.key ? '#1264e1' : '#475569',
                      whiteSpace: 'nowrap',
                    },
                    m.label
                  ),
                  h(
                    'span',
                    {
                      fontSize: '16px',
                      fontWeight: 900,
                      color: '#1b222c',
                    },
                    `${fmtNum(m.entries)} entries`
                  ),
                ]
              )
            )
          ),
        ]
      ),
      // Right Column: Topic Breakdown & Most Popular Games
      h(
        'div',
        {
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#ffffff',
          border: '1px solid #dbe2ea',
          borderRadius: '22px',
          padding: '22px 24px',
          justifyContent: 'space-between',
          gap: '12px',
        },
        [
          h(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              gap: '9px',
            },
            [
              h(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                },
                [
                  h(
                    'span',
                    { fontSize: '21px', fontWeight: 800, color: '#1b222c' },
                    'Topics Breakdown'
                  ),
                  h(
                    'span',
                    {
                      fontSize: '13px',
                      fontWeight: 800,
                      color: '#1264e1',
                      backgroundColor: '#e8f1fd',
                      padding: '4px 11px',
                      borderRadius: '999px',
                    },
                    `${fmtNum(stats.activeLeaderboards)} Active Boards`
                  ),
                ]
              ),
              ...catRows.map((c) => {
                const fillPct = c.entries > 0 ? Math.max(4, Math.round((c.entries / maxCatEntries) * 100)) : 0;
                return h(
                  'div',
                  {
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    backgroundColor: '#f8fafc',
                    borderRadius: '10px',
                    padding: '7px 12px',
                  },
                  [
                    h(
                      'div',
                      {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      },
                      [
                        h(
                          'span',
                          { fontSize: '15px', fontWeight: 800, color: '#1b222c' },
                          `${c.icon} ${c.label}`
                        ),
                        h(
                          'span',
                          { fontSize: '13px', fontWeight: 700, color: '#627084' },
                          `${fmtNum(c.activeBoards)} boards · ${fmtNum(c.uniquePlayers)}p · ${fmtNum(c.entries)} entries`
                        ),
                      ]
                    ),
                    h(
                      'div',
                      {
                        display: 'flex',
                        width: '100%',
                        height: '6px',
                        backgroundColor: '#e2e8f0',
                        borderRadius: '999px',
                        overflow: 'hidden',
                      },
                      [
                        h(
                          'div',
                          {
                            width: `${fillPct}%`,
                            height: '6px',
                            backgroundColor: '#1264e1',
                            borderRadius: '999px',
                          },
                          ''
                        ),
                      ]
                    ),
                  ]
                );
              }),
            ]
          ),
          h(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              gap: '7px',
            },
            [
              h(
                'span',
                { fontSize: '18px', fontWeight: 800, color: '#1b222c' },
                'Most Popular Games'
              ),
              ...(topGames.length > 0
                ? topGames.map((g, idx) => {
                    const icon = getCategoryIcon(g.category);
                    const hasEmoji = /^(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}])/u.test(g.label);
                    const display = hasEmoji ? g.label : `${icon} ${g.label}`;
                    return h(
                      'div',
                      {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: idx === 0 ? '#e8f1fd' : '#f8fafc',
                        borderRadius: '10px',
                        padding: '8px 12px',
                      },
                      [
                        h(
                          'span',
                          {
                            fontSize: '15px',
                            fontWeight: 800,
                            color: idx === 0 ? '#1264e1' : '#1b222c',
                          },
                          `#${idx + 1} ${truncateText(display, 32)}`
                        ),
                        h(
                          'span',
                          {
                            fontSize: '14px',
                            fontWeight: 800,
                            color: '#1264e1',
                          },
                          `${fmtNum(g.uniquePlayers)}p · ${fmtNum(g.entries)} entries`
                        ),
                      ]
                    );
                  })
                : [
                    h(
                      'div',
                      {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: '#f8fafc',
                        borderRadius: '10px',
                        padding: '12px',
                        fontSize: '14px',
                        fontWeight: 700,
                        color: '#627084',
                      },
                      'Play any quiz to populate global stats!'
                    ),
                  ]),
            ]
          ),
        ]
      ),
    ]
  );
}
