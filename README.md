# Ultimate Tic-Tac-Toe（終極井字棋）

- **Play online**: https://peterkuo.github.io/ultimate-ttt/
- **More apps by TaiOne**: https://peterkuo.github.io/webApps/

一款極簡、可離線運作的 **終極井字棋（Ultimate Tic-Tac-Toe）** 網頁遊戲，採用 3×3 大井嵌套 9 個 3×3 小井規則，內建純 JS 9-word Bitboard PVS 6 階 AI、動態評估、經典名局打譜、互動擺殘局、棋譜匯出匯入，以及零伺服器 WebRTC P2P 雙人對戰與觀戰。

## 主要特色
- **清楚的目標小井視覺提示**：自動高亮當前必下小井；若目標小井已分勝負或已滿，自動切換並高亮全盤自由落子權；已勝小井鎖定並顯示大型 X / O 標記。
- **純 JS 人類天花板 AI（L1–L6 校準）**：9-word Bitboard ＋ PVS ＋ Zobrist TT，通過 `tools/calibrate-levels.mjs` 單調分級校準（L3–L6 一步必勝／必防 0% 漏殺、L4–L6 100% 確定性、L6 P95 ~106ms）。
- **◎ 評估（支援 `opponentLevel`）**：單人對 AI 依對手難度 Lv.1–Lv.6 換算實際預期勝率；對 Lv.6、雙人、打譜與擺殘局維持客觀最強勝率。
- **完整棋類生態**：名局打譜（含猜著與從此步接手／回打譜）、互動擺殘局、存／讀棋譜（支援手動貼上 UTTT-FEN 或座標棋譜）、獨立分享與 QR Code、P2P 4 碼開房＋最多 8 人唯讀觀戰。
- **離線與多語系**：支援 18 語系（含自動偵測）、PWA 安裝與單檔 `offline.html` 下載。
- **隱私**：僅於公開正式站連線開啟時以 GoatCounter 計數頁面瀏覽，不傳送棋局內容、網址參數或個人資料。

## 開發與驗證指令
```powershell
node tools/offline.mjs
node --test tools/verify.mjs
node tools/audit-ultimate-ttt.mjs
node tools/audit-mutation.mjs
node tools/calibrate-levels.mjs --games 40
node tools/preview.mjs 4198 --lan 192.168.1.25
```

## 授權
MIT License © 2026 TaiOne
