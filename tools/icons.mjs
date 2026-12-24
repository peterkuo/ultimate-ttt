// Generates crisp custom Ultimate Tic-Tac-Toe PNG icons (180, 192, 512)
// Stylized 3x3 macro grid with X and O in TaiOne palette (#38574a, #f4f1e8, #b52b27)
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function drawIcon(n) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const bg = 0x38574a;
  const gridCol = 0xf4f1e8;
  const xCol = 0xf4f1e8;
  const oCol = 0xe8b878;

  const pad = n * 0.14;
  const span = n - pad * 2;
  const cell = span / 3;
  const lineW = Math.max(2, n * 0.028);

  for (let y = 0; y < n; y++) {
    const rowOff = y * (n * 3 + 1);
    data[rowOff] = 0;
    for (let x = 0; x < n; x++) {
      let col = bg;
      const inBox = x >= pad && x <= n - pad && y >= pad && y <= n - pad;
      if (inBox) {
        const lx = x - pad;
        const ly = y - pad;
        // Macro 3x3 grid lines
        const onV = Math.abs(lx - cell) < lineW || Math.abs(lx - cell * 2) < lineW;
        const onH = Math.abs(ly - cell) < lineW || Math.abs(ly - cell * 2) < lineW;
        if (onV || onH) {
          col = gridCol;
        } else {
          // Center cell (1,1): big X; top-left (0,0) and bottom-right (2,2): O
          const gx = Math.min(2, Math.floor(lx / cell));
          const gy = Math.min(2, Math.floor(ly / cell));
          const cx = lx - (gx + 0.5) * cell;
          const cy = ly - (gy + 0.5) * cell;
          const r = cell * 0.31;
          const stroke = Math.max(1.8, cell * 0.11);
          if ((gx === 1 && gy === 1) || (gx === 2 && gy === 0) || (gx === 0 && gy === 2)) {
            // Draw X
            const d1 = Math.abs(cx - cy) / Math.SQRT2;
            const d2 = Math.abs(cx + cy) / Math.SQRT2;
            if ((d1 < stroke || d2 < stroke) && Math.abs(cx) < r && Math.abs(cy) < r) {
              col = xCol;
            }
          } else if ((gx === 0 && gy === 0) || (gx === 2 && gy === 2)) {
            // Draw O
            const dist = Math.hypot(cx, cy);
            if (Math.abs(dist - r * 0.85) < stroke) {
              col = oCol;
            }
          }
        }
      }
      data.writeUIntBE(col, rowOff + 1 + x * 3, 3);
    }
  }

  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  writeFileSync(`icons/app-${n}.png`, drawIcon(n));
}
console.log('Generated custom Ultimate Tic-Tac-Toe icons (180, 192, 512).');
