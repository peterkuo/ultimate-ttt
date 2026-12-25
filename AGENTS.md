# Ultimate Tic-Tac-Toe (`ultimate-ttt`) — 專案規範與指引

- 本專案為 `C:\projects\webApp` 底下的獨立靜態 Web App，完整遵循 `webapp-kit` 規範與 [二人對戰類共通規範](../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)（以 `xiangqi` 為完整功能母版）。
- 開工依序只讀本專案 `AGENTS.md` → `docs/HANDOFF.md` → `docs/KNOWLEDGE.md`（必先完整讀完第一層「願景／憲法／真人原話」與第二層「給人看的技術真相」，絕不擅改真人原話與憲法）；說「`收尾`」時依共用庫標準收尾 SOP 辦理。
- 授權：MIT License（© 2026 TaiOne）。
- 引擎：純 JS 9-word Bitboard ＋ 高速 PVS ＋ Zobrist TT（`engine.js`、`ai.js`），單一輕量版即達人類天花板，無需外部 WASM／NNUE。
- 專案例外：終極井字棋為完全資訊賽局（無隱藏手牌／船艦），故線上 P2P 不需 SHA-256 Commit-Reveal；其餘 9 項憲法清單 100% 完整實作。

## 常用指令（於本資料夾執行）
- 打包離線單檔：`node tools/offline.mjs`
- 產生圖示：`node tools/icons.mjs`
- 靜態與離線驗證：`node --test tools/verify.mjs`
- 6 道品質驗收（差分／不變量／對稱／戰術／P2P 故障注入）：`node tools/audit-ultimate-ttt.mjs`
- 隔離環境 12 題定向突變：`node tools/audit-mutation.mjs`
- L1–L6 分級校準：`node tools/calibrate-levels.mjs --games 40`
- 區網預覽（避開 4190）：`node tools/preview.mjs 4198 --lan 192.168.1.25`
