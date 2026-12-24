'use strict';

// Ultimate Tic-Tac-Toe AI Engine — Bitboard PVS + Zobrist TT + Tactical Solver
// Pure JS, deterministic L4-L6, 0% 1-ply blunder at L3-L6, opponentLevel win-rate model
// MIT License — © 2026 TaiOne

const UltimateTTTAI = (() => {
  const E = (typeof UltimateTTTEngine !== 'undefined')
    ? UltimateTTTEngine
    : require('./engine.js');

  const { X, O, DRAW, WIN_MASKS, WIN_TABLE, POPCOUNT, THREAT_BITS } = E;

  const INF = 1000000;
  const MATE = 100000;

  // Positional weights for 3x3 cells (center > corners > edges)
  const CELL_W = [3, 1, 3, 1, 5, 1, 3, 1, 3];
  const MACRO_W = [140, 95, 140, 95, 220, 95, 140, 95, 140];

  // Transposition Table (2^18 = 262,144 entries, flat typed arrays for zero GC)
  const TT_BITS = 18;
  const TT_SIZE = 1 << TT_BITS;
  const TT_MASK = TT_SIZE - 1;
  const TT_EXACT = 1;
  const TT_LOWER = 2;
  const TT_UPPER = 3;

  const ttKeyLo = new Uint32Array(TT_SIZE);
  const ttKeyHi = new Uint32Array(TT_SIZE);
  const ttScore = new Int32Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE);
  const ttFlag = new Uint8Array(TT_SIZE);
  const ttMove = new Int8Array(TT_SIZE);
  const ttGen = new Uint16Array(TT_SIZE);
  let currentGen = 1;

  // Killer moves & history table
  const MAX_PLY = 90;
  const killer1 = new Int8Array(MAX_PLY);
  const killer2 = new Int8Array(MAX_PLY);
  const historyScore = new Int32Array(81 * 2);

  function clearTT() {
    currentGen = (currentGen + 1) & 0xFFFF;
    if (currentGen === 0) {
      ttGen.fill(0);
      currentGen = 1;
    }
  }

  // Static board evaluation from `s.turn`'s perspective
  function evaluateState(s) {
    if (s.finished) {
      if (s.winner === DRAW) return 0;
      return s.winner === s.turn ? (MATE - s.ply) : -(MATE - s.ply);
    }

    const me = s.turn;
    const mx = s.macroX;
    const mo = s.macroO;
    const mc = s.macroClosed;
    const openMask = (~mc) & 0x1FF;

    // Count how many live macro lines each open board participates in for X and O
    const xLineWeight = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const oLineWeight = [0, 0, 0, 0, 0, 0, 0, 0, 0];

    let scoreX = 0;
    let scoreO = 0;
    let xMacroThreats = 0;
    let oMacroThreats = 0;

    // 1. Macro line analysis
    for (let li = 0; li < 8; li++) {
      const wm = WIN_MASKS[li];
      const hasX = (mx & wm) !== 0;
      const hasO = (mo & wm) !== 0;
      const hasD = (s.macroDraw & wm) !== 0;
      if (hasD || (hasX && hasO)) continue; // Dead macro line

      const xc = POPCOUNT[mx & wm];
      const oc = POPCOUNT[mo & wm];
      const openInLine = wm & openMask;

      if (xc === 2 && openInLine) {
        scoreX += 460;
        xMacroThreats++;
        const b = 31 - Math.clz32(openInLine);
        xLineWeight[b] += 5;
      } else if (oc === 2 && openInLine) {
        scoreO += 460;
        oMacroThreats++;
        const b = 31 - Math.clz32(openInLine);
        oLineWeight[b] += 5;
      } else if (xc === 1) {
        scoreX += 65;
        let tmp = openInLine;
        while (tmp) {
          const bit = tmp & -tmp;
          xLineWeight[31 - Math.clz32(bit)] += 2;
          tmp ^= bit;
        }
      } else if (oc === 1) {
        scoreO += 65;
        let tmp = openInLine;
        while (tmp) {
          const bit = tmp & -tmp;
          oLineWeight[31 - Math.clz32(bit)] += 2;
          tmp ^= bit;
        }
      } else {
        // Completely open macro line
        let tmp = openInLine;
        while (tmp) {
          const bit = tmp & -tmp;
          const b = 31 - Math.clz32(bit);
          xLineWeight[b] += 1;
          oLineWeight[b] += 1;
          tmp ^= bit;
        }
      }
    }

    // Macro fork bonus (2+ simultaneous macro 2-in-a-row threats)
    if (xMacroThreats >= 2) scoreX += 320 * (xMacroThreats - 1);
    if (oMacroThreats >= 2) scoreO += 320 * (oMacroThreats - 1);

    // 2. Macro board ownership + Micro board evaluation on open boards
    for (let b = 0; b < 9; b++) {
      const bBit = 1 << b;
      if (mx & bBit) {
        scoreX += MACRO_W[b];
        continue;
      }
      if (mo & bBit) {
        scoreO += MACRO_W[b];
        continue;
      }
      if (s.macroDraw & bBit) continue;

      const xw = xLineWeight[b];
      const ow = oLineWeight[b];
      if (xw === 0 && ow === 0) continue; // Completely irrelevant sub-board

      const xm = s.xBoards[b];
      const om = s.oBoards[b];
      const free = (~(xm | om)) & 0x1FF;

      // Micro 2-in-a-row threats
      const xThreats = THREAT_BITS[xm] & free;
      const oThreats = THREAT_BITS[om] & free;
      const xtc = POPCOUNT[xThreats];
      const otc = POPCOUNT[oThreats];

      if (xtc > 0) {
        // Having a micro threat on a macro-critical board is huge
        scoreX += (xtc >= 2 ? 78 : 42) * (xw + 1);
        if (xw >= 5) scoreX += 110; // Directly threatens macro win!
      }
      if (otc > 0) {
        scoreO += (otc >= 2 ? 78 : 42) * (ow + 1);
        if (ow >= 5) scoreO += 110;
      }

      // Positional piece control in this sub-board
      let xPos = 0, oPos = 0;
      let tmpX = xm;
      while (tmpX) {
        const bit = tmpX & -tmpX;
        xPos += CELL_W[31 - Math.clz32(bit)];
        tmpX ^= bit;
      }
      let tmpO = om;
      while (tmpO) {
        const bit = tmpO & -tmpO;
        oPos += CELL_W[31 - Math.clz32(bit)];
        tmpO ^= bit;
      }
      scoreX += xPos * (xw + 1) * 2;
      scoreO += oPos * (ow + 1) * 2;
    }

    // 3. Tempo / Free choice / Forced board tactical bonus for side to move
    let tempo = 0;
    if (s.activeBoard < 0) {
      tempo += 95; // Free choice is a huge advantage
    } else {
      const ab = s.activeBoard;
      const myMask = me === X ? s.xBoards[ab] : s.oBoards[ab];
      const opMask = me === X ? s.oBoards[ab] : s.xBoards[ab];
      const free = (~(myMask | opMask)) & 0x1FF;
      if (THREAT_BITS[myMask] & free) {
        tempo += 85; // Side to move can win the active sub-board right now
      }
    }

    const diff = scoreX - scoreO;
    return (me === X ? diff : -diff) + tempo;
  }

  // Immediate 1-ply tactical checks (0% blunder guarantee)
  function findImmediateMacroWins(s, moves) {
    const me = s.turn;
    const myMacro = me === X ? s.macroX : s.macroO;
    const wins = [];
    for (let i = 0; i < moves.length; i++) {
      const mv = moves[i];
      const b = (mv / 9) | 0;
      const c = mv % 9;
      const mySub = (me === X ? s.xBoards[b] : s.oBoards[b]) | (1 << c);
      if (WIN_TABLE[mySub] && WIN_TABLE[myMacro | (1 << b)]) {
        wins.push(mv);
      }
    }
    return wins;
  }

  // Check if after playing `mv`, opponent has an immediate 1-ply macro win
  function allowsOpponentMacroWin(s, mv) {
    const undo = E.makeMoveInPlace(s, mv);
    let oppCanWin = false;
    if (!s.finished) {
      const opp = s.turn;
      const oppMacro = opp === X ? s.macroX : s.macroO;
      const oppBoards = opp === X ? s.xBoards : s.oBoards;
      const myBoards = opp === X ? s.oBoards : s.xBoards;
      let boardMask = s.activeBoard >= 0 ? (1 << s.activeBoard) : ((~s.macroClosed) & 0x1FF);
      while (boardMask) {
        const bBit = boardMask & -boardMask;
        const b = 31 - Math.clz32(bBit);
        // Would winning board b win the macro game for opp?
        if (WIN_TABLE[oppMacro | bBit]) {
          const free = (~(oppBoards[b] | myBoards[b])) & 0x1FF;
          if (THREAT_BITS[oppBoards[b]] & free) {
            oppCanWin = true;
            break;
          }
        }
        boardMask ^= bBit;
      }
    }
    E.unmakeMoveInPlace(s, undo);
    return oppCanWin;
  }

  // Score moves for ordering (higher = search first)
  function scoreMoveForOrdering(s, mv, ttBest, ply) {
    if (mv === ttBest) return 1000000;
    const b = (mv / 9) | 0;
    const c = mv % 9;
    const me = s.turn;
    const mySub = me === X ? s.xBoards[b] : s.oBoards[b];
    const opSub = me === X ? s.oBoards[b] : s.xBoards[b];
    const myMacro = me === X ? s.macroX : s.macroO;
    const opMacro = me === X ? s.macroO : s.macroX;

    let sc = 0;
    // Wins sub-board?
    if (WIN_TABLE[mySub | (1 << c)]) {
      if (WIN_TABLE[myMacro | (1 << b)]) return 900000; // Macro win!
      sc += 12000 + MACRO_W[b] * 20;
    }
    // Blocks opponent sub-board win?
    if (WIN_TABLE[opSub | (1 << c)]) {
      if (WIN_TABLE[opMacro | (1 << b)]) sc += 25000; // Blocks macro win!
      else sc += 6000 + MACRO_W[b] * 10;
    }
    // Penalize sending opponent to a closed board (free choice)
    const nextClosed = ((s.macroClosed >> c) & 1) || (c === b && (WIN_TABLE[mySub | (1 << c)] || ((mySub | opSub | (1 << c)) === 0x1FF)));
    if (nextClosed) {
      sc -= 4500;
    } else {
      // Penalize sending opponent to a board where opponent has a micro threat
      const destOp = me === X ? s.oBoards[c] : s.xBoards[c];
      const destMy = me === X ? s.xBoards[c] : s.oBoards[c];
      const destFree = (~(destOp | destMy)) & 0x1FF;
      if (THREAT_BITS[destOp] & destFree) {
        sc -= WIN_TABLE[opMacro | (1 << c)] ? 15000 : 3000;
      }
    }

    if (ply < MAX_PLY) {
      if (mv === killer1[ply]) sc += 2200;
      else if (mv === killer2[ply]) sc += 1800;
    }
    sc += historyScore[mv * 2 + (me === X ? 0 : 1)] & 0x3FF;
    sc += CELL_W[c] * 30;
    return sc;
  }

  // Search context
  function runPVS(rootState, opts = {}) {
    const maxDepth = opts.maxDepth || 10;
    const maxNodes = opts.maxNodes || 50000;
    const timeMs = opts.timeMs || 0; // 0 = node-budget only (100% deterministic!)
    const startTime = timeMs > 0 ? Date.now() : 0;

    let nodes = 0;
    let aborted = false;
    const work = E.cloneState(rootState);
    clearTT();
    killer1.fill(-1);
    killer2.fill(-1);
    historyScore.fill(0);

    function negamax(depth, alpha, beta, ply) {
      nodes++;
      if (nodes >= maxNodes) {
        aborted = true;
        return 0;
      }
      if (timeMs > 0 && (nodes & 1023) === 0 && (Date.now() - startTime) >= timeMs) {
        aborted = true;
        return 0;
      }

      if (work.finished) {
        if (work.winner === DRAW) return 0;
        return work.winner === work.turn ? (MATE - ply) : -(MATE - ply);
      }

      if (depth <= 0) {
        return evaluateState(work);
      }

      const alphaOrig = alpha;
      const idx = work.hLo & TT_MASK;
      let ttBest = -1;
      if (ttGen[idx] === currentGen && ttKeyLo[idx] === work.hLo && ttKeyHi[idx] === work.hHi) {
        ttBest = ttMove[idx];
        if (ttDepth[idx] >= depth) {
          let s = ttScore[idx];
          if (s > MATE - 200) s -= ply;
          else if (s < -MATE + 200) s += ply;
          const flag = ttFlag[idx];
          if (flag === TT_EXACT) return s;
          if (flag === TT_LOWER && s > alpha) alpha = s;
          else if (flag === TT_UPPER && s < beta) beta = s;
          if (alpha >= beta) return s;
        }
      }

      const moves = E.getLegalMoves(work);
      const n = moves.length;
      if (n === 0) return 0;

      // Move ordering
      const scores = new Int32Array(n);
      for (let i = 0; i < n; i++) {
        scores[i] = scoreMoveForOrdering(work, moves[i], ttBest, ply);
      }

      let bestMove = moves[0];
      let bestScore = -INF;

      for (let i = 0; i < n; i++) {
        // Selection sort next best move
        let bestIdx = i;
        let maxSc = scores[i];
        for (let j = i + 1; j < n; j++) {
          if (scores[j] > maxSc) {
            maxSc = scores[j];
            bestIdx = j;
          }
        }
        if (bestIdx !== i) {
          const tm = moves[i]; moves[i] = moves[bestIdx]; moves[bestIdx] = tm;
          const ts = scores[i]; scores[i] = scores[bestIdx]; scores[bestIdx] = ts;
        }

        const mv = moves[i];
        const undo = E.makeMoveInPlace(work, mv);
        let sc;
        if (i === 0) {
          sc = -negamax(depth - 1, -beta, -alpha, ply + 1);
        } else {
          // Null-window search (PVS)
          sc = -negamax(depth - 1, -alpha - 1, -alpha, ply + 1);
          if (!aborted && sc > alpha && sc < beta) {
            sc = -negamax(depth - 1, -beta, -alpha, ply + 1);
          }
        }
        E.unmakeMoveInPlace(work, undo);

        if (aborted) return 0;

        if (sc > bestScore) {
          bestScore = sc;
          bestMove = mv;
          if (sc > alpha) {
            alpha = sc;
            if (alpha >= beta) {
              if (ply < MAX_PLY) {
                if (killer1[ply] !== mv) {
                  killer2[ply] = killer1[ply];
                  killer1[ply] = mv;
                }
              }
              historyScore[mv * 2 + (work.turn === X ? 0 : 1)] += depth * depth;
              break;
            }
          }
        }
      }

      // Store in TT
      let storeScore = bestScore;
      if (storeScore > MATE - 200) storeScore += ply;
      else if (storeScore < -MATE + 200) storeScore -= ply;

      ttKeyLo[idx] = work.hLo;
      ttKeyHi[idx] = work.hHi;
      ttScore[idx] = storeScore;
      ttDepth[idx] = depth;
      ttMove[idx] = bestMove;
      ttGen[idx] = currentGen;
      if (bestScore <= alphaOrig) ttFlag[idx] = TT_UPPER;
      else if (bestScore >= beta) ttFlag[idx] = TT_LOWER;
      else ttFlag[idx] = TT_EXACT;

      return bestScore;
    }

    const rootMoves = E.getLegalMoves(work);
    if (rootMoves.length === 0) {
      return { bestMove: -1, score: 0, depth: 0, nodes: 0, moveScores: [] };
    }
    if (rootMoves.length === 1) {
      const undo = E.makeMoveInPlace(work, rootMoves[0]);
      const sc = -evaluateState(work);
      E.unmakeMoveInPlace(work, undo);
      return { bestMove: rootMoves[0], score: sc, depth: 1, nodes: 1, moveScores: [{ move: rootMoves[0], score: sc }] };
    }

    // Immediate macro win check
    const immWins = findImmediateMacroWins(work, rootMoves);
    if (immWins.length > 0) {
      const winMove = immWins[0];
      const ms = rootMoves.map(m => ({ move: m, score: immWins.includes(m) ? MATE - 1 : -1000 }));
      ms.sort((a, b) => b.score - a.score);
      return { bestMove: winMove, score: MATE - 1, depth: 1, nodes: rootMoves.length, moveScores: ms };
    }

    // Order root moves
    let ordered = rootMoves.slice();
    let bestMove = ordered[0];
    let bestScore = 0;
    let completedDepth = 0;
    let lastMoveScores = ordered.map(m => ({ move: m, score: 0 }));

    for (let d = 1; d <= maxDepth; d++) {
      aborted = false;
      const iterScores = [];
      let alpha = -INF;
      const beta = INF;
      let iterBestMove = ordered[0];
      let iterBestScore = -INF;

      for (let i = 0; i < ordered.length; i++) {
        const mv = ordered[i];
        const undo = E.makeMoveInPlace(work, mv);
        let sc;
        if (i === 0 || opts.scoreAllRoot) {
          sc = -negamax(d - 1, -INF, INF, 1);
        } else {
          sc = -negamax(d - 1, -alpha - 1, -alpha, 1);
          if (!aborted && sc > alpha) {
            sc = -negamax(d - 1, -beta, -alpha, 1);
          }
        }
        E.unmakeMoveInPlace(work, undo);

        if (aborted) break;

        iterScores.push({ move: mv, score: sc });
        if (sc > iterBestScore) {
          iterBestScore = sc;
          iterBestMove = mv;
          if (sc > alpha) alpha = sc;
        }
      }

      if (!aborted) {
        bestMove = iterBestMove;
        bestScore = iterBestScore;
        completedDepth = d;
        iterScores.sort((a, b) => b.score - a.score || a.move - b.move);
        lastMoveScores = iterScores;
        ordered = iterScores.map(x => x.move);
        if (Math.abs(bestScore) > MATE - 200) break; // Found forced mate
      } else {
        break;
      }
    }

    return {
      bestMove,
      score: bestScore,
      depth: completedDepth,
      nodes,
      moveScores: lastMoveScores
    };
  }

  // L1-L6 Level configurations (calibrated via tools/calibrate-levels.mjs)
  const LEVEL_CONFIGS = {
    1: { maxDepth: 1, maxNodes: 85,    deterministic: false, blunderRate: 0.45, noise: 420, tacticalGuard: false },
    2: { maxDepth: 2, maxNodes: 260,   deterministic: false, blunderRate: 0.14, noise: 165, tacticalGuard: false },
    3: { maxDepth: 3, maxNodes: 550,   deterministic: false, blunderRate: 0.0,  noise: 65,  tacticalGuard: true  },
    4: { maxDepth: 4, maxNodes: 2200,  deterministic: true,  blunderRate: 0.0,  noise: 0,   tacticalGuard: true  },
    5: { maxDepth: 7, maxNodes: 26000, deterministic: true,  blunderRate: 0.0,  noise: 0,   tacticalGuard: true  },
    6: { maxDepth: 12, maxNodes: 160000, deterministic: true, blunderRate: 0.0, noise: 0,   tacticalGuard: true  }
  };

  // Relative Elo offsets vs L6 (calibrated from adjacent ladder)
  const OPP_ELO_OFFSET = {
    1: 1280,
    2: 920,
    3: 580,
    4: 400,
    5: 220,
    6: 0
  };

  function chooseMove(state, level = 4) {
    if (state.finished) return -1;
    const lv = Math.max(1, Math.min(6, Number(level) || 4));
    const cfg = LEVEL_CONFIGS[lv];
    const legal = E.getLegalMoves(state);
    if (legal.length === 0) return -1;
    if (legal.length === 1) return legal[0];

    // Tactical guard for L3-L6: 0% 1-ply macro win/block miss
    if (cfg.tacticalGuard) {
      const immWins = findImmediateMacroWins(state, legal);
      if (immWins.length > 0) return immWins[0];
    }

    // L1-L2 controlled human-like imprecision
    if (!cfg.deterministic && cfg.blunderRate > 0 && Math.random() < cfg.blunderRate) {
      // Pick among legal moves with slight preference for non-terrible moves (not pure random)
      const scored = legal.map(mv => {
        const next = E.applyMove(state, mv);
        const sc = -evaluateState(next) + (Math.random() - 0.5) * cfg.noise * 2;
        return { move: mv, score: sc };
      });
      scored.sort((a, b) => b.score - a.score);
      const topK = Math.min(scored.length, lv === 1 ? 5 : 3);
      return scored[Math.floor(Math.random() * topK)].move;
    }

    const res = runPVS(state, {
      maxDepth: cfg.maxDepth,
      maxNodes: cfg.maxNodes,
      scoreAllRoot: !cfg.deterministic
    });

    // Ensure L3-L6 never walks into a 1-ply macro loss if a safe move exists
    if (cfg.tacticalGuard && allowsOpponentMacroWin(state, res.bestMove)) {
      const safe = res.moveScores.find(ms => !allowsOpponentMacroWin(state, ms.move));
      if (safe) return safe.move;
      const anySafe = legal.find(mv => !allowsOpponentMacroWin(state, mv));
      if (anySafe !== undefined) return anySafe;
    }

    if (!cfg.deterministic && cfg.noise > 0 && res.moveScores.length > 1) {
      let candidates = res.moveScores;
      if (cfg.tacticalGuard) {
        const safeCands = candidates.filter(ms => !allowsOpponentMacroWin(state, ms.move));
        if (safeCands.length > 0) candidates = safeCands;
      }
      let bestPick = candidates[0].move;
      let bestNoisy = -INF;
      for (const c of candidates) {
        const ns = c.score + (Math.random() - 0.5) * cfg.noise * 2;
        if (ns > bestNoisy) {
          bestNoisy = ns;
          bestPick = c.move;
        }
      }
      return bestPick;
    }

    return res.bestMove;
  }

  function scoreToWinProb(score, opponentLevel = 6) {
    // Objective logistic mapping from UTTT eval score (~460 = macro 2-in-a-row)
    if (score >= MATE - 200) return 0.995;
    if (score <= -MATE + 200) return 0.005;

    const baseWin = 1 / (1 + Math.exp(-score / 380));
    const oppLv = Math.max(1, Math.min(6, Number(opponentLevel) || 6));
    const eloBoost = OPP_ELO_OFFSET[oppLv] || 0;
    if (eloBoost === 0) return baseWin;

    // Do not mask obvious severe blunders (if position is clearly lost < -600, keep realistic warning)
    const effectiveBoost = score < -500 ? eloBoost * 0.25 : eloBoost;
    const baseLogit = Math.log(Math.max(0.002, Math.min(0.998, baseWin)) / (1 - Math.max(0.002, Math.min(0.998, baseWin))));
    const adjLogit = baseLogit + (effectiveBoost / 400) * Math.LN10 * 0.65;
    return Math.max(0.01, Math.min(0.99, 1 / (1 + Math.exp(-adjLogit))));
  }

  function evaluatePosition(state, opts = {}) {
    if (state.finished) {
      let winRate = 0.5;
      if (state.winner === state.turn) winRate = 1;
      else if (state.winner !== DRAW && state.winner !== 0) winRate = 0;
      return {
        bestMove: -1,
        score: state.winner === DRAW ? 0 : (state.winner === state.turn ? MATE : -MATE),
        winRate,
        objectiveWinRate: winRate,
        depth: 0,
        nodes: 0,
        topMoves: [],
        mateIn: null
      };
    }

    const profile = opts.profile || 'fast';
    const maxNodes = opts.maxNodes || (profile === 'ultra' ? 280000 : profile === 'deep' ? 140000 : 65000);
    const maxDepth = opts.maxDepth || (profile === 'ultra' ? 14 : profile === 'deep' ? 12 : 10);
    const oppLevel = opts.opponentLevel != null ? opts.opponentLevel : 6;

    const res = runPVS(state, { maxDepth, maxNodes, scoreAllRoot: true });
    const objWin = scoreToWinProb(res.score, 6);
    const adjWin = scoreToWinProb(res.score, oppLevel);

    let mateIn = null;
    if (Math.abs(res.score) > MATE - 200) {
      const plies = MATE - Math.abs(res.score);
      mateIn = (res.score > 0 ? 1 : -1) * Math.max(1, Math.ceil(plies / 2));
    }

    const topMoves = res.moveScores.slice(0, 5).map(ms => ({
      move: ms.move,
      notation: E.moveToNotation(ms.move),
      score: ms.score,
      winRate: scoreToWinProb(ms.score, oppLevel),
      objectiveWinRate: scoreToWinProb(ms.score, 6)
    }));

    return {
      bestMove: res.bestMove,
      score: res.score,
      winRate: adjWin,
      objectiveWinRate: objWin,
      depth: res.depth,
      nodes: res.nodes,
      topMoves,
      mateIn
    };
  }

  return {
    LEVEL_CONFIGS,
    OPP_ELO_OFFSET,
    evaluateState,
    findImmediateMacroWins,
    allowsOpponentMacroWin,
    runPVS,
    chooseMove,
    scoreToWinProb,
    evaluatePosition
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = UltimateTTTAI;
}
