# 產品評審團審查意見：`ultimate-ttt`

> 修繕進度：已於 v003 完成 Top 3 與關鍵 Bug 修繕
> 審閱日期：2026-12-26｜審閱模式：多觀點產品評審團（唯讀審閱，未修改任何程式碼）
> 綜合評分：**79 / 100**（🟡 75-89 堪用待打磨）｜美學 82 · 介面合理性 72 · 極簡 74 · 傳播 80 · 護城河 88
> 一句總評：引擎與規則視覺是精品級，但主頁塞了語系與評估檔位兩顆設定選單，且 P2P 再戰斷線、掃碼無進度與 O 先手 FEN 死鎖這三個實機接縫必修。

---

## 1. 一句總評與五維短評

> **引擎是特級大師水準，但主頁擺了太多「工程師設定鈕」，且實機流程藏了幾個會卡死棋局的接縫漏洞。**

| 維度 | 分數 | 一句短評 |
| --- | --- | --- |
| 🎨 美學與氣質 | **82** | 暖米白配深松綠與紅藍 X/O 非常有棋具質感、無廉價 Emoji，但 `#playBar` 七顆按鈕全同色沒焦點，頂列語系下拉讓手機版硬折成兩排。 |
| 🖐️ 介面與流程合理性 | **72** | 小井高亮與自由落子提示極清楚，但 `?room=` 受邀連線完全無畫面回饋、`req_rematch` 雙方房局 ID 必錯序斷線、匯入 O 先手 FEN 會直接鎖死棋盤。 |
| ✂️ 80/20 極簡 (KISS) | **74** | 首屏 1 秒開下無廢話遮罩很讚，但低頻 `#language` 與 `#evalProfileSelect` 霸佔主畫面，七顆同質按鈕讓控制區偏重。 |
| 🚀 病毒傳播與分享 | **80** | 頂列獨立分享＋原生 `navigator.share`＋盤面 `#fen=`＋即時 SVG QR＋4 碼 P2P 觀戰很完整，唯獨缺終局當下的順手分享／再戰引導。 |
| 🎯 差異化護城河 | **88** | 純 JS 9-word Bitboard PVS＋`opponentLevel` 勝率＋打譜猜著＋擺殘局＋免伺服器 8 人觀戰，在同類終極井字棋裡幾乎是降維打擊。 |

---

## 2. 七問直擊

### Q1：賣點是什麼？（誰在什麼情境下最受益？）
- **核心賣點**：一款「打開即下、免安裝可離線、內建 6 階 Bitboard PVS 強引擎與動態勝率透視，且能一鍵生出 4 碼 P2P 對戰房與題庫打譜」的無印風終極井字棋桌遊系統。
- **最受益對象與情境**：
  1. 想跟朋友快速來一局進階版井字棋（但不想下載 App 或註冊帳號）的休閒／策略玩家——用 `#quickShareBtn` 或 QR Code 掃碼即開房。
  2. 想練終極井字棋戰術（「送子限制對手」與「避開毒餌自由落子權」）的棋類愛好者——用 `◎ 評估` 看前 3 步勝率與打譜猜著。
- **定位提醒**：棋力與功能生態已經是「棋類研究工具級」，但部分題庫（`classics.js` 僅 8 題、多數僅 1–3 步）與介面上的工程選單讓「輕度玩家想爽下兩盤」的門檻略高。

### Q2：功能有達到宣稱嗎？（功能核實）
逐條比對 `README.md`、`docs/HANDOFF.md` 與實際程式碼（`index.html`、`app.js`、`engine.js`、`ai.js`、`classics.js`、`pvp.js`）：

1. **引擎、L1–L6 校準與 `opponentLevel` 評估（✅ 完全達標）**
   - `engine.js` 的 9-word Bitboard、Zobrist 雜湊、D4 對稱、UTTT-FEN 與走步解析皆完整實作且互洽；`ai.js` 的 `LEVEL_CONFIGS` 與 `scoreToWinProb` 的 `OPP_ELO_OFFSET` 確實依 `aiLevel` 換算預期勝率並保留大劣勢警告。
