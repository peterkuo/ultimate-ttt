# 終極井字棋（`ultimate-ttt`）專案知識庫

> 最後壓縮日期：2026-12-25
> 本檔為 `ultimate-ttt` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後建議 ≤ 150 行，跨棋種共通規範見 `../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md`）。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

> 僅在使用者明確拍板後才可增修或廢止；壓縮時不得自動刪除或改寫。任何 AI 接手前必先完整閱讀此區。

### 專案願景與「為什麼要做」
- 提供一款極簡、可離線運作、具備人類天花板純 JS AI 與完整棋類生態（打譜、擺殘局、存讀譜、分享 QR、WebRTC P2P 對戰與觀戰）的終極井字棋（Ultimate Tic-Tac-Toe）Web App。

### 🏛️ 不可動憲法原則
1. **標準終極井字棋規則**：已分勝負之小井即鎖定不可再落子；落子格指向已結束或已滿小井時，對手獲得全盤任意未結束小井自由落子權；大井連三獲勝，全盤封閉無連三判和局（不採數小井勝數變體）。
2. **單一輕量版（MIT）**：純 JS 9-word Bitboard ＋ PVS ＋ Zobrist TT 已達人類天花板且 L6 P95 僅 ~106ms，不另拆 `-master` 版。
3. **象棋母版 9 項清單全實作**：除完全資訊賽局不需 SHA-256 Commit-Reveal 外，其餘二人對戰類憲法清單 100% 完整保留。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- `2026-12-25`：授權依 Web App 開發與 UI 專業全面升級最新 `webapp-kit` 規範（`d6540e5`）、打磨 UI/微互動、補齊 R053 分享與 CI、自動封存舊版並 `git & gh` 發布。

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

> 用白話記錄「AI 知道、但真人未必清楚」的平台限制、隱藏假設、技術取捨與代價。

- `2026-12-25`｜`offline.html` 靜態安全限制｜`tools/verify.mjs` 禁止 `offline.html` 出現 `location.reload`、`fetch(`、`serviceWorker`；全域錯誤逃生出口在 `http(s):` 下採 `location.replace(location.href)` 重新載入，在 `file://` 下則重繪與重設設定，避免破壞離線驗收契約。
- `2026-12-25`｜`history.mjs` 儲存隔離機制｜歷史封存腳本會用正則把 `localStorage.(getItem|setItem|removeItem)(` 包成專屬命名空間；因此 `app.js` 不可把 `localStorage` 指派給別名變數或動態存取，必須維持直接呼叫。
- `2026-12-25`｜P2P 雙向序號假設｜每台裝置維護獨立的發送序號 `pvpOutSeq`（1, 2, 3…）並由對方 `pvpGuard` 單調驗證，悔棋不倒退序號以維持防重放安全性。
- `2026-12-25`｜R053 分享與棋類憲法並行｜主頁頂列右端保留獨立彎箭頭「分享」鍵開啟 `#shareDialog`，並於彈窗頂部新增優先呼叫 `navigator.share`（不支援則降級複製乾淨正式網址＋1.8s Toast）的「分享 App 連結」鍵，同時保留盤面連結、QR Code、棋譜與 P2P 房號連結。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- **棋盤與 UTTT-FEN**：9 個小井依序 `A1..C3`、格內 `a1..c3`，走步記法 `B2-b2`；UTTT-FEN 格式為 `<9個小井 RLE>/<x|o>/<A1..C3|->`。
- **L1–L6 鎖版參數（`ai.js` `LEVEL_CONFIGS`）**：L1 (`maxNodes: 85`, blunder 0.45, noise 420) → L2 (`260`, 0.14, 165) → L3 (`550`, 0% 1-ply miss, noise 65) → L4 (`2200`, 確定性) → L5 (`26000`, 確定性) → L6 (`160000`, 確定性)；實測 40 局/對相鄰勝率 L2/L1 `88.8%`、L3/L2 `87.5%`、L4/L3 `73.8%`、L5/L4 `78.8%`、L6/L5 `71.3%`，全過 65%–92% 門檻。
- **Design Tokens 與 WCAG AA**：保留暖米白／深松綠棋類母版色系，補齊 `--radius`、`--tap-min: 44px`、`@media (prefers-reduced-motion: reduce)`；將 `--muted` 調深為 `#575046`、SVG 座標標籤 `#5a5348`、和局記號 `#595247`、評估次選 `#524c42`，全數 ≥ 5.6:1 AA。
- **CI 策略**：`.github/workflows/verify.yml` 執行確定性的靜態離線驗證、6 道稽核與 12 題突變測試，避免外部網路波動造成脆弱 CI 失敗。

### 踩坑與解法（防重踩）
- `2026-12-25`｜P2P `seq` 錯序丟包 Bug｜舊版 `app.js` 送出落子用 `moveHistory.length` 作為 `seq`，導致主機送出第 1 步後自己 `lastSeq` 仍為 0，收到訪客第 2 步（`seq: 2`）時被 `pvpGuard` 誤判 `outOfOrder` 丟棄。解法：改為獨立 `pvpOutSeq` 遞增並於 `init`／`rematch` 重置，同時傳入 `expectedRole` 防偽造角色。
- `2026-12-25`｜`localStorage` 損毀與版本遷移｜`uttt_v1_state` 與 `uttt_v1_prefs` 補上 `schemaVersion: 1`，讀取時驗證型別與範圍（`moveHistory` 皆為 0–80 整數、`evalProfile` 屬合法列舉），損毀或結構錯誤即安全清除降級，不白屏。
- `2026-12-25`｜`copyText` 離線環境複製失敗｜舊版直接依賴 `navigator.clipboard.writeText`，於 `file://` 或受限瀏覽器會失敗且把 fallback input 藏在可能未開啟的 `#shareDialog`。解法：先降級 `execCommand('copy')` 暫存 textarea，再提示手動選取。

## 📥 第四層：近期討論收件區（待壓縮）

- `2026-12-25`：完成 `v002` R2 規範升級（四層知識庫、OG meta、CSS Tokens、`--tap-min` 44px、WCAG AA、reduced-motion、全域錯誤逃生出口、`schemaVersion`、R053 系統分享＋1.8s Toast、快捷鍵 `?`/`Esc`、SVG 鍵盤可操作、P2P `pvpOutSeq` 修正、`.github/workflows/verify.yml`）並封存 `v001` 歷史離線快照。
