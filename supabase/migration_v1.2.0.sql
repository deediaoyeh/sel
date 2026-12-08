-- ============================================================================
-- SEL 每天正向小扭蛋 — v1.2.0 資料庫升級腳本 (總管理者權限與全站系統設定)
-- 說明：請於 Supabase Dashboard -> SQL Editor 執行本腳本
-- ============================================================================

-- 1. profiles 新增帳號啟用狀態欄位 (停用/啟用控制)
alter table public.profiles
  add column if not exists is_active boolean not null default true,
  add column if not exists email text;

-- 2. 全站系統設定表 (單列設定，僅總管理者 admin 可修改)
create table if not exists public.site_settings (
  id int primary key default 1 check (id = 1),
  site_title text not null default 'SEL 每天正向小扭蛋',
  site_subtitle text not null default 'CASEL 社會情緒學習 × 班級正向能量牆',
  allow_teacher_signup boolean not null default true,
  enable_free_mode boolean not null default true,
  enable_wall boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values (1)
on conflict (id) do nothing;

alter table public.site_settings enable row level security;

drop policy if exists "所有人可讀取全站設定" on public.site_settings;
create policy "所有人可讀取全站設定" on public.site_settings
  for select using (true);

drop policy if exists "僅總管理者可修改全站設定" on public.site_settings;
create policy "僅總管理者可修改全站設定" on public.site_settings
  for all using (public.current_user_role() = 'admin');

-- 3. 檢查目前登入者是否為啟用狀態
create or replace function public.current_user_active()
returns boolean language sql stable security definer as $$
  select coalesce((select is_active from public.profiles where id = auth.uid()), false);
$$;

-- 4. 更新 profiles 讀取與管理權限（總管理者看全部，教師僅看自己班級）
drop policy if exists "讀取自己或同班師生資料" on public.profiles;
create policy "讀取自己、同班或總管理全部資料" on public.profiles
  for select using (
    id = auth.uid()
    or public.current_user_role() = 'admin'
    or (public.current_user_role() = 'teacher' and class_id = public.current_user_class())
  );

drop policy if exists "總管理者可管理所有帳號狀態" on public.profiles;
create policy "總管理者可管理所有帳號狀態" on public.profiles
  for all using (public.current_user_role() = 'admin');

-- 5. 更新 classes 權限（總管理者可檢視與管理全部班級）
drop policy if exists "總管理者可讀取與管理全部班級" on public.classes;
create policy "總管理者可讀取與管理全部班級" on public.classes
  for all using (public.current_user_role() = 'admin');

-- 6. 停用帳號阻擋（確保被停用的帳號無法讀寫抽蛋紀錄或貼上佈告牆）
drop policy if exists "學生僅能讀寫自己的抽蛋紀錄" on public.draw_logs;
create policy "啟用帳號僅能讀寫自己的抽蛋紀錄" on public.draw_logs
  for all using (user_id = auth.uid() and public.current_user_active());

drop policy if exists "同班師生可張貼正向回饋" on public.wall_posts;
create policy "啟用帳號可張貼同班正向回饋" on public.wall_posts
  for insert with check (
    author_id = auth.uid()
    and class_id = public.current_user_class()
    and public.current_user_active()
  );