2. **P2P 再戰 `req_rematch` 實機必壞（❌ 嚴重邏輯漏洞）**
   - `app.js`（`applyApprovedConsent` 第 1074–1077 行）：雙方同意再戰時各自執行 `const nextId = 'm' + (Date.now() % 100000);` 並呼叫 `pvpGuard.reset(nextId)`。因為網路延遲至少數十毫秒，**主機與訪客算出的 `nextId` 幾乎必然不同**；再戰後的第一步棋就會被對方 `pvpGuard.validateIncoming` 判為 `staleMatch` 靜默丟包，導致雙方都能動但完全收不到對方的棋！
3. **P2P 觀戰同步缺口（⚠️ 漏接邏輯）**
   - `app.js` 只在 `applyPlayMove`（第 831 行）與 `onSpectator` 廣播盤面，在 `applyApprovedConsent` 同意「悔棋 (`req_undo`)」或「再戰 (`req_rematch`)」後**未呼叫 `pvpSession.broadcastSpectators(...)`**，觀戰者畫面會卡在舊盤面。
4. **匯入 FEN／網址 `#fen=` 若輪到 O 先手會死鎖（❌ 邊界條件漏洞）**
   - `runImport('play')`（第 1298–1308 行）與 `handleInitialUrl()` 解析 `#fen=` 後，未對齊 `humanSide` 也未呼叫 `scheduleAiMove()`；若盤面輪到 `O` 而 `humanSide` 預設是 `X`，此時 `viewPly === moveHistory.length`，`#resumeAiBtn` 按鈕也被條件 `viewPly < moveHistory.length` 隱藏（第 717 行）。結果：**玩家點不動棋盤、AI 不會動、也沒有任何按鈕提示**，除非玩家自己猜到去按 `⇅ Swap`。
5. **經典名局 `#3 毒餌自由落子陷阱` 實際是 2 步殘缺題（⚠️ 內容與宣稱不符）**
   - `classics.js` 第 40–49 行 `avoid-free-choice` 的 FEN 把 `A1` 設成 X 已勝（`XXX6`），第 2 步 `B2-a1` 把 X 送進已結束的 `A1` 獲得自由落子權，結果第 3 步卻寫成 `A1-c3`（該處註解還留著 `// placeholder corrected below dynamically if needed`），被 `getVerifiedGames` 判定非法而截斷，整題只剩 2 步、沒演完「反殺」就結束了。此外 `classics.js` 僅支援 `en` / `zh-TW` / `zh-CN` 3 語系，其餘 15 語系會回退英文。
6. **單檔離線評估同步卡頓風險（⚠️ 效能邊界）**
   - `ai.js` 的 `evaluatePosition` 在主執行緒同步運算，`ultra` 檔位上限 `280000` 節點，打開 `◎ 評估` 時在低階手機每步可能凍結 UI 數百毫秒；且進入打譜模式後 `#playBar` 隱藏，連帶藏起 `#evalProfileSelect`，導致打譜模式無法切換評估強度。

### Q3：操作方式、任務流程與介面配置合理且最佳化了嗎？
- **打開 → 開始對弈**：極佳，首屏免教學、免登入，點擊任意格子即可落子，目標小井用 `#fffdf6` 底色＋`#38574a` 粗框標示，配上 `#targetHint` 文字提示，規則理解成本極低。
- **任務流程斷點與盲區**：
  1. **掃碼加入 P2P 房間完全無狀態回饋**：透過 `?room=XXXX` 進來時，`handleInitialUrl()` 悄悄在背景呼叫 `startOnlineRoom('guest', room)`，連線文字卻寫進**關閉中的 `#pvpDialog` 內的 `#pvpLobbyStatus`**。在 WebRTC 握手的那幾秒，主畫面依然顯示 `vs AI` 與正常棋盤，受邀者會以為是單機直接點棋，直到突然連線成功盤面被清空！
  2. **單機不知道自己執 X 還是執 O**：`#modeBadge` 只寫 `vs AI`，`#statusText` 只寫 `輪到 X / 輪到 O`。玩家按一下 `#swapBtn`（沒有確認也不顯示「你現在執 O」）AI 就直接下掉了，很容易搞混自己到底是紅 X 還是藍 O。
  3. **擺殘局 `#setupClearBtn` 一鍵清空無防呆**：沒有二次確認或 Undo，手滑點到「清空棋盤」就整盤 81 格瞬間歸零。
  4. **終局缺乏「下一步行動」引導**：棋局分勝負後，大井只畫一條線＋更新 `#statusText`，下方的 `#newGameQuickBtn` 與 `#share` 沒有高亮引導，新手會愣一下不知道要按哪裡開新局或分享這盤好棋。
