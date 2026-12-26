#!/usr/bin/env node
'use strict';

// Ultimate Tic-Tac-Toe Comprehensive Audit Suite
// Covers Gates 1, 2, 3, and 5:
//   Gate 1: Independent Reference Model Differential Testing (2,000 games)
//   Gate 2: Property-Based Invariants & D4 Symmetry (all 8 transforms)
//   Gate 3: AI Tactical & opponentLevel Win-Rate Regression
//   Gate 5: P2P Fault Injection & Protocol Security Testing

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const AI = require('../ai.js');
const Classics = require('../classics.js');
const PvP = require('../pvp.js');

function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =========================================================================
// INDEPENDENT REFERENCE MODEL (Naive 2D arrays, shares ZERO code with engine.js)
// =========================================================================
const REF_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

function refCheck3x3(arr) {
  for (const [a, b, c] of REF_LINES) {
    if (arr[a] !== 0 && arr[a] === arr[b] && arr[b] === arr[c]) return arr[a];
  }
  return arr.every(v => v !== 0) ? 3 : 0;
}

function refCreate() {
  return {
    boards: Array.from({ length: 9 }, () => Array(9).fill(0)),
    macro: Array(9).fill(0), // 0=open, 1=X, 2=O, 3=draw
    turn: 1,
    activeBoard: -1,
    winner: 0,
    finished: false
  };
}

