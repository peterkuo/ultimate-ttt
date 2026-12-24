'use strict';

// Ultimate Tic-Tac-Toe (9x9) pure-JS 9-word Bitboard Engine
// MIT License — © 2026 TaiOne

const UltimateTTTEngine = (() => {
  const EMPTY = 0;
  const X = 1;
  const O = 2;
  const DRAW = 3;

  const WIN_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];
  const WIN_MASKS = [
    0x007, 0x038, 0x1C0,
    0x049, 0x092, 0x124,
    0x111, 0x054
  ];

  const MACRO_NAMES = ['A1', 'B1', 'C1', 'A2', 'B2', 'C2', 'A3', 'B3', 'C3'];
  const MICRO_NAMES = ['a1', 'b1', 'c1', 'a2', 'b2', 'c2', 'a3', 'b3', 'c3'];

  // Precomputed 512-entry lookup tables for 3x3 bitboards
  const WIN_TABLE = new Uint8Array(512);
  const WIN_LINE_IDX = new Int8Array(512);
  const POPCOUNT = new Uint8Array(512);
  // THREAT_BITS[mask] = bitmask of single cells that complete a 3-in-a-row given `mask` (ignoring opp occupancy)
  const THREAT_BITS = new Uint16Array(512);

  WIN_LINE_IDX.fill(-1);
  for (let m = 0; m < 512; m++) {
    let pc = 0;
    for (let i = 0; i < 9; i++) if ((m >> i) & 1) pc++;
    POPCOUNT[m] = pc;
    for (let li = 0; li < 8; li++) {
      const wm = WIN_MASKS[li];
      if ((m & wm) === wm) {
        WIN_TABLE[m] = 1;
        if (WIN_LINE_IDX[m] === -1) WIN_LINE_IDX[m] = li;
      }
      const overlap = m & wm;
      if (POPCOUNT[overlap] === 2) {
        THREAT_BITS[m] |= (wm ^ overlap);
      }
    }
  }

  // Deterministic Zobrist keys (two 32-bit halves for fast JS XOR)
  const Z_LO = new Uint32Array(81 * 2 + 11);
  const Z_HI = new Uint32Array(81 * 2 + 11);
  {
    let s1 = 0x9E3779B9 >>> 0;
    let s2 = 0x85EBCA6B >>> 0;
    function next32() {
      s1 = (Math.imul(s1 ^ (s1 >>> 15), 0x735A2D97) + 0xA4093822) >>> 0;
      s2 = (Math.imul(s2 ^ (s2 >>> 13), 0xC2B2AE35) + 0x299F31D0) >>> 0;
      return (s1 ^ s2) >>> 0;
    }
    for (let i = 0; i < Z_LO.length; i++) {
      Z_LO[i] = next32();
      Z_HI[i] = next32();
    }
  }
  const Z_TURN_IDX = 162;
  const Z_ACTIVE_BASE = 163; // 0..8 for activeBoard 0..8, 9 for activeBoard === -1

  function zCellIdx(move, player) {
    return move * 2 + (player === X ? 0 : 1);
  }

  function zActiveIdx(activeBoard) {
    return Z_ACTIVE_BASE + (activeBoard < 0 ? 9 : activeBoard);
  }

  function computeHash(state) {
    let lo = 0, hi = 0;
    for (let b = 0; b < 9; b++) {
      let xm = state.xBoards[b];
      while (xm) {
        const bit = xm & -xm;
        const c = 31 - Math.clz32(bit);
        const zi = zCellIdx(b * 9 + c, X);
        lo ^= Z_LO[zi]; hi ^= Z_HI[zi];
        xm ^= bit;
      }
      let om = state.oBoards[b];
      while (om) {
        const bit = om & -om;
        const c = 31 - Math.clz32(bit);
        const zi = zCellIdx(b * 9 + c, O);
        lo ^= Z_LO[zi]; hi ^= Z_HI[zi];
        om ^= bit;
      }
    }
    if (state.turn === O) {
      lo ^= Z_LO[Z_TURN_IDX]; hi ^= Z_HI[Z_TURN_IDX];
    }
    const ai = zActiveIdx(state.activeBoard);
    lo ^= Z_LO[ai]; hi ^= Z_HI[ai];
    return { lo: lo >>> 0, hi: hi >>> 0 };
  }

  function createInitialState(firstPlayer = X) {
    const turn = firstPlayer === O ? O : X;
    const s = {
      xBoards: new Uint16Array(9),
      oBoards: new Uint16Array(9),
      macroX: 0,
      macroO: 0,
      macroDraw: 0,
      macroClosed: 0,
      turn,
      activeBoard: -1,
      winner: 0,
      winLine: null,
      finished: false,
      ply: 0,
      lastMove: -1,
      hLo: 0,
      hHi: 0
    };
    const h = computeHash(s);
    s.hLo = h.lo;
    s.hHi = h.hi;
    return s;
  }

  function cloneState(s) {
    return {
      xBoards: new Uint16Array(s.xBoards),
      oBoards: new Uint16Array(s.oBoards),
      macroX: s.macroX,
      macroO: s.macroO,
      macroDraw: s.macroDraw,
      macroClosed: s.macroClosed,
      turn: s.turn,
      activeBoard: s.activeBoard,
      winner: s.winner,
      winLine: s.winLine ? s.winLine.slice() : null,
      finished: s.finished,
      ply: s.ply,
      lastMove: s.lastMove,
      hLo: s.hLo,
      hHi: s.hHi
    };
  }

  function recomputeMacros(s) {
    let mx = 0, mo = 0, md = 0;
    for (let b = 0; b < 9; b++) {
      const xm = s.xBoards[b] & 0x1FF;
      const om = s.oBoards[b] & 0x1FF;
      if (WIN_TABLE[xm]) mx |= (1 << b);
      else if (WIN_TABLE[om]) mo |= (1 << b);
      else if ((xm | om) === 0x1FF) md |= (1 << b);
    }
    s.macroX = mx;
    s.macroO = mo;
    s.macroDraw = md;
    s.macroClosed = mx | mo | md;

    if (WIN_TABLE[mx]) {
      s.winner = X;
      s.winLine = WIN_LINES[WIN_LINE_IDX[mx]].slice();
      s.finished = true;
    } else if (WIN_TABLE[mo]) {
      s.winner = O;
      s.winLine = WIN_LINES[WIN_LINE_IDX[mo]].slice();
      s.finished = true;
    } else if (s.macroClosed === 0x1FF) {
      s.winner = DRAW;
      s.winLine = null;
      s.finished = true;
    } else {
      s.winner = 0;
      s.winLine = null;
      s.finished = false;
    }
    if (!s.finished && s.activeBoard >= 0 && ((s.macroClosed >> s.activeBoard) & 1)) {
      s.activeBoard = -1;
    }
    const h = computeHash(s);
    s.hLo = h.lo;
    s.hHi = h.hi;
    return s;
  }

  function isLegalMove(s, move) {
    if (s.finished) return false;
    if (!Number.isInteger(move) || move < 0 || move >= 81) return false;
    const b = (move / 9) | 0;
    const c = move % 9;
    if ((s.macroClosed >> b) & 1) return false;
    if (s.activeBoard >= 0 && b !== s.activeBoard) return false;
    const occ = s.xBoards[b] | s.oBoards[b];
    return ((occ >> c) & 1) === 0;
  }

  function getLegalMoves(s, out) {
    const moves = out || [];
    moves.length = 0;
    if (s.finished) return moves;
    if (s.activeBoard >= 0) {
      const b = s.activeBoard;
      let free = (~(s.xBoards[b] | s.oBoards[b])) & 0x1FF;
      const base = b * 9;
      while (free) {
        const bit = free & -free;
        moves.push(base + (31 - Math.clz32(bit)));
        free ^= bit;
      }
      return moves;
    }
    let openBoards = (~s.macroClosed) & 0x1FF;
    while (openBoards) {
      const bBit = openBoards & -openBoards;
      const b = 31 - Math.clz32(bBit);
      let free = (~(s.xBoards[b] | s.oBoards[b])) & 0x1FF;
      const base = b * 9;
      while (free) {
        const bit = free & -free;
        moves.push(base + (31 - Math.clz32(bit)));
        free ^= bit;
      }
      openBoards ^= bBit;
    }
    return moves;
  }

  function getActiveBoardsMask(s) {
    if (s.finished) return 0;
    if (s.activeBoard >= 0) return (1 << s.activeBoard);
    return (~s.macroClosed) & 0x1FF;
  }

  // Fast in-place makeMove returning an undo record (for AI search)
  function makeMoveInPlace(s, move) {
    const b = (move / 9) | 0;
    const c = move % 9;
    const me = s.turn;
    const undo = {
      move,
      prevActive: s.activeBoard,
      prevMacroX: s.macroX,
      prevMacroO: s.macroO,
      prevMacroDraw: s.macroDraw,
      prevMacroClosed: s.macroClosed,
      prevWinner: s.winner,
      prevWinLine: s.winLine,
      prevFinished: s.finished,
      prevLastMove: s.lastMove,
      prevHLo: s.hLo,
      prevHHi: s.hHi
    };

    const oldAi = zActiveIdx(s.activeBoard);
    const zi = zCellIdx(move, me);
    s.hLo = (s.hLo ^ Z_LO[zi] ^ Z_LO[oldAi] ^ Z_LO[Z_TURN_IDX]) >>> 0;
    s.hHi = (s.hHi ^ Z_HI[zi] ^ Z_HI[oldAi] ^ Z_HI[Z_TURN_IDX]) >>> 0;

    if (me === X) {
      s.xBoards[b] |= (1 << c);
      if (WIN_TABLE[s.xBoards[b]]) {
        s.macroX |= (1 << b);
        s.macroClosed |= (1 << b);
        if (WIN_TABLE[s.macroX]) {
          s.winner = X;
          s.winLine = WIN_LINES[WIN_LINE_IDX[s.macroX]];
          s.finished = true;
        }
      } else if ((s.xBoards[b] | s.oBoards[b]) === 0x1FF) {
        s.macroDraw |= (1 << b);
        s.macroClosed |= (1 << b);
      }
    } else {
      s.oBoards[b] |= (1 << c);
      if (WIN_TABLE[s.oBoards[b]]) {
        s.macroO |= (1 << b);
        s.macroClosed |= (1 << b);
        if (WIN_TABLE[s.macroO]) {
          s.winner = O;
          s.winLine = WIN_LINES[WIN_LINE_IDX[s.macroO]];
          s.finished = true;
        }
      } else if ((s.xBoards[b] | s.oBoards[b]) === 0x1FF) {
        s.macroDraw |= (1 << b);
        s.macroClosed |= (1 << b);
      }
    }

    if (!s.finished) {
      if (s.macroClosed === 0x1FF) {
        s.winner = DRAW;
        s.winLine = null;
        s.finished = true;
        s.activeBoard = -1;
      } else {
        s.activeBoard = ((s.macroClosed >> c) & 1) ? -1 : c;
      }
    } else {
      s.activeBoard = -1;
    }

    const newAi = zActiveIdx(s.activeBoard);
    s.hLo = (s.hLo ^ Z_LO[newAi]) >>> 0;
    s.hHi = (s.hHi ^ Z_HI[newAi]) >>> 0;

    s.turn = me === X ? O : X;
    s.ply++;
    s.lastMove = move;
    return undo;
  }

  function unmakeMoveInPlace(s, undo) {
    const b = (undo.move / 9) | 0;
    const c = undo.move % 9;
    const prevPlayer = s.turn === X ? O : X;
    if (prevPlayer === X) s.xBoards[b] &= ~(1 << c);
    else s.oBoards[b] &= ~(1 << c);
    s.turn = prevPlayer;
    s.ply--;
    s.activeBoard = undo.prevActive;
    s.macroX = undo.prevMacroX;
    s.macroO = undo.prevMacroO;
    s.macroDraw = undo.prevMacroDraw;
    s.macroClosed = undo.prevMacroClosed;
    s.winner = undo.prevWinner;
    s.winLine = undo.prevWinLine;
    s.finished = undo.prevFinished;
    s.lastMove = undo.prevLastMove;
    s.hLo = undo.prevHLo;
    s.hHi = undo.prevHHi;
  }

  // Immutable applyMove (returns new state or null if illegal)
  function applyMove(s, move) {
    if (!isLegalMove(s, move)) return null;
    const next = cloneState(s);
    makeMoveInPlace(next, move);
    if (next.winLine) next.winLine = next.winLine.slice();
    return next;
  }

  function getCell(s, move) {
    const b = (move / 9) | 0;
    const c = move % 9;
    if ((s.xBoards[b] >> c) & 1) return X;
    if ((s.oBoards[b] >> c) & 1) return O;
    return EMPTY;
  }

  function getMacroCell(s, b) {
    if ((s.macroX >> b) & 1) return X;
    if ((s.macroO >> b) & 1) return O;
    if ((s.macroDraw >> b) & 1) return DRAW;
    return EMPTY;
  }

  function moveToNotation(move) {
    if (!Number.isInteger(move) || move < 0 || move >= 81) return '--';
    return MACRO_NAMES[(move / 9) | 0] + '-' + MICRO_NAMES[move % 9];
  }

  function notationToMove(str) {
    if (typeof str !== 'string') return -1;
    const clean = str.trim().replace(/^[\d]+\.+/, '').trim();
    const m = /^([A-Ca-c][1-3])\s*[-/:]?\s*([A-Ca-c][1-3])$/.exec(clean);
    if (!m) return -1;
    const bi = MACRO_NAMES.indexOf(m[1].toUpperCase());
    const ci = MICRO_NAMES.indexOf(m[2].toLowerCase());
    if (bi < 0 || ci < 0) return -1;
    return bi * 9 + ci;
  }

  // UTTT-FEN format: "<9 sub-boards separated by '/' with RLE digits 1-9 or X/O> <x|o> <A1..C3|->"
  function toFen(s) {
    const parts = [];
    for (let b = 0; b < 9; b++) {
      let row = '';
      let run = 0;
      for (let c = 0; c < 9; c++) {
        const isX = (s.xBoards[b] >> c) & 1;
        const isO = (s.oBoards[b] >> c) & 1;
        if (!isX && !isO) {
          run++;
        } else {
          if (run > 0) { row += String(run); run = 0; }
          row += isX ? 'X' : 'O';
        }
      }
      if (run > 0) row += String(run);
      parts.push(row || '9');
    }
    const turnChar = s.turn === O ? 'o' : 'x';
    const activeChar = s.activeBoard >= 0 ? MACRO_NAMES[s.activeBoard] : '-';
    return `${parts.join('/')} ${turnChar} ${activeChar}`;
  }

  function fromFen(fenStr) {
    if (typeof fenStr !== 'string') return null;
    const trimmed = fenStr.trim();
    if (!trimmed) return null;
    const tokens = trimmed.split(/\s+/);
    if (tokens.length < 1) return null;
    const boards = tokens[0].split('/');
    if (boards.length !== 9) return null;

    const s = createInitialState(X);
    let ply = 0;
    for (let b = 0; b < 9; b++) {
      let c = 0;
      for (const ch of boards[b]) {
        if (ch >= '1' && ch <= '9') {
          c += Number(ch);
        } else if (ch === '.' || ch === '_') {
          c += 1;
        } else if (ch === 'X' || ch === 'x') {
          if (c >= 9) return null;
          s.xBoards[b] |= (1 << c);
          c++;
          ply++;
        } else if (ch === 'O' || ch === 'o') {
          if (c >= 9) return null;
          s.oBoards[b] |= (1 << c);
          c++;
          ply++;
        } else {
          return null;
        }
      }
      if (c !== 9) return null;
    }
    s.ply = ply;
    if (tokens[1]) {
      const t = tokens[1].toLowerCase();
      if (t === 'x' || t === '1') s.turn = X;
      else if (t === 'o' || t === '2') s.turn = O;
      else return null;
    } else {
      s.turn = (ply % 2 === 0) ? X : O;
    }
    if (tokens[2]) {
      const act = tokens[2].toUpperCase();
      if (act === '-' || act === '*' || act === 'ANY') {
        s.activeBoard = -1;
      } else {
        const bi = MACRO_NAMES.indexOf(act);
        if (bi < 0) return null;
        s.activeBoard = bi;
      }
    } else {
      s.activeBoard = -1;
    }
    recomputeMacros(s);
    return s;
  }

  function formatMoveList(moves, initialFen = null) {
    const lines = [];
    if (initialFen) lines.push(`[FEN "${initialFen}"]`);
    const tokens = [];
    for (let i = 0; i < moves.length; i++) {
      const note = moveToNotation(moves[i]);
      if (i % 2 === 0) tokens.push(`${(i >> 1) + 1}. ${note}`);
      else tokens.push(note);
    }
    if (tokens.length > 0) lines.push(tokens.join(' '));
    return lines.join('\n');
  }

  // Parse pasted UTTT-FEN, move list, or [FEN "..."] + moves
  function parseNotation(text) {
    if (typeof text !== 'string') return null;
    const raw = text.trim();
    if (!raw) return null;

    // 1. Check for [FEN "..."] header
    let initialFen = null;
    let body = raw;
    const fenHeader = /\[FEN\s+"([^"]+)"\]/i.exec(raw);
    if (fenHeader) {
      initialFen = fenHeader[1].trim();
      body = raw.replace(/\[[^\]]*\]/g, ' ').trim();
    }

    // 2. If no header and looks like bare FEN (contains 8 slashes)
    if (!initialFen) {
      const firstLine = raw.split(/\r?\n/)[0].trim();
      if ((firstLine.match(/\//g) || []).length === 8) {
        const parsedFen = fromFen(firstLine);
        if (parsedFen) {
          const rest = raw.slice(firstLine.length).trim();
          if (!rest) {
            return { initialState: parsedFen, initialFen: toFen(parsedFen), moves: [], finalState: parsedFen };
          }
          initialFen = toFen(parsedFen);
          body = rest;
        }
      }
    }

    const startState = initialFen ? fromFen(initialFen) : createInitialState(X);
    if (!startState) return null;

    // Strip comments { ... } and move numbers "1." or "1..."
    const cleaned = body
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/;[^\r\n]*/g, ' ')
      .replace(/\b\d+\.+/g, ' ')
      .replace(/\b(?:1-0|0-1|1\/2-1\/2|\*)\b/g, ' ')
      .trim();

    const moves = [];
    let cur = cloneState(startState);
    if (cleaned) {
      const tokens = cleaned.split(/[\s,;]+/).filter(Boolean);
      for (const tok of tokens) {
        const mv = notationToMove(tok);
        if (mv < 0) return null;
        const next = applyMove(cur, mv);
        if (!next) return null;
        moves.push(mv);
        cur = next;
      }
    }
    return {
      initialState: startState,
      initialFen: initialFen ? toFen(startState) : null,
      moves,
      finalState: cur
    };
  }

  function replayMoves(moves, initialState = null) {
    let s = initialState ? cloneState(initialState) : createInitialState(X);
    for (const mv of moves) {
      const next = applyMove(s, mv);
      if (!next) return null;
      s = next;
    }
    return s;
  }

  // D4 symmetry (8 transforms: 0=id, 1=rot90, 2=rot180, 3=rot270, 4=flipH, 5=flipH+rot90, 6=flipV, 7=flipH+rot270)
  const D4_MAP = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8],
    [2, 5, 8, 1, 4, 7, 0, 3, 6],
    [8, 7, 6, 5, 4, 3, 2, 1, 0],
    [6, 3, 0, 7, 4, 1, 8, 5, 2],
    [2, 1, 0, 5, 4, 3, 8, 7, 6],
    [8, 5, 2, 7, 4, 1, 6, 3, 0],
    [6, 7, 8, 3, 4, 5, 0, 1, 2],
    [0, 3, 6, 1, 4, 7, 2, 5, 8]
  ];

  function transformIdx(idx, sym) {
    return D4_MAP[sym & 7][idx];
  }

  function transformMove(move, sym) {
    const b = (move / 9) | 0;
    const c = move % 9;
    return transformIdx(b, sym) * 9 + transformIdx(c, sym);
  }

  function transformMask9(mask, sym) {
    let out = 0;
    const map = D4_MAP[sym & 7];
    for (let i = 0; i < 9; i++) {
      if ((mask >> i) & 1) out |= (1 << map[i]);
    }
    return out;
  }

  function transformState(s, sym) {
    const out = createInitialState(s.turn);
    const map = D4_MAP[sym & 7];
    for (let b = 0; b < 9; b++) {
      const nb = map[b];
      out.xBoards[nb] = transformMask9(s.xBoards[b], sym);
      out.oBoards[nb] = transformMask9(s.oBoards[b], sym);
    }
    out.activeBoard = s.activeBoard >= 0 ? map[s.activeBoard] : -1;
    out.ply = s.ply;
    out.lastMove = s.lastMove >= 0 ? transformMove(s.lastMove, sym) : -1;
    recomputeMacros(out);
    return out;
  }

  function positionKey(s) {
    return `${s.hLo.toString(16)}:${s.hHi.toString(16)}`;
  }

  return {
    EMPTY, X, O, DRAW,
    WIN_LINES, WIN_MASKS,
    WIN_TABLE, WIN_LINE_IDX, POPCOUNT, THREAT_BITS,
    MACRO_NAMES, MICRO_NAMES,
    createInitialState,
    cloneState,
    recomputeMacros,
    isLegalMove,
    getLegalMoves,
    getActiveBoardsMask,
    makeMoveInPlace,
    unmakeMoveInPlace,
    applyMove,
    getCell,
    getMacroCell,
    moveToNotation,
    notationToMove,
    toFen,
    fromFen,
    formatMoveList,
    parseNotation,
    replayMoves,
    transformIdx,
    transformMove,
    transformState,
    positionKey
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = UltimateTTTEngine;
}