- **手機單手拇指熱區與桌機流**：
  - 手機版（`≤ 520px`）頂列為了塞進 `#levelSelect`、`#language`、`#quickShareBtn`、`#help`，`.top-controls` 強制撐滿第二行；最常用的高頻對弈區（棋盤下方）塞了 `#statusBar` → `#playBar`（三排 7 個控件）→ `#moveLog`，把「新局 / 模式」擠到更下面，而單手最難按的頂端卻放著「難度」與「語系」。
  - 桌機支援 `?` 開說明、`Esc` 關彈窗與 SVG 棋格 `Tab`/`Enter` 鍵盤落子，唯獨 SVG 沒有方向鍵遊走，81 格用 `Tab` 逛會有點累。

### Q4：KISS 了嗎？最簡了嗎？
- **5 秒直覺度**：棋盤本身 5 秒可懂，但**周邊控制列太「全套全開」**。
- **違反 80/20 克制的主頁控件**：
  1. **`#language` 下拉選單**（頂列 `.top-controls`）：語系是標準「設定一次用一輩子」的低頻偏好，不應常駐在主頁頂列搶手機寬度，應收進 `？`（`#helpDialog` `.prefs-box`）。
  2. **`#evalProfileSelect`（快速 / 深度 / 極致）**（`#playBar` `#evalSlot`）：放在主頁 `◎ 評估` 旁邊既佔位又帶工程師參數味；一般玩家只需要一顆開關 `◎ 評估`，強度預設給順暢不卡頓的 `fast/deep`，進階檔位收進 `？` 的偏好設定即可。
  3. **#playBar 7 顆無層級灰按鈕**：`#undoBtn`、`#redoBtn`、`#swapBtn`、`#evalBtn`、`#newGameQuickBtn`、`#menuBtn` 全長得一模一樣，視覺上沒有「高頻核心 vs 低頻入口」的區分。

### Q5：有更好的做法嗎？
1. **頂列瘦身＋語意化對局身份**：把 `#language` 收進 `#helpDialog`；頂列只留 `[標題 + 版號 by TaiOne] | [難度 #levelSelect] [分享] [？]`，手機端單行穩穩塞下不折行。同時把 `#modeBadge` 在單人模式下直接顯示 `執 X 對 AI Lv.4` / `執 O 對 AI`（點擊可開難度／換邊），讓玩家永遠清楚自己拿什麼棋、打幾級電腦。
2. **「AI 評估」改為非同步切片＋單鍵開關**：把 `#evalProfileSelect` 移入 `？` 設定，主頁只留單純的 `◎ 評估`；若使用 `ultra` 檔位改用 `setTimeout(..., 0)` 排程並顯示微小的計算中狀態，避免點擊瞬間凍住畫面。
3. **終局與 P2P 狀態顯性化**：
   - 棋局結束（`st.finished`）時，自動把 `#newGameQuickBtn` 切換成 `.primary-btn`（深松綠強調色），並讓 `#quickShareBtn` 出現柔和脈衝或讓狀態列出現一顆 `分享此局` mini-pill。
   - `?room=XXXX` 進房時，立刻把 `mode` 切換成連線中狀態、鎖住單機落子，並在 `#statusText` 顯示「正在加入房間 #XXXX…（取消）」，別讓使用者對著假單機棋盤空等。

