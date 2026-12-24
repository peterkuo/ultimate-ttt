#!/usr/bin/env node
'use strict';

// Gate 4: Isolated Targeted Mutation Testing (12 P0/P1 Mutants -> Target: 100% KILLED)
// Operates strictly in an isolated temp directory; NEVER modifies production files.

import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

const MUTANTS = [
  {
    id: 'M01',
    file: 'engine.js',
    desc: 'Break forced target sub-board enforcement',
    find: 'if (s.activeBoard >= 0 && b !== s.activeBoard) return false;',
    replace: 'if (s.activeBoard >= 99 && b !== s.activeBoard) return false;'
  },
  {
    id: 'M02',
    file: 'engine.js',
    desc: 'Allow playing inside already-closed sub-board',
    find: 'if ((s.macroClosed >> b) & 1) return false;',
    replace: 'if (false && ((s.macroClosed >> b) & 1)) return false;'
  },
  {
    id: 'M03',
    file: 'engine.js',
    desc: 'Break free-choice trigger when target sub-board is closed',
    find: 's.activeBoard = ((s.macroClosed >> c) & 1) ? -1 : c;',
    replace: 's.activeBoard = c;'
  },
  {
    id: 'M04',
    file: 'engine.js',
    desc: 'Break macro draw detection when all 9 sub-boards closed',
    find: 'if (s.macroClosed === 0x1FF) {',
    replace: 'if (s.macroClosed === 0x3FF) {'
  },
  {
    id: 'M05',
    file: 'engine.js',
    desc: 'Break sub-board draw detection when full',
    find: 'else if ((s.xBoards[b] | s.oBoards[b]) === 0x1FF) {',
    replace: 'else if ((s.xBoards[b] | s.oBoards[b]) === 0x3FF) {'
  },
  {
    id: 'M06',
    file: 'engine.js',
    desc: 'Break Zobrist turn XOR in makeMoveInPlace',
    find: 's.hLo = (s.hLo ^ Z_LO[zi] ^ Z_LO[oldAi] ^ Z_LO[Z_TURN_IDX]) >>> 0;',
    replace: 's.hLo = (s.hLo ^ Z_LO[zi] ^ Z_LO[oldAi]) >>> 0;'
  },
  {
    id: 'M07',
    file: 'engine.js',
    desc: 'Break unmakeMoveInPlace activeBoard restore',
    find: 's.activeBoard = undo.prevActive;',
    replace: 's.activeBoard = -1;'
  },
  {
    id: 'M08',
    file: 'engine.js',
    desc: 'Break finished-game legal-move lock',
    find: 'if (s.finished) return moves;',
    replace: 'if (false && s.finished) return moves;'
  },
  {
    id: 'M09',
    file: 'ai.js',
    desc: 'Break immediate macro-win detector',
    find: 'if (WIN_TABLE[mySub] && WIN_TABLE[myMacro | (1 << b)]) {',
    replace: 'if (false && WIN_TABLE[mySub] && WIN_TABLE[myMacro | (1 << b)]) {'
  },
  {
    id: 'M10',
    file: 'ai.js',
    desc: 'Disable opponentLevel win-rate Elo boost',
    find: 'const eloBoost = OPP_ELO_OFFSET[oppLv] || 0;',
    replace: 'const eloBoost = 0;'
  },
  {
    id: 'M11',
    file: 'pvp.js',
    desc: 'Disable stale matchId replay protection',
    find: "return { ok: false, reason: 'staleMatch' };",
    replace: 'return { ok: true };'
  },
  {
    id: 'M12',
    file: 'pvp.js',
    desc: 'Disable duplicate/out-of-order seq guard',
    find: "return { ok: false, reason: pkt.seq <= lastSeq ? 'duplicateOrOutOfOrder' : 'invalidSeq' };",
    replace: 'return { ok: true };'
  }
];

const workDir = mkdtempSync(join(tmpdir(), 'uttt-mut-'));
let killed = 0;
let survived = 0;

try {
  // Copy only the required JS & tools into isolated temp dir
  for (const f of ['engine.js', 'ai.js', 'classics.js', 'pvp.js']) {
    cpSync(join(ROOT, f), join(workDir, f));
  }
  cpSync(join(ROOT, 'tools', 'audit-ultimate-ttt.mjs'), join(workDir, 'tools', 'audit-ultimate-ttt.mjs'), { recursive: true });

  console.log(`=== Isolated Mutation Testing (${MUTANTS.length} targeted P0/P1 mutants) ===`);
  for (const m of MUTANTS) {
    const targetPath = join(workDir, m.file);
    const original = readFileSync(targetPath, 'utf8');
    if (!original.includes(m.find)) {
      console.error(`  [${m.id}] ERROR: target pattern not found in ${m.file}`);
      survived++;
      continue;
    }
    writeFileSync(targetPath, original.replace(m.find, m.replace), 'utf8');
    const res = spawnSync(process.execPath, [join(workDir, 'tools', 'audit-ultimate-ttt.mjs')], {
      cwd: workDir,
      encoding: 'utf8',
      timeout: 30000
    });
    writeFileSync(targetPath, original, 'utf8');

    if (res.status !== 0) {
      killed++;
      console.log(`  [${m.id}] KILLED   — ${m.desc}`);
    } else {
      survived++;
      console.log(`  [${m.id}] SURVIVED — ${m.desc}`);
    }
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

console.log(`\nMutation Score: ${killed}/${MUTANTS.length} (${Math.round((killed / MUTANTS.length) * 100)}%)`);
process.exit(survived === 0 ? 0 : 1);