function refLegalMoves(r) {
  if (r.finished) return [];
  const moves = [];
  const targets = r.activeBoard >= 0 ? [r.activeBoard] : [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(b => r.macro[b] === 0);
  for (const b of targets) {
    if (r.macro[b] !== 0) continue; // Won/drawn sub-boards are strictly closed!
    for (let c = 0; c < 9; c++) {
      if (r.boards[b][c] === 0) moves.push(b * 9 + c);
    }
  }
  return moves;
}

function refApply(r, move) {
  const b = Math.floor(move / 9);
  const c = move % 9;
  assert.equal(r.finished, false);
  assert.equal(r.macro[b], 0, 'Must not play in closed sub-board');
  if (r.activeBoard >= 0) assert.equal(b, r.activeBoard, 'Must play in forced target sub-board');
  assert.equal(r.boards[b][c], 0, 'Cell must be empty');

  r.boards[b][c] = r.turn;
  const subRes = refCheck3x3(r.boards[b]);
  if (subRes !== 0) r.macro[b] = subRes;

  // Check macro winner (only 1 or 2 can win a line; 3 is draw)
  const macroForWin = r.macro.map(v => (v === 1 || v === 2) ? v : 0);
  const mw = refCheck3x3(macroForWin);
  if (mw === 1 || mw === 2) {
    r.winner = mw;
    r.finished = true;
    r.activeBoard = -1;
  } else if (r.macro.every(v => v !== 0)) {
    r.winner = 3;
    r.finished = true;
    r.activeBoard = -1;
  } else {
    r.activeBoard = r.macro[c] === 0 ? c : -1;
  }
  r.turn = r.turn === 1 ? 2 : 1;
}

// =========================================================================
// GATE 1: 2,000-Game Differential Testing
// =========================================================================
function runGate1() {
  const rng = makeRng(20261225);
  const GAMES = 2000;
  let totalMoves = 0;
  let freeChoiceEvents = 0;
  let wonSubBoardBlocks = 0;
  let xWins = 0, oWins = 0, draws = 0;

  for (let g = 0; g < GAMES; g++) {
    let eng = E.createInitialState(E.X);
    const ref = refCreate();

    while (!ref.finished) {
      const engMoves = E.getLegalMoves(eng).slice().sort((a, b) => a - b);
      const refMoves = refLegalMoves(ref).slice().sort((a, b) => a - b);
      assert.deepEqual(engMoves, refMoves, `Legal move mismatch at game ${g} ply ${eng.ply}`);
      assert.equal(eng.activeBoard, ref.activeBoard, `activeBoard mismatch at game ${g}`);
      assert.equal(eng.turn, ref.turn, `turn mismatch at game ${g}`);
      assert.equal(eng.finished, ref.finished, `finished mismatch at game ${g}`);

      if (eng.ply > 0 && eng.activeBoard === -1) freeChoiceEvents++;
      // Verify forced target sub-board rejects moves in other open sub-boards
      if (eng.activeBoard >= 0) {
        for (let b = 0; b < 9; b++) {
          if (b !== eng.activeBoard && ref.macro[b] === 0) {
            for (let c = 0; c < 9; c++) {
              if (ref.boards[b][c] === 0) {
                assert.equal(E.isLegalMove(eng, b * 9 + c), false, 'Non-active open sub-board must be illegal');
                break;
              }
            }
            break;
          }
        }
      }
      // Verify won sub-boards with remaining empty cells are strictly forbidden
      for (let b = 0; b < 9; b++) {
        if (ref.macro[b] === 1 || ref.macro[b] === 2) {
          for (let c = 0; c < 9; c++) {
            if (ref.boards[b][c] === 0) {
              assert.equal(E.isLegalMove(eng, b * 9 + c), false, 'Won sub-board empty cell must be illegal');
              wonSubBoardBlocks++;
              break;
            }
          }
        }
      }

      const mv = refMoves[Math.floor(rng() * refMoves.length)];
      eng = E.applyMove(eng, mv);
      refApply(ref, mv);
      totalMoves++;
    }

    assert.equal(eng.finished, true);
    assert.equal(eng.winner, ref.winner);
    assert.equal(E.getLegalMoves(eng).length, 0, 'Finished game must have 0 legal moves');
    if (eng.winner === E.X) xWins++;
    else if (eng.winner === E.O) oWins++;
    else draws++;

    // Periodic FEN & notation roundtrip
    if (g % 50 === 0) {
      const fen = E.toFen(eng);
      const parsed = E.fromFen(fen);
      assert.ok(parsed, 'FEN parse failed: ' + fen);
      assert.equal(parsed.winner, eng.winner);
      assert.equal(parsed.finished, eng.finished);
      assert.equal(parsed.macroX, eng.macroX);
      assert.equal(parsed.macroO, eng.macroO);
    }
  }

  console.log(`[Gate 1 PASS] Differential 2,000 games (${totalMoves} moves, X:${xWins} O:${oWins} D:${draws}, freeChoice:${freeChoiceEvents}, closedBoardGuards:${wonSubBoardBlocks})`);
}

// =========================================================================
// GATE 2: Property-Based Invariants & D4 Symmetry
// =========================================================================
function runGate2() {
  const rng = makeRng(99887766);

  for (let trial = 0; trial < 200; trial++) {
    const s = E.createInitialState(E.X);
    const undos = [];
    const snapshots = [];

    for (let step = 0; step < 30 && !s.finished; step++) {
      const moves = E.getLegalMoves(s);
      const mv = moves[Math.floor(rng() * moves.length)];
      snapshots.push({
        fen: E.toFen(s),
        hLo: s.hLo,
        hHi: s.hHi,
        ply: s.ply,
        active: s.activeBoard
      });
      undos.push(E.makeMoveInPlace(s, mv));

      // Verify Zobrist incremental hash == full recomputed hash
      const cloned = E.cloneState(s);
      E.recomputeMacros(cloned);
      assert.equal(s.hLo, cloned.hLo, 'Zobrist hLo drift');
      assert.equal(s.hHi, cloned.hHi, 'Zobrist hHi drift');

      // Verify D4 symmetry on every 5th step
      if (step % 5 === 0) {
        const baseMoves = E.getLegalMoves(s).sort((a, b) => a - b);
        for (let sym = 0; sym < 8; sym++) {
          const ts = E.transformState(s, sym);
          const expected = baseMoves.map(m => E.transformMove(m, sym)).sort((a, b) => a - b);
          const actual = E.getLegalMoves(ts).sort((a, b) => a - b);
          assert.deepEqual(actual, expected, `D4 symmetry ${sym} legal moves mismatch`);
          assert.equal(ts.winner, s.winner, `D4 symmetry ${sym} winner mismatch`);
          assert.equal(ts.finished, s.finished, `D4 symmetry ${sym} finished mismatch`);
        }
      }
    }

    // Strict Make/Unmake symmetry
    for (let i = undos.length - 1; i >= 0; i--) {
      E.unmakeMoveInPlace(s, undos[i]);
      assert.equal(E.toFen(s), snapshots[i].fen, 'Unmake FEN mismatch');
      assert.equal(s.hLo, snapshots[i].hLo, 'Unmake hLo mismatch');
      assert.equal(s.hHi, snapshots[i].hHi, 'Unmake hHi mismatch');
      assert.equal(s.activeBoard, snapshots[i].active, 'Unmake activeBoard mismatch');
    }
  }

  console.log('[Gate 2 PASS] Property-Based Invariants (Zobrist exactness, Make/Unmake symmetry, D4 8-fold symmetry)');
}

// =========================================================================
// GATE 3: AI Tactical Regression & opponentLevel Win-Rate Model
// =========================================================================
function runGate3() {
  // 1. Classics library 100% legal (including full un-truncated move sequences)
  const games = Classics.getVerifiedGames(E);
  assert.ok(games.length >= 8, 'Need at least 8 curated study games');
  for (const g of games) {
    assert.ok(g.validMoves.length >= 1, `Study game ${g.id} has no valid moves`);
    assert.equal(g.validMoves.length, g.moves.length, `Study game ${g.id} had illegal truncated move(s)`);
  }

  // 2. Immediate macro win & block at L3-L6
  const winPos = E.fromFen('XXX6/XXX6/XX7/9/9/9/9/9/9 x C1');
  assert.deepEqual(AI.findImmediateMacroWins(winPos, E.getLegalMoves(winPos)), [E.notationToMove('C1-c1')]);
  // In blockPos, X is forced in C1 where O threatens C1-c1; A1..C3 except C1 are closed/won (non-winning lines) so any move other than C1-c1 hands O free choice -> immediate macro win!
  const blockPos = E.fromFen('OOO6/OOO6/OO7/XOXOXOOXO/XOXOXOOXO/XOXOXOOXO/XOXOXOOXO/XOXOXOOXO/XOXOXOOXO x C1');
  for (let lv = 3; lv <= 6; lv++) {
    assert.equal(AI.chooseMove(winPos, lv), E.notationToMove('C1-c1'), `L${lv} missed macro win in 1`);
    const bmv = AI.chooseMove(blockPos, lv);
    assert.equal(AI.allowsOpponentMacroWin(blockPos, bmv), false, `L${lv} allowed opponent macro win in 1`);
    assert.equal(bmv, E.notationToMove('C1-c1'), `L${lv} missed only-move macro block C1-c1`);
  }

  // 3. opponentLevel win-rate expectation model
  const start = E.createInitialState(E.X);
  const evL1 = AI.evaluatePosition(start, { profile: 'fast', opponentLevel: 1 });
  const evL6 = AI.evaluatePosition(start, { profile: 'fast', opponentLevel: 6 });
  assert.ok(evL1.winRate > evL6.winRate + 0.25, `Expected Lv.1 winRate (${evL1.winRate}) >> Lv.6 (${evL6.winRate})`);
  assert.equal(evL1.bestMove, evL6.bestMove, 'opponentLevel must NOT alter strongest engine bestMove');

  // Must NOT mask severe losing blunder even vs Lv.1
  const lostProb = AI.scoreToWinProb(-900, 1);
  assert.ok(lostProb < 0.55, `Severely losing score must not show high winRate (got ${lostProb})`);

  // 4. Notation paste roundtrip
  const sampleText = '1. B2-b2 B2-a1 2. A1-b2 B2-c3';
  const parsed = E.parseNotation(sampleText);
  assert.ok(parsed && parsed.moves.length === 4);
  assert.equal(E.formatMoveList(parsed.moves), sampleText);

  console.log(`[Gate 3 PASS] AI Tactics, Classics (${games.length} verified), opponentLevel model (L1=${Math.round(evL1.winRate * 100)}% vs L6=${Math.round(evL6.winRate * 100)}%)`);
}

// =========================================================================
// GATE 5: P2P Fault Injection & Protocol Security
// =========================================================================
function runGate5() {
  const guard = PvP.createProtocolGuard('m100');

  // Malformed & missing type
  assert.equal(guard.validateIncoming(null).ok, false);
  assert.equal(guard.validateIncoming({}).ok, false);

  // Stale match replay
  assert.equal(guard.validateIncoming({ type: 'move', matchId: 'm099', seq: 1, move: 40 }).ok, false);

  // Out-of-order seq (jumping to seq=2 before seq=1)
  assert.equal(guard.validateIncoming({ type: 'move', matchId: 'm100', seq: 2, move: 40 }).ok, false);

  // Illegal move indices
  assert.equal(guard.validateIncoming({ type: 'move', matchId: 'm100', seq: 1, move: -1 }).ok, false);
  assert.equal(guard.validateIncoming({ type: 'move', matchId: 'm100', seq: 1, move: 81 }).ok, false);
  assert.equal(guard.validateIncoming({ type: 'move', matchId: 'm100', seq: 1, move: 'B2-b2' }).ok, false);

  // Valid seq=1
  assert.equal(guard.validateIncoming({ type: 'move', matchId: 'm100', seq: 1, move: 40, from: 'host' }, 'host').ok, true);

  // Duplicate seq=1 rejected
  assert.equal(guard.validateIncoming({ type: 'move', matchId: 'm100', seq: 1, move: 40, from: 'host' }, 'host').ok, false);

  // Wrong role spoofing rejected
  assert.equal(guard.validateIncoming({ type: 'move', matchId: 'm100', seq: 2, move: 36, from: 'guest' }, 'host').ok, false);

  // Assist permissions
  assert.equal(PvP.canUseAssist({ assist: 'off' }, E.X), false);
  assert.equal(PvP.canUseAssist({ assist: 'both' }, E.O), true);
  assert.equal(PvP.canUseAssist({ assist: 'x' }, E.X), true);
  assert.equal(PvP.canUseAssist({ assist: 'x' }, E.O), false);
  assert.equal(PvP.canUseAssist({ assist: 'o' }, E.O), true);
  assert.equal(PvP.canUseAssist({ assist: 'o' }, E.X), false);

  // Deterministic rematch matchId sync across host & guest
  const hostGuard = PvP.createProtocolGuard('m1');
  const guestGuard = PvP.createProtocolGuard('m1');
  const nextId = 'm' + ((Number(hostGuard.getMatchId().replace(/\D/g, '')) || 1) + 1);
  hostGuard.reset(nextId);
  guestGuard.reset(nextId);
  assert.equal(hostGuard.getMatchId(), 'm2');
  assert.equal(guestGuard.getMatchId(), 'm2');
  assert.equal(guestGuard.validateIncoming({ type: 'move', matchId: 'm2', seq: 1, move: 40, from: 'host' }, 'host').ok, true);
  assert.equal(guestGuard.validateIncoming({ type: 'move', matchId: 'm1', seq: 1, move: 40, from: 'host' }, 'host').ok, false);

  console.log('[Gate 5 PASS] P2P Fault Injection (duplicate, out-of-order, stale matchId, rematch sync, illegal move, spoofing, assist rules)');
}

runGate1();
runGate2();
runGate3();
runGate5();
console.log('\nALL AUDIT GATES (1, 2, 3, 5) PASSED.');
