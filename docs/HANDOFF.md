# 專案交接 — 終極井字棋（`ultimate-ttt`）

## 目標與使用情境
- 建立獨立靜態 Web App「終極井字棋（`ultimate-ttt`）」，提供 9×9 大井套 9 小井對弈、6 階純 JS Bitboard PVS AI、動態勝率評估（`opponentLevel`）、經典名局打譜、互動擺殘局、棋譜匯出與貼上匯入、獨立分享與 QR Code、以及 WebRTC P2P 4 碼開房＋最多 8 人唯讀觀戰。
- 適用裝置：全裝置（桌機 `1280×800` 雙欄、手機 `390×844` 單欄，皆 0px 水平溢位）。

## 使用者已確認的偏好、專案例外及原因
- **標準終極井字棋規則**：已分勝負小井鎖定禁止再落子；落子格指向已結束或已滿小井時，對手獲得全盤任意未結束小井自由落子權；大井連三獲勝，全盤封閉無連三判和局。
- **單一輕量版（MIT）**：純 JS 9-word Bitboard ＋ PVS ＋ Zobrist TT 已達人類天花板（L6 P95 106ms），不另出 `-master` 版。
- **憲法 9 項清單 0 省略**：全數實作；本棋種為完全資訊賽局，P2P 不需 SHA-256 Commit-Reveal。
- **R053 分享按鈕歸類**：互動對戰／殘局分享型 App，獨立彎箭頭「分享」按鈕置於主頁頂列右端；`#shareDialog` 頂部新增「分享 App 連結」（優先呼叫 `navigator.share`，不支援降級複製乾淨正式網址＋1.8s Toast），保留盤面連結、QR Code、棋譜與 P2P 房號連結。

## 檔案分工、資料保存、版本與快取機制
- `engine.js`：9-word Bitboard 引擎、UTTT-FEN、座標棋譜解析、Zobrist 雜湊、D4 對稱變換。
- `ai.js`：Bitboard Negamax PVS ＋ Zobrist TT ＋ 1-ply 必勝／必防守衛 ＋ `opponentLevel` 勝率模型。
- `classics.js`：8 局經典開局／戰術陷阱／殘局題庫。
- `pvp.js`：PeerJS WebRTC P2P 傳輸、最多 8 人觀戰、防重放／防偽造 `createProtocolGuard`。
- `qr.js`：`@paulmillr/qr`（MIT），直接呼叫 `QrEncode(url, 'svg', { ecc: 'medium', border: 2 })`。
- `app.js` / `index.html` / `style.css` / `locales.js`：完整 18 語系 UI（含 R053 系統分享按鈕與 1.8s Toast、全域錯誤逃生出口、`?`/`Esc` 快捷鍵、SVG 鍵盤可操作）、`localStorage`（`uttt_v1_state`、`uttt_v1_prefs`，皆帶 `schemaVersion: 1` 與損毀降級）。
- 版本：`v003`（`version.js`），已封存 `v001` 歷史離線快照（`history/v001.html`、`history/index.json`）；Service Worker 依 `sw.js` 區分瀏覽器自動更新與安裝版手動更新。
- CI：`.github/workflows/verify.yml`（執行 `verify.mjs`、6 道稽核、12 題突變測試與 L1–L6 20 局校準）。

