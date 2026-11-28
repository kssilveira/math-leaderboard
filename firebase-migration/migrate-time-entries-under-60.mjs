#!/usr/bin/env node
/**
 * Deletes Time Attack (/timeLeaderboards and /timeReplays) entries in Firebase RTDB
 * whose question count is strictly less than 60 (as well as orphaned /timeReplays
 * entries with fewer than 60 completed questions).
 *
 * Usage:
 *   node firebase-migration/migrate-time-entries-under-60.mjs --dry-run
 *   FIREBASE_AUTH_TOKEN=<oauth2_token> node firebase-migration/migrate-time-entries-under-60.mjs --apply
 *   FIREBASE_DB_SECRET=<db_secret> node firebase-migration/migrate-time-entries-under-60.mjs --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIREBASE_DB_URL = 'https://math-leaderboard-122f4-default-rtdb.europe-west1.firebasedatabase.app';
const MIN_TARGET_COUNT = 60;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isApply = process.argv.includes('--apply');

function buildAuthQuery() {
  if (process.env.FIREBASE_AUTH_TOKEN) {
    return `?access_token=${encodeURIComponent(process.env.FIREBASE_AUTH_TOKEN)}`;
  }
  if (process.env.FIREBASE_DB_SECRET) {
    return `?auth=${encodeURIComponent(process.env.FIREBASE_DB_SECRET)}`;
  }
  return '';
}

function appendAuthQuery(pathname, authQuery = '') {
  if (!authQuery) return pathname;
  const sep = pathname.includes('?') ? '&' : '?';
  return `${pathname}${sep}${authQuery.slice(1)}`;
}

async function fetchJson(pathname, authQuery = '') {
  const res = await fetch(`${FIREBASE_DB_URL}${appendAuthQuery(pathname, authQuery)}`);
  if (!res.ok) {
    throw new Error(`GET ${pathname} failed: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

function getEntryTargetCount(entry) {
  if (!entry || typeof entry !== 'object') return 0;
  return Number(entry.targetCount ?? entry.right ?? 0);
}

function getReplayCompletedCount(replay) {
  const qList = replay && Array.isArray(replay.q) ? replay.q : [];
  return qList.filter((item) => Array.isArray(item) && item[6] !== 0).length;
}

function collectDeletions(lbData, rpData) {
  const patch = {};
  const deletions = [];
  let keptCount = 0;

  for (const [configId, usersObj] of Object.entries(lbData)) {
    if (!usersObj || typeof usersObj !== 'object') continue;
    for (const [userId, entry] of Object.entries(usersObj)) {
      const targetCount = getEntryTargetCount(entry);
      if (!Number.isFinite(targetCount) || targetCount < MIN_TARGET_COUNT) {
        patch[`timeLeaderboards/${configId}/${userId}`] = null;
        const hasReplay = Boolean(rpData[configId] && rpData[configId][userId]);
        if (hasReplay) {
          patch[`timeReplays/${configId}/${userId}`] = null;
        }
        deletions.push({
          configId,
          userId,
          username: entry && entry.username ? entry.username : '',
          targetCount: Number.isFinite(targetCount) ? targetCount : null,
          durationMs: entry && typeof entry.durationMs === 'number' ? entry.durationMs : null,
          deleteReplay: hasReplay,
          reason: 'targetCount < 60',
        });
      } else {
        keptCount += 1;
      }
    }
  }

  for (const [configId, replaysObj] of Object.entries(rpData)) {
    if (!replaysObj || typeof replaysObj !== 'object') continue;
    for (const [userId, replay] of Object.entries(replaysObj)) {
      const hasBoardEntry = Boolean(lbData[configId] && lbData[configId][userId]);
      if (hasBoardEntry) continue;
      const completedCount = getReplayCompletedCount(replay);
      if (completedCount < MIN_TARGET_COUNT) {
        patch[`timeReplays/${configId}/${userId}`] = null;
        deletions.push({
          configId,
          userId,
          username: '',
          targetCount: completedCount,
          durationMs: null,
          deleteReplay: true,
          reason: 'orphan replay < 60',
        });
      }
    }
  }

  return { patch, deletions, keptCount };
}

async function main() {
  const authQuery = buildAuthQuery();
  if (isApply && !authQuery) {
    console.error('Error: --apply requires FIREBASE_AUTH_TOKEN (OAuth2 access token) or FIREBASE_DB_SECRET.');
    process.exit(1);
  }

  console.log(`Fetching /timeLeaderboards.json and /timeReplays.json from ${FIREBASE_DB_URL}...`);
  const [timeLeaderboards, timeReplays] = await Promise.all([
    fetchJson('/timeLeaderboards.json', authQuery),
    fetchJson('/timeReplays.json', authQuery),
  ]);

  const lbData = timeLeaderboards && typeof timeLeaderboards === 'object' ? timeLeaderboards : {};
  const rpData = timeReplays && typeof timeReplays === 'object' ? timeReplays : {};

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(__dirname, `backup-time-under-60-${timestamp}.json`);
  fs.writeFileSync(backupPath, JSON.stringify({ timeLeaderboards: lbData, timeReplays: rpData }, null, 2));
  console.log(`Backup written to ${backupPath}`);

  const { patch, deletions, keptCount } = collectDeletions(lbData, rpData);
  const patchKeys = Object.keys(patch);

  if (patchKeys.length === 0) {
    console.log(`No Time Attack entries with < ${MIN_TARGET_COUNT} questions found (${keptCount} kept).`);
    return;
  }

  const patchPath = path.join(__dirname, 'time-under-60-patch.json');
  fs.writeFileSync(patchPath, JSON.stringify(patch, null, 2));
  console.log(`Root multi-path PATCH written to ${patchPath} (${patchKeys.length} paths to delete, ${keptCount} leaderboard entries kept).`);
  console.table(deletions);

  if (!isApply) {
    console.log('\nDry-run complete. To apply atomically to Firebase RTDB, run:');
    console.log('  FIREBASE_AUTH_TOKEN=<oauth2_access_token> node firebase-migration/migrate-time-entries-under-60.mjs --apply');
    return;
  }

  console.log('\nApplying atomic multi-path PATCH to /.json ...');
  const patchRes = await fetch(`${FIREBASE_DB_URL}/.json${authQuery}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!patchRes.ok) {
    const errText = await patchRes.text();
    throw new Error(`PATCH /.json failed: ${patchRes.status} ${patchRes.statusText} — ${errText}`);
  }

  const [afterLb, afterRp] = await Promise.all([
    fetchJson('/timeLeaderboards.json', authQuery),
    fetchJson('/timeReplays.json', authQuery),
  ]);
  const remaining = collectDeletions(
    afterLb && typeof afterLb === 'object' ? afterLb : {},
    afterRp && typeof afterRp === 'object' ? afterRp : {}
  );
  if (remaining.deletions.length > 0) {
    console.warn(`Warning: ${remaining.deletions.length} entries with < ${MIN_TARGET_COUNT} questions remain:`);
    console.table(remaining.deletions);
    process.exitCode = 1;
  } else {
    console.log(`Migration applied and verified: 0 entries with < ${MIN_TARGET_COUNT} questions remain (${remaining.keptCount} kept).`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
