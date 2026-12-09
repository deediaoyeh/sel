-- ============================================================================
-- SEL 每天正向小扭蛋 — v1.6.0 資料庫升級腳本 (可自訂與調整核心向度)
-- ============================================================================

-- 1. 移除 gacha_cards.category 的固定列舉限制，改由 gacha_categories 管理
alter table public.gacha_cards
  drop constraint if exists gacha_cards_category_check;

-- 2. 建立核心向度資料表
create table if not exists public.gacha_categories (
  id text primary key,
  label text not null,
  emoji text not null default '✨',
  color text not null default '#FF7B54',
  bg text not null default '#FFF1EB',
  sort_order int not null default 10,
  created_at timestamptz not null default now()
);

-- 寫入預設 5 大核心向度
insert into public.gacha_categories (id, label, emoji, color, bg, sort_order) values
  ('self_awareness', '自我覺察', '💛', '#F59E0B', '#FEF3C7', 1),
  ('self_management', '自我管理', '💙', '#3B82F6', '#DBEAFE', 2),
  ('social_awareness', '社會覺察', '💗', '#EC4899', '#FCE7F3', 3),
  ('relationship', '人際關係', '💚', '#10B981', '#D1FAE5', 4),
  ('decision', '負責任決定', '💜', '#8B5CF6', '#EDE9FE', 5)
on conflict (id) do nothing;

-- 3. 權限與 RLS
alter table public.gacha_categories enable row level security;

drop policy if exists "所有人可讀取核心向度" on public.gacha_categories;
create policy "所有人可讀取核心向度" on public.gacha_categories
  for select using (true);

drop policy if exists "教師與總管理者可新增調整核心向度" on public.gacha_categories;
create policy "教師與總管理者可新增調整核心向度" on public.gacha_categories
  for all using (public.current_user_role() in ('teacher', 'admin'));

grant select on public.gacha_categories to anon;
grant select, insert, update, delete on public.gacha_categories to authenticated;