---

## 3. 六大評審犀利點評

- **🎨 美學與視覺總監**：和紙暖白配深松綠、紅藍雙色棋標與 `tabular-nums` 做得非常克制耐看；但 `#playBar` 一整排清一色 `#e7e2d5` 灰鈕讓視覺沒有呼吸與主次，手機頂列被 `#language` 逼出兩行更是破壞了極簡比例。
- **🖐️ 互動／流程與介面合理性審查員**：下棋與高亮提示的手感一流，但流程接縫一測就露餡——`req_rematch` 用各自的 `Date.now()` 產 `matchId` 根本連不上第二盤、`?room=` 連線訊息藏在關閉的彈窗裡、匯入 O 先手 FEN 會直接僵死，這三處一定要修。
- **✂️ 80/20 減法極簡師**：首屏 1 秒能玩很棒，但把「18 國語系選單」和「Fast / Deep / Maximum 搜尋檔位」擺在主畫面上，是典型的「開發者捨不得藏功能」，全丟進 `？` 彈窗主頁立刻清爽兩倍。
- **🚀 病毒傳播與分享顧問**：獨立分享按鈕、乾淨 App 連結、`#fen=` 盤面連結、QR Code、4 碼觀戰房全部到位，武器庫齊全；只差終局那 1 秒沒有順勢把「再來一局」或「分享這盤絕殺」推到手指前。
- **😈 魔鬼代言人**：你宣稱通過了「6 道品質驗收與 P2P 故障注入」，結果卻在 `applyApprovedConsent('req_rematch')` 寫出雙端各自 `Date.now()` 的必錯序 bug，且名局題庫第 3 題第 3 步本身就是非法走法被靜默截斷——自動化測試沒覆蓋到整合劇本，千萬別被綠燈報告催眠。
- **🎯 領域／目標族群專家**：純 JS 9-word Bitboard 加上 `opponentLevel` 勝率換算對棋友來說超香，特別是中級玩家開著 `◎ 評估` 能真正看懂「送子進已閉小井＝自殺」；如果把 `classics.js` 的殘局第 3 題補完並擴充到 12–15 題實戰陷阱，會是終極井字棋圈的天花板教材。

> ⚡ **評審觀點衝突點**：**減法極簡師**想把 `#evalProfileSelect` 與 `#redoBtn` 等控制項再往 `？` 或折疊抽屜藏；但**領域專家**反對在對弈主頁砍掉 `◎ 評估`、`↶ 悔棋`、`↷ 前進` 與 `☰ 模式`，主張這些正是「棋類研究母版」的高頻剛需——折衷解是**保留棋類核心按鈕，只搬走 `#language` 與 `#evalProfileSelect` 兩個純設定控件**。

---

## 4. 🏆 Top 3 最該改的高槓桿升級建議

1. **修掉 3 個致命狀態接縫（`req_rematch` 房局 ID、P2P 進房提示、FEN O 先手死鎖）**
   - **位置**：`app.js`（`applyApprovedConsent`、`handleInitialUrl`、`runImport`、`renderStatus`）
   - **改法**：
     - `req_rematch` 改由發起方在 `req_rematch` 封包帶上確定性 `nextMatchId`（或採遞增序號 `m2`、`m3`），雙方同意後套用同一個 ID，並同步 `pvpSession.broadcastSpectators(...)`（包含 `req_undo` 也要廣播）。
     - `?room=XXXX` 啟動時先切到連線等待狀態並鎖定棋盤，在 `#statusText` 顯示「正在連線房間 #XXXX…」。
     - `runImport('play')` 與 `#fen=` 載入後，若 `currentState.turn !== humanSide`，將 `humanSide = currentState.turn` 或顯示 `#resumeAiBtn`（「▶ 讓電腦走這步」），徹底消除僵局。
