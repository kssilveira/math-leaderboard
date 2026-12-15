import {
  resolveConfigIdAlias,
  formatConfigId,
  formatDurationMs,
} from './lib/config-labels.js';

export const config = {
  matcher: ['/', '/index.html'],
};

const CANONICAL_APP_URL = 'https://kssilveira.github.io/math-leaderboard/';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function normalizeOgMode(raw) {
  if (raw === 'all_type' || raw === '1min_type' || raw === 'all') return raw;
  return '1min';
}

function decodeReplaySummary(encoded) {
  try {
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    if (!payload || !Array.isArray(payload.q) || payload.q.length === 0) return null;

    const totalMs = payload.q.reduce((sum, q) => sum + (Number(q[4]) || 0), 0);
    const avgSec = (totalMs / payload.q.length / 1000).toFixed(1);

    const mode = normalizeOgMode(payload.m);
    const isAll = mode === 'all' || mode === 'all_type';
    const isTyped = mode === '1min_type' || mode === 'all_type';
    const targetCount = isAll ? (Number(payload.n || payload.r) || payload.q.length) : undefined;
    const durationMs = Number(payload.d) || totalMs;

    let opponent = null;
    if (payload.o && typeof payload.o === 'object') {
      opponent = {
        username: String(payload.o.u || 'Opponent'),
        score: Number(payload.o.s) || 0,
        right: Number(payload.o.r) || 0,
        wrong: Number(payload.o.w) || 0,
        durationMs: Number(payload.o.d) || 0,
      };
    }

    return {
      username: String(payload.u || 'Player'),
      mode,
      isAll,
      isTyped,
      targetCount,
      durationMs,
      score: Number(payload.s) || 0,
      right: Number(payload.r) || 0,
      wrong: Number(payload.w) || 0,
      avgSec,
      opponent,
    };
  } catch (_) {
    return null;
  }
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const replayParam = url.searchParams.get('replay');
  const rawConfigParam = url.searchParams.get('config');
  const configParam = rawConfigParam ? resolveConfigIdAlias(rawConfigParam) : null;
  const userParam = url.searchParams.get('user');
  const uParam = url.searchParams.get('u');
  const rawStatsParam = url.searchParams.get('stats');
  const isStatsPage = Boolean(rawStatsParam && rawStatsParam !== '0' && rawStatsParam !== 'false');
  const rawModeParam = url.searchParams.get('mode');
  const hasExplicitMode =
    rawModeParam === '1min' ||
    rawModeParam === 'all' ||
    rawModeParam === '1min_type' ||
    rawModeParam === 'all_type';
  const modeParam = normalizeOgMode(rawModeParam);
  const modeIsAll = modeParam === 'all' || modeParam === 'all_type';
  const modeIsTyped = modeParam === '1min_type' || modeParam === 'all_type';
  const origin = url.origin;

  let ogTitle =
    modeIsAll
      ? `1-Minute Quiz — Time Attack (60 Qs)${modeIsTyped ? ' Typed' : ''} Leaderboards`
      : `1-Minute Quiz — ${modeIsTyped ? 'Typed ' : ''}Global Leaderboards`;
  let ogDesc =
    'Mobile quiz game with 60s sprints & Time Attack (60 Qs) across Math, Geography, Language, Study & Other — with replays, ghost races, and global leaderboards.';
  let ogImage =
    modeParam !== '1min'
      ? `${origin}/api/og?mode=${encodeURIComponent(modeParam)}&v=4`
      : `${origin}/api/og?v=4`;
  let targetUrl = CANONICAL_APP_URL + url.search;

  if (replayParam) {
    const summary = decodeReplaySummary(replayParam);
    ogImage = `${origin}/api/og?replay=${encodeURIComponent(replayParam)}`;
    if (summary) {
      const typedSuffix = summary.isTyped ? ' (Typed)' : '';
      if (summary.opponent) {
        const opp = summary.opponent;
        if (summary.isAll) {
          const myTime = formatDurationMs(summary.durationMs);
          const oppTime = formatDurationMs(opp.durationMs);
          const diffMs = summary.durationMs - opp.durationMs;
          if (diffMs < 0) {
            ogTitle = `${summary.username} beat ${opp.username} (${myTime} vs ${oppTime}) in Time Attack${typedSuffix}!`;
          } else if (diffMs === 0) {
            ogTitle = `${summary.username} tied with ${opp.username} (${myTime}) in Time Attack${typedSuffix}!`;
          } else {
            ogTitle = `${summary.username} vs ${opp.username} (${myTime} vs ${oppTime}) in Time Attack${typedSuffix}!`;
          }
          ogDesc = `Watch Time Attack${typedSuffix} Ghost Race (${summary.targetCount} Qs): ${summary.username} (${myTime}, ${summary.wrong} wrong) vs ${opp.username} (${oppTime}, ${opp.wrong} wrong).`;
        } else {
          const diff = summary.score - opp.score;
          if (diff > 0) {
            ogTitle = `${summary.username} beat ${opp.username} (${summary.score} to ${opp.score}) in 1-Min Quiz${typedSuffix}!`;
          } else if (diff === 0) {
            ogTitle = `${summary.username} tied with ${opp.username} (${summary.score} to ${opp.score}) in 1-Min Quiz${typedSuffix}!`;
          } else {
            ogTitle = `${summary.username} vs ${opp.username} (${summary.score} to ${opp.score}) in 1-Min Quiz${typedSuffix}!`;
          }
          ogDesc = `Watch Ghost Race${typedSuffix} replay: ${summary.username} (${summary.right} right · ${summary.wrong} wrong) vs ${opp.username} (${opp.right} right · ${opp.wrong} wrong).`;
        }
      } else if (summary.isAll) {
        const myTime = formatDurationMs(summary.durationMs);
        ogTitle = `${summary.username} finished ${summary.targetCount} Qs in ${myTime} — Time Attack${typedSuffix}!`;
        ogDesc = `Watch Time Attack${typedSuffix} replay: ${summary.right}/${summary.targetCount} right · ${summary.wrong} wrong · ${summary.avgSec}s avg per question.`;
      } else {
        ogTitle = `${summary.username} scored ${summary.score} in 1-Min Quiz${typedSuffix}!`;
        ogDesc = `Watch${typedSuffix} replay: ${summary.right} right · ${summary.wrong} wrong · ${summary.avgSec}s avg per question.`;
      }
    }
  } else if (userParam) {
    const playerName = uParam || 'Player';
    const typedSuffix = modeIsTyped ? ' (Typed)' : '';
    ogTitle = modeIsAll
      ? `${playerName}'s Time Attack${typedSuffix} Ranks — 1-Minute Quiz`
      : `${playerName}'s Ranks & Scores${typedSuffix} — 1-Minute Quiz`;
    ogDesc = modeIsAll
      ? `See ${playerName}'s global Time Attack (60 Qs)${typedSuffix} ranks and fastest times across Math, Geography, Language, Study & Other.`
      : `See ${playerName}'s global leaderboard ranks${typedSuffix} and best scores across Math, Geography, Language, Study & Other.`;
    const imgParams = new URLSearchParams();
    imgParams.set('user', userParam);
    if (uParam) imgParams.set('u', uParam);
    if (modeParam !== '1min') imgParams.set('mode', modeParam);
    ogImage = `${origin}/api/og?${imgParams.toString()}`;
  } else if (isStatsPage) {
    const modeLabel = hasExplicitMode
      ? (modeIsAll
          ? (modeIsTyped ? ' (Time Attack · Typed)' : ' (Time Attack)')
          : (modeIsTyped ? ' (1-Min · Typed)' : ' (1-Min)'))
      : '';
    ogTitle = `Global Stats${modeLabel} — 1-Minute Quiz`;
    ogDesc = 'Live global stats across Math, Geography, Language, Study & Other — active leaderboards, unique players, ranked entries, accuracy, and top games.';
    ogImage = hasExplicitMode
      ? `${origin}/api/og?stats=1&mode=${encodeURIComponent(modeParam)}`
      : `${origin}/api/og?stats=1`;
  } else if (configParam) {
    const cfgLabel = formatConfigId(configParam);
    const typedSuffix = modeIsTyped ? ' (Typed)' : '';
    const modeQuery = modeParam !== '1min' ? `&mode=${encodeURIComponent(modeParam)}` : '';
    if (modeIsAll) {
      ogTitle = `Time Attack (60 Qs)${typedSuffix} — ${cfgLabel} Leaderboard`;
      ogDesc = `Compete for the fastest time to answer 60 questions on ${cfgLabel}${typedSuffix} in 1-Minute Quiz!`;
      ogImage = `${origin}/api/og?config=${encodeURIComponent(configParam)}${modeQuery}`;
    } else {
      ogTitle = `1-Minute Quiz${typedSuffix} — ${cfgLabel} Leaderboard`;
      ogDesc = `Compete on the ${cfgLabel} 60-second${typedSuffix} global leaderboard in 1-Minute Quiz!`;
      ogImage = `${origin}/api/og?config=${encodeURIComponent(configParam)}${modeQuery}`;
    }
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escapeHtml(ogTitle)}">
  <meta property="og:description" content="${escapeHtml(ogDesc)}">
  <meta property="og:url" content="${escapeHtml(url.href)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(ogTitle)}">
  <meta name="twitter:description" content="${escapeHtml(ogDesc)}">
  <meta name="twitter:image" content="${escapeHtml(ogImage)}">
  <title>${escapeHtml(ogTitle)}</title>
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</head>
<body>
  <p>Redirecting to <a href="${escapeHtml(targetUrl)}">1-Minute Quiz</a>...</p>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  });
}
