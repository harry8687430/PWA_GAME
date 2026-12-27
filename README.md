# 數曜 (SUYAO) — 陶韻合數益智 PWA 手遊

一款採用溫潤陶釉與宣紙視覺風格的離線 PWA（Progressive Web App）數字拼合益智手遊。

## 功能特色

- **雙遊戲模式**
  - **經典模式**：無盡合數挑戰最高分
  - **限時模式**：120 秒搶分挑戰，連擊享有額外分數加成
- **三種實用道具**
  - **復原**：退回上一步（最多保留 8 步）
  - **敲碎**：點擊任意陶磚將其擊碎
  - **換位**：依序點擊兩塊陶磚互換位置
  - 每合出 `128` 以上高階陶磚，隨機補充 1 個道具
- **操作與回饋**
  - 支援手機觸控滑動、滑鼠拖曳與鍵盤方向鍵 / `WASD`
  - 內建 Web Audio API 五聲音階合併音效、微震動回饋與粒子爆裂特效
  - 自動儲存進度、最高分、主題與音效設定（`localStorage`）
- **完整 PWA 支援**
  - 宣紙淺色 / 墨木深色雙主題切換
  - 支援 Service Worker 離線快取與手機桌面安裝（Android / iOS Safari）

## 在手機上遊玩（GitHub Pages）

1. 前往本倉庫的 **Settings → Pages**
2. **Build and deployment** 的 **Source** 選擇 `Deploy from a branch`
3. **Branch** 選擇 `main` / `/ (root)` 並點擊 **Save**
4. 等待數十秒部署完成後，用手機瀏覽器打開產生的網址（`https://harry8687430.github.io/PWA_GAME/`）即可直接遊玩並加入手機主畫面離線使用！

## 專案結構

- `index.html` — 主頁面與 PWA meta 設定
- `styles.css` — 淺色宣紙與深色墨木雙主題樣式與動畫
- `game.js` — 遊戲核心邏輯、道具、音效與觸控輸入
- `manifest.json` — PWA 應用程式清單
- `sw.js` — 離線優先 Service Worker
- `icons/` — App 圖示（192×192、512×512、Apple Touch Icon）