2. **頂列與操作列 80/20 減法（把 `#language` 與 `#evalProfileSelect` 收進 `#helpDialog`）**
   - **位置**：`index.html`（`.top-controls`、`#evalSlot`、`#helpDialog .prefs-box`）與 `style.css`
   - **改法**：將 `#language` 與 `#evalProfileSelect` 移入 `#helpDialog` 的「偏好設定（`.prefs-box`）」；主頁頂列變為單行清爽配置，手機端 390px 不再折行；`#playBar` 的 `#evalSlot` 變成單一純淨的 `◎ 評估` 切換鍵。
3. **顯性化「執 X / 執 O」身份、終局主強調焦點與擺殘局清空防呆**
   - **位置**：`index.html`（`#modeBadge`、`#newGameQuickBtn`、`#setupClearBtn`）與 `app.js`
   - **改法**：
     - 單人對 AI 時 `#modeBadge` 直接顯示 `執 X` / `執 O`（例如 `vs AI · 執 X`），按 `⇅ 換邊` 才不會迷失自己是誰。
     - 棋局結束（`st.finished`）時動態為 `#newGameQuickBtn` 加上 `.primary-btn`（平時保持中立，結束時單一視覺焦點引導再開新局）。
     - `#setupClearBtn` 增加二次確認或保留一鍵還原上一步，並修正 `classics.js` 第 3 題 `avoid-free-choice` 的非法走法序列。

---

## 5. 💎 最值得保留、千萬別改壞的原亮點

- **目標小井雙重視覺錨點**：非自由落子時將目標小井提亮為 `#fffdf6`＋`#38574a` 粗框、其餘小井降為 `#e5decb`，已勝小井半透明蓋上大號紅 X／藍 O，配合 `#targetHint` 文字，把終極井字棋最容易算錯的規則變成零認知負擔。
- **純 JS 9-word Bitboard PVS＋`opponentLevel` 勝率模型**：無 WASM 依賴、L6 P95 僅約 106ms，且能依選擇的電腦等級換算實際勝率同時不遮蔽明顯失誤，這是極為聰明且貼近棋手直覺的設計。
- **全套棋類生態單檔離線化**：從 UTTT-FEN、走步記法匯出入、SVG QR Code（`@paulmillr/qr`）、打譜「猜著／從此步接手／回打譜」到零伺服器 WebRTC 4 碼房＋8 人觀戰，架構模組化乾淨且完全可打包為單檔 `offline.html`。

---

## 6. 📋 給開發窗口的討論起手式（精準改版指令）

> 針對 `ultimate-ttt` 進行 v003 小幅高槓桿打磨（嚴格不破壞現有 Bitboard 引擎、6 道稽核與離線契約）：
> 1. **修三個實機接縫**：(a) `app.js` P2P `req_rematch` 改用確定性遞增或發起方指定之 `matchId`（不可雙方各自用 `Date.now()`），並在 `req_undo` / `req_rematch` 成功後同步 `broadcastSpectators`；(b) `?room=XXXX` 進房時於主畫面 `#statusText` 顯示連線進度並鎖住單機誤觸；(c) `runImport('play')` 與 `#fen=` 載入後對齊先後手或開放 `#resumeAiBtn`，解決 O 先手盤面卡死問題；順手補完 `classics.js` 第 3 題 `avoid-free-choice` 的合法示範走步。
> 2. **主頁 80/20 減法**：將頂列 `#language` 與 `#playBar` 的 `#evalProfileSelect` 收進 `#helpDialog` 的 `.prefs-box`，讓手機端頂列回復單行、`◎ 評估` 維持單鍵開關；單人模式 `#modeBadge` 明確標示玩家執 X 或執 O。
> 3. **終局焦點與防呆**：棋局結束時動態為 `#newGameQuickBtn` 套用 `.primary-btn` 引導開局，並替 `#setupClearBtn` 加上防誤觸確認或還原；完成後重跑 `verify.mjs` 與 `audit-ultimate-ttt.mjs` 驗證。
