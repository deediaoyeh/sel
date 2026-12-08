# 資安架構與防護規範 (Security Policy)

## 1. 資料庫層級權限控管 (Supabase RLS)
所有資料表皆強制啟用 **Row Level Security (RLS)**，即使前端程式碼公開於 GitHub，未授權使用者亦無法越權存取：
- **學生端隔離**：學生僅能讀寫自己的 `draw_logs`，僅能瀏覽 `status = 'approved'` 的扭蛋題目。
- **佈告牆防護**：學生端查詢 `wall_posts` 時，RLS 策略自動過濾 `is_hidden = true` 的不當留言；僅教師與管理員可檢視並切換遮蔽狀態。
- **班級資料隔離**：跨班級無法互相讀取學生名單或班級佈告牆貼文。

## 2. 教師批次建立學生帳號之金鑰保護
- 建立 Auth 帳號需要最高權限金鑰（`service_role_key`），**嚴禁出現於前端程式碼或 GitHub Repository**。
- 本系統透過 Supabase Edge Function (`supabase/functions/batch-create-students/index.ts`) 在雲端執行建帳，並於函式內二次驗證呼叫者的 JWT 與 `profiles.role === 'teacher'`。

## 3. 前端與儲存安全
- **XSS 防護**：所有使用者輸入（姓名、佈告牆留言、自訂題庫）渲染前皆經 `escapeHtml()` 跳脫處理，防止惡意腳本注入。
- **敏感檔案隔離**：`.gitignore` 已排除 `config.js`、`.env` 與 `backups/`，確保金鑰與備份檔不會誤推至公開 GitHub。
- **密碼規範**：學生與教師帳號密碼強制至少 6 碼以上，建議教師為學生設定初始密碼後引導學生定期更換。
