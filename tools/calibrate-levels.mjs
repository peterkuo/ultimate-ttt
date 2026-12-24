#!/usr/bin/env node
'use strict';

import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const AI = require('../ai.js');

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(name);
  if (idx >= 0 && idx + 1 < args.length) return Number(args[idx + 1]);
  return fallback;
}

const GAMES_PER_PAIR = Math.max(2, Math.floor(getArg('--games', 40) / 2) * 2);
const BASE_SEED = getArg('--seed', 20261225);

function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const origRandom = Math.random;
function withSeed(seed, fn) {
  Math.random = makeRng(seed);
  try { return fn(); } finally { Math.random = origRandom; }
}

function percentile(arr, p) {
  if (!arr.length) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  return s[Math.max(0, Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1))];
}

function formatElo(rate) {
  if (rate >= 0.999) return '+Inf';
  if (rate <= 0.001) return '-Inf';
  const elo = -400 * Math.log10(1 / rate - 1);
  return (elo >= 0 ? '+' : '') + Math.round(elo);
}

// Build diverse balanced 3-4 ply openings (deduped across D4 symmetry)
function buildOpenings(count, seed) {
  const rng = makeRng(seed);
  const seen = new Set();
  const openings = [];
  let attempts = 0;

  while (openings.length < count && attempts < 8000) {
    attempts++;
    let s = E.createInitialState(E.X);
    const seq = [];
    const len = rng() < 0.5 ? 3 : 4;
    let ok = true;
    for (let i = 0; i < len; i++) {
      const moves = E.getLegalMoves(s);
      if (!moves.length) { ok = false; break; }
      const mv = moves[Math.floor(rng() * moves.length)];
      s = E.applyMove(s, mv);
      seq.push(mv);
      if (s.finished) { ok = false; break; }
    }
    if (!ok) continue;

    let dup = false;
    for (let sym = 0; sym < 8; sym++) {
      const k = E.positionKey(E.transformState(s, sym));
      if (seen.has(k)) { dup = true; break; }
    }
    if (dup) continue;
    const ev = AI.evaluateState(s);
    if (Math.abs(ev) > 160) continue;

    seen.add(E.positionKey(s));
    openings.push(seq);
  }
  return openings;
}

