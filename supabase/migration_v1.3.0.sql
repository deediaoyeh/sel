-- ============================================================================
-- SEL 每天正向小扭蛋 — v1.3.0 資料庫升級腳本 (多組扭蛋機平台與教師權限控管)
-- 說明：請於 Supabase Dashboard -> SQL Editor 執行本腳本
-- ============================================================================

-- 1. site_settings 新增教師權限總開關
alter table public.site_settings
  add column if not exists allow_teacher_create_machines boolean not null default true,
  add column if not exists allow_teacher_create_students boolean not null default true;

-- 2. 建立多組扭蛋機資料表 (gacha_machines)
create table if not exists public.gacha_machines (
  id text primary key,
  title text not null,
  description text not null default '',
  theme_color text not null default '#FF7B54',
  teacher_id uuid references public.profiles(id) on delete set null,
  class_id uuid references public.classes(id) on delete set null,
  is_public boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 插入預設的「SEL 每天正向小扭蛋」作為第一台公開機台
insert into public.gacha_machines (id, title, description, theme_color, is_public, is_active)
values (
  'default_sel',
  'SEL 每天正向小扭蛋',
  'CASEL 五大社會情緒學習核心能力，每天一顆正向能量與 1 分鐘微行動。',
  '#FF7B54',
  true,
  true
) on conflict (id) do nothing;

-- 3. gacha_cards 與 draw_logs 關聯到對應的扭蛋機 machine_id
alter table public.gacha_cards
  add column if not exists machine_id text not null default 'default_sel'
  references public.gacha_machines(id) on delete cascade;

alter table public.draw_logs
  add column if not exists machine_id text not null default 'default_sel'
  references public.gacha_machines(id) on delete cascade;

create index if not exists idx_gacha_cards_machine_status on public.gacha_cards(machine_id, status);
create index if not exists idx_gacha_machines_teacher on public.gacha_machines(teacher_id, class_id);

-- 4. 啟用 gacha_machines 的 RLS 權限控管
alter table public.gacha_machines enable row level security;

drop policy if exists "師生可檢視公開或同班啟用中的扭蛋機" on public.gacha_machines;
create policy "師生可檢視公開或同班啟用中的扭蛋機" on public.gacha_machines
  for select using (
    (is_active = true and (is_public = true or class_id = public.current_user_class()))
    or teacher_id = auth.uid()
    or public.current_user_role() = 'admin'
  );

drop policy if exists "教師與總管理者可建立與管理自己的扭蛋機" on public.gacha_machines;
create policy "教師與總管理者可建立與管理自己的扭蛋機" on public.gacha_machines
  for all using (
    public.current_user_role() = 'admin'
    or (
      public.current_user_role() = 'teacher'
      and (teacher_id = auth.uid() or teacher_id is null)
    )
  );