## 單檔離線版產生與驗收、授權和素材來源
- 以 `node tools/prepare-preview.mjs` 編版 `v002` 並產生 `offline.html`，已通過 `node --test tools/verify.mjs`（18/18 PASS）。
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
- **GitHub 儲存庫**：https://github.com/peterkuo/ultimate-ttt （Public）
- **分支與 Pages 來源**：`main` 分支根目錄（`/`），`https_enforced: true`
- **首版 `v001` 發布提交**：`de099e143312f399fb63f7e0eacbd697cb84fad5`（已封存至 `history/v001.html`）
- **本輪 `v003`（2026-12-26，依 `docs/REVIEW.md` 完成 Top 3 與關鍵 Bug 修繕）**：
  1. 修復 P2P `req_rematch` 改採確定性遞增 `nextMatchId`（不再各自用 `Date.now()` 造成錯序斷線），並於 `req_undo` / `req_rematch` / `req_rules` 核准後同步 `broadcastSpectators`。
  2. `?room=XXXX` 進房連線等待期間鎖定單機落子，於主畫面 `#statusText` 顯性顯示「正在加入房間 #XXXX」並提供一鍵取消鈕。
  3. `runImport('play')` 與 `#fen=` 載入後自動對齊 `humanSide = currentState.turn`，並開放 `#resumeAiBtn` 徹底根除 O 先手死鎖。
  4. 修復 `classics.js` 題庫（含第 3 題 `avoid-free-choice` 與 `center-gambit` / `corner-control` / `endgame-defend-and-counter`）使 8 題走步 100% 合法無截斷。
  5. 主頁 80/20 減法：將 `#language` 與 `#evalProfileSelect` 收進 `#helpDialog .prefs-box`，`#playBar` 精簡為 2 排 6 鍵；單人模式 `#modeBadge` 顯性顯示執 X / 執 O；終局動態高亮 `#newGameQuickBtn`（`.primary-btn`）；擺殘局 `#setupClearBtn` 支援清空後一鍵復原（R099）；18 語系同步補齊 `pvpJoining` / `setupCleared` 並重建 `offline.html`。
- **前版 `v002`**：R2 規範升級（`webapp-kit` `d6540e5`）、四層知識庫、OG meta、CSS Tokens、`--tap-min: 44px`、WCAG AA、`prefers-reduced-motion`、全域錯誤逃生出口、`schemaVersion`、R053 分享、快捷鍵 `?`/`Esc`、SVG 鍵盤可操作、P2P `pvpOutSeq` 錯序修正與 GitHub Actions CI。
- **GitHub Pages 部署紀錄**：`v001` Deployment ID `8832435066`（`success`）；`v002` 推送後由 GitHub Actions 與 Pages 自動驗證部署。
- **正式網址**：https://peterkuo.github.io/ultimate-ttt/
- **清單同步狀態**：
  - Local 測試清單：已登記完成（`ultimate-ttt`）。
  - GitHub 公開清單 `webApps`：本輪不修改，交由協調者統一批次同步。

## 已測項目與結果、實機待測項目
- 已測且全過（`v003`）：`verify.mjs` 18/18 PASS、`audit-ultimate-ttt.mjs` 4 道稽核全過（含 8 題 classics 零截斷與 P2P rematch 確定性 `matchId` 同步）、`stability-lint ultimate-ttt`（0 error / 0 warn）、`stability-smoke ultimate-ttt`（5/5 gates PASS）。
- 已測且全過（`v002`）：`verify.mjs` 18/18、`audit-ultimate-ttt.mjs` 4 道稽核全過、`audit-mutation.mjs` 12/12（100%）KILLED、`calibrate-levels.mjs --games 20` 全數 PASS（L2/L1 `87.5%`、L3/L2 `82.5%`、L4/L3 `67.5%`、L5/L4 `72.5%`、L6/L5 `72.5%`、L6 P95 `104.2ms`）、無頭 Chrome CDP 煙霧測試（桌機 `1280×800` en/zh-TW/ar、手機 `390×844` en/zh-TW、離線 `file://`、R053 分享＋Toast＋QR、`?`/`Esc`、`localStorage` `schemaVersion` 與損毀復原、錯誤逃生出口、`history` `v001`）皆 0 錯誤 / 0px 溢位。
- 實機待測：手機實機掃描正式站 QR Code 確認 `navigator.share` 原生選單與雙裝置線上 P2P 對戰（含本輪 `pvpOutSeq` 修正後雙向連續落子）。

## 已知限制與下一步
- 公開清單 `webApps` 待協調者統一批次同步至 `v002`。
