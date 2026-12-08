# SEL 每天正向小扭蛋（Supabase 雲端班級版）

一套結合 **CASEL 社會情緒學習（SEL）五大核心能力** 的高速靜態互動網頁，支援 **GitHub Pages** 免主機部署與 **Supabase** 雲端資料庫。

## 核心特色
1. **極速零建置**：純 HTML/CSS/JS 前端，搭配 Supabase PostgreSQL 索引查詢，秒開順暢。
2. **聲光扭蛋體驗**：玻璃球體震動、旋鈕 360° 轉動、膠囊彈跳與粒子特效，內建 Web Audio API 合成音效。
3. **班級正向佈告牆**：學生可將每日微行動心得貼上佈告牆互相按 ❤️ 鼓勵；教師可一鍵遮蔽不當留言。
4. **試算表批次管理**：
   - 支援下載 CSV 範本，直接上傳 `.xlsx` / `.csv` 批次開設學生帳號。
   - 支援匯出與上傳更新扭蛋題庫，並具備 `approved / pending / archived` 審核機制。
5. **雙模式運作**：未設定 Supabase 前可直接使用「本機體驗模式（可切換學生/教師視角）」；填入 Supabase 金鑰即自動切換為雲端多人班級模式。

## 快速上線至 GitHub + Supabase
1. **建立 Supabase 專案**：於 Supabase SQL Editor 執行 `supabase/schema.sql`。
2. **部署批次建帳 Edge Function**（供試算表開學生帳號用）：
   ```bash
   supabase functions deploy batch-create-students
   ```
3. **推送至 GitHub**：將 `sel-daily-gacha` 資料夾推送至您的 GitHub Repository，並在 Settings → Pages 開啟 `main` 分支託管。
4. **連線設定**：開啟網頁右上角「⚙️ Supabase 連線」，填入 `Project URL` 與 `Anon Key`（或複製 `config.example.js` 為 `config.js`）。

## 文件導覽
- [使用說明 (USER_GUIDE.md)](./docs/USER_GUIDE.md)
- [管理說明 (ADMIN_GUIDE.md)](./docs/ADMIN_GUIDE.md)
- [資安設計說明 (SECURITY.md)](./docs/SECURITY.md)
- [版本紀錄 (VERSION_HISTORY.md)](./VERSION_HISTORY.md)