// Build 1-ply win and 1-ply block tactical suite
function buildTacticalSuite() {
  const winCases = [];
  const blockCases = [];

  // 10 diverse 1-ply macro win positions
  const winFens = [
    // X won A1, B1; C1 has X at a1, b1 -> X plays C1-c1 to win macro top row
    'XXX6/XXX6/XX7/9/9/9/9/9/9 x C1',
    // X won A1, B2; C3 has X at a1, b2 -> X plays C3-c3 to win macro diag
    'XXX6/9/9/9/XXX6/9/9/9/X3X4 x C3',
    // O won A1, A2; A3 has O at c1, c2 -> O plays A3-c3 to win macro left col
    'OOO6/9/9/OOO6/9/9/2O2O3/9/9 o A3',
    // X free choice, won B1, B2; B3 has X at a2, c2 -> X plays B3-b2
    '9/XXX6/9/9/XXX6/9/9/3X1X3/9 x -',
    // O won C1, B2; A3 has O at a3, b2 -> O plays A3-c1
    '9/9/OOO6/9/OOO6/9/4O1O2/9/9 o A3',
    // X won A2, C2; B2 has X at a1, a3 -> X plays B2-a2
    '9/9/9/XXX6/X5X2/XXX6/9/9/9 x B2',
    // O won A3, B3; C3 has O at b1, b3 -> O plays C3-b2
    '9/9/9/9/9/9/OOO6/OOO6/1O5O1 o C3',
    // X free choice with distraction board, must win C2-c3 for right col
    '9/9/XXX6/9/O2O5/2X2X3/9/9/XXX6 x -'
  ];
  for (const f of winFens) {
    const s = E.fromFen(f);
    if (s && !s.finished) {
      const wins = AI.findImmediateMacroWins(s, E.getLegalMoves(s));
      if (wins.length > 0) winCases.push({ fen: f, state: s, wins });
    }
  }

  // 8 diverse 1-ply macro block positions (opponent threatens macro win in 1 if not blocked or sent elsewhere)
  const blockFens = [
    // O won A1, B1; C1 has O at a1, b1. X is forced to play in C1 and MUST block C1-c1 (and not send O to another win)
    'OOO6/OOO6/OO7/9/9/9/9/9/9 x C1',
    // X won A1, B2; C3 has X at a1, b2. O forced in C3 -> must play C3-c3
    'XXX6/9/9/9/XXX6/9/9/9/X3X4 o C3',
    // O won A1, A2; A3 has O at c1, c2. X forced in A3 -> must play A3-c3
    'OOO6/9/9/OOO6/9/9/2O2O3/9/9 x A3',
    // X won B1, B2; B3 has X at a2, c2. O forced in B3 -> must play B3-b2
    '9/XXX6/9/9/XXX6/9/9/3X1X3/9 o B3',
    // O won C1, B2; A3 has O at a3, b2. X forced in A3 -> must play A3-c1
    '9/9/OOO6/9/OOO6/9/4O1O2/9/9 x A3',
    // X won A2, C2; B2 has X at a1, a3. O forced in B2 -> must play B2-a2
    '9/9/9/XXX6/X5X2/XXX6/9/9/9 o B2',
    // O won A3, B3; C3 has O at b1, b3. X forced in C3 -> must play C3-b2
    '9/9/9/9/9/9/OOO6/OOO6/1O5O1 x C3',
    // X has A1, C1 won; B1 has X at a1, c1. O forced in B1 -> must play B1-b1
    'XXX6/X1X6/XXX6/9/9/9/9/9/9 o B1'
  ];
  for (const f of blockFens) {
    const s = E.fromFen(f);
    if (s && !s.finished) {
      const legal = E.getLegalMoves(s);
      const safe = legal.filter(mv => !AI.allowsOpponentMacroWin(s, mv));
      if (safe.length > 0 && safe.length < legal.length) {
        blockCases.push({ fen: f, state: s, safe });
      }
    }
  }
  return { winCases, blockCases };
}

function playMatch(highLv, lowLv, openings, seedBase) {
  let highScore = 0;
  let wins = 0, draws = 0, losses = 0;
  const latHigh = [];
  const latLow = [];

  for (let i = 0; i < openings.length; i++) {
    const opening = openings[i];
    for (let swap = 0; swap < 2; swap++) {
      const highSide = swap === 0 ? E.X : E.O;
      let s = E.replayMoves(opening);
      let step = 0;
      while (!s.finished && step < 90) {
        const isHigh = s.turn === highSide;
        const lv = isHigh ? highLv : lowLv;
        const moveSeed = (seedBase + i * 1009 + swap * 503 + step * 37) >>> 0;
        const t0 = performance.now();
        const mv = withSeed(moveSeed, () => AI.chooseMove(s, lv));
        const dt = performance.now() - t0;
        if (isHigh) latHigh.push(dt);
        else latLow.push(dt);
        s = E.applyMove(s, mv);
        step++;
      }
      if (s.winner === highSide) { highScore += 1; wins++; }
      else if (s.winner === E.DRAW || !s.finished) { highScore += 0.5; draws++; }
      else { losses++; }
    }
  }
  const total = openings.length * 2;
  return {
    highLv, lowLv, total, wins, draws, losses,
    rate: highScore / total,
    p95High: percentile(latHigh, 95),
    p95Low: percentile(latLow, 95)
  };
}

console.log(`=== Ultimate Tic-Tac-Toe L1-L6 Calibration (games/pair=${GAMES_PER_PAIR}, seed=${BASE_SEED}) ===\n`);

