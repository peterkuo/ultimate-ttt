# 專案交接 — 終極井字棋（`ultimate-ttt`）

## 目標與使用情境
- 建立獨立靜態 Web App「終極井字棋（`ultimate-ttt`）」，提供 9×9 大井套 9 小井對弈、6 階純 JS Bitboard PVS AI、動態勝率評估（`opponentLevel`）、經典名局打譜、互動擺殘局、棋譜匯出與貼上匯入、獨立分享與 QR Code、以及 WebRTC P2P 4 碼開房＋最多 8 人唯讀觀戰。
- 適用裝置：全裝置（桌機 `1280×800` 雙欄、手機 `390×844` 單欄，皆 0px 水平溢位）。

## 使用者已確認的偏好、專案例外及原因
- **標準終極井字棋規則**：已分勝負小井鎖定禁止再落子；落子格指向已結束或已滿小井時，對手獲得全盤任意未結束小井自由落子權；大井連三獲勝，全盤封閉無連三判和局。
- **單一輕量版（MIT）**：純 JS 9-word Bitboard ＋ PVS ＋ Zobrist TT 已達人類天花板（L6 P95 106ms），不另出 `-master` 版。
- **憲法 9 項清單 0 省略**：全數實作；本棋種為完全資訊賽局，P2P 不需 SHA-256 Commit-Reveal。
- **R053 分享按鈕歸類**：互動對戰／殘局分享型 App，獨立彎箭頭「分享」按鈕置於主頁頂列右端。

## 檔案分工、資料保存、版本與快取機制
- `engine.js`：9-word Bitboard 引擎、UTTT-FEN、座標棋譜解析、Zobrist 雜湊、D4 對稱變換。
- `ai.js`：Bitboard Negamax PVS ＋ Zobrist TT ＋ 1-ply 必勝／必防守衛 ＋ `opponentLevel` 勝率模型。
- `classics.js`：8 局經典開局／戰術陷阱／殘局題庫。
- `pvp.js`：PeerJS WebRTC P2P 傳輸、最多 8 人觀戰、防重放／防偽造 `createProtocolGuard`。
- `qr.js`：`@paulmillr/qr`（MIT），直接呼叫 `QrEncode(url, 'svg', { ecc: 'medium', border: 2 })`。
- `app.js` / `index.html` / `style.css` / `locales.js`：完整 18 語系 UI 與 `localStorage`（`uttt_v1_state`、`uttt_v1_prefs`）狀態保存。
- 版本：`v001`（`version.js`），Service Worker 依 `sw.js` 區分瀏覽器自動更新與安裝版手動更新。

## 單檔離線版產生與驗收、授權和素材來源
- 以 `node tools/offline.mjs` 產生 `offline.html`，已通過 `node --test tools/verify.mjs`（18/18 PASS）。
- 授權：MIT License；圖示由 `tools/icons.mjs` 程式自繪，無外部素材依賴。

## 本機預覽、測試、建置及發布指令
```powershell
node tools/offline.mjs
node --test tools/verify.mjs
node tools/audit-ultimate-ttt.mjs
node tools/audit-mutation.mjs
node tools/calibrate-levels.mjs --games 40
node tools/preview.mjs 4198 --lan 192.168.1.25
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 尚未初始化 Git、尚未提交、尚未推送、尚未登記 `webApps`（等待使用者試玩並回覆「發布」）。

## 已測項目與結果、實機待測項目
- 已測且全過：6 道品質驗收、12/12 定向突變、L1–L6 校準、`verify.mjs` 18/18、Playwright 桌機 `1280×800` 與手機 `390×844` 完整流程 E2E（詳見 `AUDIT_REPORT.md`）。
- 實機待測：使用者手機區網試玩（`http://192.168.1.25:4198`）與雙裝置實際 WebRTC P2P 連線確認。

## 已知限制與下一步
- 區網預覽伺服器目前運行於 `http://192.168.1.25:4198`。
- 下一步：待使用者試玩確認並指示「發布」後，再建立獨立 Git 儲存庫（`main`）、提交、推送 GitHub Pages 並同步 `webApps` 清單。
