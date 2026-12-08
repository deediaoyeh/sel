# 系統管理與維運說明 (Admin Guide)

## 1. Supabase 初始化步驟
1. 登入 Supabase 建立新專案，記錄 `Project URL` 與 `anon public key`。
2. 進入 **SQL Editor**，貼上並執行 `supabase/schema.sql`。
3. 安裝 Supabase CLI 後部署批次建帳函式：
   ```bash
   supabase login
   supabase link --project-ref <您的專案ID>
   supabase functions deploy batch-create-students
   ```

## 2. 試算表匯入欄位規格
### 學生名單 (`學生帳號匯入範本.csv`)
| 欄位名稱 | 說明 | 範例 |
| --- | --- | --- |
| `seat_number` | 座號 | `01` |
| `display_name` | 學生姓名 | `王小明` |
| `email` | 登入用 Email（需唯一） | `s01@school.edu.tw` |
| `password` | 初始密碼（至少 6 碼） | `sel202601` |

### 扭蛋題庫 (`SEL扭蛋題庫表.csv`)
| 欄位名稱 | 說明 | 合法值 |
| --- | --- | --- |
| `id` | 唯一題目代碼 | `sa1`, `custom_01` |
| `category` | SEL 五大向度 | `self_awareness`, `self_management`, `social_awareness`, `relationship`, `decision` |
| `quote` | 正向金句 | 文字 |
| `mission` | 1 分鐘微行動 | 文字 |
| `question` | 靜心小提問 | 文字 |
| `status` | 審核狀態 | `approved`, `pending`, `archived` |

## 3. 版本更新與資料備份標準作業程序 (SOP)
每次對本專案進行任何功能更新、介面調整或題庫改版時，請依序執行：
1. **變動前先備份**：
   ```bash
   python3 scripts/version_backup.py backup --note "本次修改前備份"
   ```
   備份壓縮檔將自動儲存於 `backups/`（此目錄已加入 `.gitignore`，不會上傳至公開 GitHub）。
2. **完成修改與測試後更新版號**：
   ```bash
   python3 scripts/version_backup.py release --bump patch --note "修正或新增內容說明"
   ```
   此指令會自動更新 `VERSION`、`VERSION_HISTORY.md` 與 `index.html` 顯示之版本號，並建立一筆備份。
3. **同步檢查**：確認 `docs/` 內的使用說明、管理說明與資安文件是否反映最新功能，再執行 `git add`、`git commit` 與 `git push`。
4. **雲端資料庫備份**：定期於 Supabase Dashboard → Database → Backups 或使用 `pg_dump` 匯出雲端資料表備份。
