-- ============================================================================
-- SEL 每天正向小扭蛋 — v1.3.1 資料庫升級腳本 (學生登入前選取班級)
-- 說明：允許未登入前讀取班級 id 與 name 供登入頁下拉選單使用
-- ============================================================================

drop policy if exists "師生可讀取自己所屬班級" on public.classes;
drop policy if exists "所有人可讀取班級名稱供登入選單使用" on public.classes;

create policy "所有人可讀取班級名稱供登入選單使用" on public.classes
  for select using (true);
