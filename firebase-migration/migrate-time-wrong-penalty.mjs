#!/usr/bin/env node
/**
 * Migrates existing Time Attack (/timeLeaderboards) entries in Firebase RTDB
 * to include the +3s (3000ms) penalty per wrong answer.
 *
 * Usage:
 *   node firebase-migration/migrate-time-wrong-penalty.mjs --dry-run
 *   node firebase-migration/migrate-time-wrong-penalty.mjs --dry-run --cutoff-ms=1795941000000
 *   FIREBASE_AUTH_TOKEN=<oauth2_token> node firebase-migration/migrate-time-wrong-penalty.mjs --apply
 *   FIREBASE_DB_SECRET=<db_secret> node firebase-migration/migrate-time-wrong-penalty.mjs --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIREBASE_DB_URL = 'https://math-leaderboard-122f4-default-rtdb.europe-west1.firebasedatabase.app';
const WRONG_PENALTY_MS = 3000;
const MAX_DURATION_MS = 1800000;
const UNPENALIZED_DIFF_PER_WRONG_THRESHOLD_MS = 2000;
const DEFAULT_CUTOFF_MS = Date.parse('2026-11-29T08:30:00Z');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isApply = process.argv.includes('--apply');

function parseCutoffMs() {
  const arg = process.argv.find((a) => a.startsWith('--cutoff-ms='));
  if (!arg) return DEFAULT_CUTOFF_MS;
  const val = Number(arg.slice('--cutoff-ms='.length));
  if (!Number.isFinite(val) || val <= 0) {
    throw new Error(`Invalid --cutoff-ms value: ${arg}`);
  }
  return val;
}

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

function collectMigrations(lbData, rpData, cutoffMs = DEFAULT_CUTOFF_MS) {
  const patch = {};
  const updates = [];
  let keptCount = 0;

  for (const [configId, usersObj] of Object.entries(lbData)) {
    if (!usersObj || typeof usersObj !== 'object') continue;
    for (const [userId, entry] of Object.entries(usersObj)) {
      if (!entry || typeof entry !== 'object') continue;
      const wrong = typeof entry.wrong === 'number' ? entry.wrong : 0;
      const oldDurationMs = entry.durationMs;

      if (wrong <= 0 || typeof oldDurationMs !== 'number' || oldDurationMs <= 0) {
        keptCount += 1;
        continue;
      }

      const replay = rpData[configId] && rpData[configId][userId];
      const qList = replay && Array.isArray(replay.q) ? replay.q : null;

      let needsMigration = false;
      let diffPerWrongBefore = null;
      let diffPerWrongAfter = null;

      if (qList && qList.length > 0) {
        const sumQ = qList.reduce((sum, item) => sum + (Array.isArray(item) ? Number(item[4]) || 0 : 0), 0);
        diffPerWrongBefore = Math.round((oldDurationMs - sumQ) / wrong);
        needsMigration = diffPerWrongBefore < UNPENALIZED_DIFF_PER_WRONG_THRESHOLD_MS;
      } else {
        needsMigration = typeof entry.updatedAt === 'number' && entry.updatedAt < cutoffMs;
      }

      if (!needsMigration) {
        keptCount += 1;
        continue;
      }

      const penaltyMs = wrong * WRONG_PENALTY_MS;
      const newDurationMs = Math.min(MAX_DURATION_MS, oldDurationMs + penaltyMs);
      if (qList && qList.length > 0) {
        const sumQ = qList.reduce((sum, item) => sum + (Array.isArray(item) ? Number(item[4]) || 0 : 0), 0);
        diffPerWrongAfter = Math.round((newDurationMs - sumQ) / wrong);
      }

      patch[`timeLeaderboards/${configId}/${userId}/durationMs`] = newDurationMs;
      updates.push({
        configId,
        username: entry.username || '',
        wrong,
        oldDurationMs,
        penaltyMs,
        newDurationMs,
        diffPerWrongBefore,
        diffPerWrongAfter,
      });
    }
  }

  return { patch, updates, keptCount };
}

async function main() {
  const cutoffMs = parseCutoffMs();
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
  const backupPath = path.join(__dirname, `backup-time-wrong-penalty-${timestamp}.json`);
  fs.writeFileSync(backupPath, JSON.stringify({ timeLeaderboards: lbData, timeReplays: rpData }, null, 2));
  console.log(`Backup written to ${backupPath}`);

  const { patch, updates, keptCount } = collectMigrations(lbData, rpData, cutoffMs);
  const patchKeys = Object.keys(patch);

  if (patchKeys.length === 0) {
    console.log(`No unpenalized Time Attack entries with wrong > 0 found (${keptCount} kept unchanged).`);
    return;
  }

  const patchPath = path.join(__dirname, 'time-wrong-penalty-patch.json');
  fs.writeFileSync(patchPath, JSON.stringify(patch, null, 2));
  console.log(
    `Root multi-path PATCH written to ${patchPath} (${patchKeys.length} entries to migrate, ${keptCount} unchanged).`
  );
  console.table(updates);

  if (!isApply) {
    console.log('\nDry-run complete. To apply atomically to Firebase RTDB, run:');
    console.log('  FIREBASE_AUTH_TOKEN=<oauth2_access_token> node firebase-migration/migrate-time-wrong-penalty.mjs --apply');
    console.log('  # or:');
    console.log('  FIREBASE_DB_SECRET=<db_secret> node firebase-migration/migrate-time-wrong-penalty.mjs --apply');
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
  const remaining = collectMigrations(
    afterLb && typeof afterLb === 'object' ? afterLb : {},
    afterRp && typeof afterRp === 'object' ? afterRp : {},
    cutoffMs
  );
  if (remaining.updates.length > 0) {
    console.warn(`Warning: ${remaining.updates.length} unmigrated entries remain:`);
    console.table(remaining.updates);
    process.exitCode = 1;
  } else {
    console.log(`Migration applied and verified: 0 unmigrated entries remain (${remaining.keptCount} total entries up to date).`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
