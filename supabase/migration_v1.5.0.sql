-- ============================================================================
-- SEL 每天正向小扭蛋 — v1.5.0 資料庫升級腳本 (匿名佈告欄欄位)
-- ============================================================================

alter table public.wall_posts
  add column if not exists is_anonymous boolean not null default false;