const openings = buildOpenings(GAMES_PER_PAIR / 2, BASE_SEED);
console.log(`Generated ${openings.length} balanced non-isomorphic openings.\n`);

let allPass = true;

// 1. Adjacent Ladder Matchups
const pairs = [[2, 1], [3, 2], [4, 3], [5, 4], [6, 5]];
const p95ByLevel = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };

console.log('1. Adjacent Ladder Win Rates (Target: 65% - 92%)');
for (const [hi, lo] of pairs) {
  const r = playMatch(hi, lo, openings, BASE_SEED + hi * 10000);
  p95ByLevel[hi].push(r.p95High);
  p95ByLevel[lo].push(r.p95Low);
  const pct = (r.rate * 100).toFixed(1);
  const ok = r.rate >= 0.65 && r.rate <= 0.92;
  if (!ok) allPass = false;
  console.log(
    `  L${hi} vs L${lo}: ${pct}% (${r.wins}W-${r.draws}D-${r.losses}L) Elo≈${formatElo(r.rate)} ` +
    `| P95 L${hi}=${r.p95High.toFixed(1)}ms L${lo}=${r.p95Low.toFixed(1)}ms -> ${ok ? 'PASS' : 'FAIL'}`
  );
}

// 2. Tactical Guard (L3-L6 0% 1-ply win & block miss)
console.log('\n2. Tactical 1-Ply Guard (L3-L6 Target: 0% miss)');
const { winCases, blockCases } = buildTacticalSuite();
for (let lv = 3; lv <= 6; lv++) {
  let winMiss = 0, blockMiss = 0;
  for (let i = 0; i < winCases.length; i++) {
    const mv = withSeed(BASE_SEED + lv * 100 + i, () => AI.chooseMove(winCases[i].state, lv));
    if (!winCases[i].wins.includes(mv)) winMiss++;
  }
  for (let i = 0; i < blockCases.length; i++) {
    const mv = withSeed(BASE_SEED + lv * 200 + i, () => AI.chooseMove(blockCases[i].state, lv));
    if (!blockCases[i].safe.includes(mv)) blockMiss++;
  }
  const ok = winMiss === 0 && blockMiss === 0;
  if (!ok) allPass = false;
  console.log(`  L${lv}: winMiss=${winMiss}/${winCases.length}, blockMiss=${blockMiss}/${blockCases.length} -> ${ok ? 'PASS' : 'FAIL'}`);
}

// 3. Determinism (L4-L6 100% consistent across 5 runs)
console.log('\n3. Determinism Check (L4-L6 5x repeat = 100%)');
const detStates = openings.slice(0, 6).map(seq => E.replayMoves(seq));
for (let lv = 4; lv <= 6; lv++) {
  let consistent = true;
  for (const st of detStates) {
    const first = AI.chooseMove(st, lv);
    for (let r = 0; r < 4; r++) {
      if (AI.chooseMove(st, lv) !== first) consistent = false;
    }
  }
  if (!consistent) allPass = false;
  console.log(`  L${lv}: ${consistent ? '100% PASS' : 'FAIL'}`);
}

// 4. Latency Gate (L1-L5 <= 400ms, L6 <= 1000ms)
console.log('\n4. P95 Latency Gate (L1-L5 <= 400ms, L6 <= 1000ms)');
for (let lv = 1; lv <= 6; lv++) {
  const maxP95 = Math.max(0, ...p95ByLevel[lv]);
  const limit = lv === 6 ? 1000 : 400;
  const ok = maxP95 <= limit;
  if (!ok) allPass = false;
  console.log(`  L${lv}: P95=${maxP95.toFixed(1)}ms (limit ${limit}ms) -> ${ok ? 'PASS' : 'FAIL'}`);
}

console.log(`\nOVERALL CALIBRATION: ${allPass ? 'ALL PASS' : 'NEEDS TUNING'}`);
process.exit(allPass ? 0 : 1);
