# Ultimate Tic-Tac-Toe (`ultimate-ttt` v001) — 品質驗收報告

- **驗收日期**：2026-12-25
- **授權**：MIT License（© 2026 TaiOne）
- **架構**：純 JS 9-word Bitboard ＋ PVS ＋ Zobrist TT（單一輕量版）

## 一、6 道強制品質驗收結果

| 驗收關卡 | 測試工具 | 量化結果 | 狀態 |
| --- | --- | --- | --- |
| 1. 獨立 Reference Model 差分測試 | `tools/audit-ultimate-ttt.mjs` | 2,000 局（117,819 步；X:819 O:753 D:428；自由落子 15,019 次；已勝小井禁下守衛 165,017 次）0 差異 | **PASS** |
| 2. 不變量與 D4 對稱性 | `tools/audit-ultimate-ttt.mjs` | 200 局 Zobrist 增量雜湊 100% 吻合、Make/Unmake 嚴格還原、8 態 D4 對稱性 100% 一致 | **PASS** |
| 3. AI 戰術回歸與 `opponentLevel` | `tools/audit-ultimate-ttt.mjs` | 8 局經典題庫 100% 合法；L3–L6 必勝/必防 0 漏殺；`opponentLevel` 勝率單調且不遮蔽嚴重失誤 | **PASS** |
| 4. 隔離環境定向突變測試 | `tools/audit-mutation.mjs` | 12 題 P0/P1 突變體（`M01`–`M12`）於隔離暫存目錄執行，**12/12（100%）KILLED** | **PASS** |
| 5. P2P 故障注入與協議防呆 | `tools/audit-ultimate-ttt.mjs` | 重複 seq、亂序 seq、舊 `matchId` 重放、非法座標、角色偽造、輔助權限全數攔截 | **PASS** |
| 6. `webapp-kit` 與實機雙視窗 E2E | `tools/verify.mjs` + Playwright (Edge) | `verify.mjs` 18/18 PASS（18 語系、`offline.html`、`sw.js`、`QrEncode`）；桌機 `1280×800` 與手機 `390×844` 均 0 錯誤、0px 溢位、QR `<svg>` 實機渲染、打譜/擺殘局/貼上匯入/評估/重整還原全過 | **PASS** |

## 二、L1–L6 分級穩定性校準（`tools/calibrate-levels.mjs --games 40`）

| 對戰組合 | 勝率（目標 65%–92%） | 戰績 (W-D-L) | 估算 Elo 差 | P95 延遲（L1–L5 ≤ 400ms / L6 ≤ 1000ms） | 狀態 |
| --- | --- | --- | --- | --- | --- |
| L2 vs L1 | **88.8%** | 34-3-3 | +359 | L1 `0.0ms` / L2 `0.3ms` | **PASS** |
| L3 vs L2 | **87.5%** | 32-6-2 | +338 | L2 `0.1ms` / L3 `0.4ms` | **PASS** |
| L4 vs L3 | **73.8%** | 25-9-6 | +179 | L3 `0.4ms` / L4 `0.6ms` | **PASS** |
| L5 vs L4 | **78.8%** | 27-9-4 | +228 | L4 `0.5ms` / L5 `12.4ms` | **PASS** |
| L6 vs L5 | **71.3%** | 26-5-9 | +158 | L5 `12.6ms` / L6 `106.0ms` | **PASS** |

- **L3–L6 一步必勝／必防漏殺率**：`0%`（PASS）
- **L4–L6 同局面重複 5 次確定性**：`100%`（PASS）
