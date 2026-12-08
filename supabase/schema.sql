-- ============================================================================
-- SEL 每天正向小扭蛋 — Supabase PostgreSQL 資料庫結構與 RLS 資安規則
-- 版本：v1.0.0
-- 說明：請於 Supabase Dashboard -> SQL Editor 執行本腳本
-- ============================================================================

-- 1. 擴充套件
create extension if not exists "pgcrypto";

-- 2. 使用者基本資料表 (對應 auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('teacher', 'student', 'admin')),
  display_name text not null,
  class_id uuid,
  seat_number text,
  student_code text,
  created_at timestamptz not null default now()
);

-- 3. 班級資料表
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  join_code text unique not null,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.profiles
  drop constraint if exists profiles_class_id_fkey;
alter table public.profiles
  add constraint profiles_class_id_fkey
  foreign key (class_id) references public.classes(id) on delete set null;

-- 4. SEL 扭蛋題庫表 (支援審核狀態與試算表批次匯入)
create table if not exists public.gacha_cards (
  id text primary key,
  category text not null check (category in (
    'self_awareness', 'self_management', 'social_awareness', 'relationship', 'decision'
  )),
  quote text not null,
  mission text not null,
  question text not null,
  status text not null default 'approved' check (status in ('pending', 'approved', 'archived')),
  author_id uuid references public.profiles(id) on delete set null,
  reviewer_id uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 5. 抽蛋與每日打卡紀錄表
create table if not exists public.draw_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  class_id uuid references public.classes(id) on delete set null,
  card_id text not null references public.gacha_cards(id) on delete cascade,
  draw_date date not null default current_date,
  is_daily boolean not null default true,
  mood text default '',
  reflection text default '',
  created_at timestamptz not null default now()
);

-- 6. 班級正向佈告牆貼文表 (含教師遮蔽欄位)
create table if not exists public.wall_posts (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  author_name text not null,
  card_category text not null,
  card_quote text not null,
  content text not null,
  likes_count int not null default 0,
  is_hidden boolean not null default false,
  hidden_by uuid references public.profiles(id) on delete set null,
  hidden_reason text default '',
  created_at timestamptz not null default now()
);

-- 7. 佈告牆鼓勵按讚紀錄 (防止重複按讚)
create table if not exists public.wall_reactions (
  post_id uuid not null references public.wall_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- 8. 高速查詢索引
create index if not exists idx_gacha_cards_status_cat on public.gacha_cards(status, category);
create index if not exists idx_draw_logs_user_date on public.draw_logs(user_id, draw_date desc);
create index if not exists idx_wall_posts_class_created on public.wall_posts(class_id, created_at desc);
create index if not exists idx_profiles_class_role on public.profiles(class_id, role);

-- 9. 輔助函式：取得目前登入者角色與班級
create or replace function public.current_user_role()
returns text language sql stable security definer as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.current_user_class()
returns uuid language sql stable security definer as $$
  select class_id from public.profiles where id = auth.uid();
$$;

-- 10. 啟用 Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.gacha_cards enable row level security;
alter table public.draw_logs enable row level security;
alter table public.wall_posts enable row level security;
alter table public.wall_reactions enable row level security;

-- Profiles 權限
create policy "讀取自己或同班師生資料" on public.profiles
  for select using (
    id = auth.uid()
    or (public.current_user_role() in ('teacher', 'admin') and class_id = public.current_user_class())
  );

create policy "使用者可更新自己的顯示名稱" on public.profiles
  for update using (id = auth.uid());

-- Classes 權限
create policy "師生可讀取自己所屬班級" on public.classes
  for select using (
    teacher_id = auth.uid() or id = public.current_user_class()
  );

create policy "教師可建立與管理自己的班級" on public.classes
  for all using (teacher_id = auth.uid());

-- Gacha Cards 權限
create policy "所有人可讀取已審核題庫，教師可讀全部" on public.gacha_cards
  for select using (
    status = 'approved' or public.current_user_role() in ('teacher', 'admin')
  );

create policy "教師可新增修改與審核題庫" on public.gacha_cards
  for all using (public.current_user_role() in ('teacher', 'admin'));

-- Draw Logs 權限
create policy "學生僅能讀寫自己的抽蛋紀錄" on public.draw_logs
  for all using (user_id = auth.uid());

create policy "教師可檢視班級抽蛋統計" on public.draw_logs
  for select using (
    public.current_user_role() in ('teacher', 'admin')
    and class_id = public.current_user_class()
  );

-- Wall Posts 權限（學生看不到被遮蔽貼文；教師可看全部並遮蔽）
create policy "同班師生可閱讀佈告牆（學生自動過濾已遮蔽貼文）" on public.wall_posts
  for select using (
    class_id = public.current_user_class()
    and (is_hidden = false or public.current_user_role() in ('teacher', 'admin'))
  );

create policy "同班師生可張貼正向回饋" on public.wall_posts
  for insert with check (
    author_id = auth.uid() and class_id = public.current_user_class()
  );

create policy "教師可遮蔽或管理同班貼文" on public.wall_posts
  for update using (
    public.current_user_role() in ('teacher', 'admin')
    and class_id = public.current_user_class()
  );

-- Wall Reactions 權限
create policy "同班師生可讀取與切換按讚" on public.wall_reactions
  for all using (auth.uid() is not null);

-- 11. 按讚原子計數 RPC
create or replace function public.toggle_wall_like(target_post_id uuid)
returns int language plpgsql security definer as $$
declare
  exists_flag boolean;
  new_count int;
begin
  select exists(
    select 1 from public.wall_reactions
    where post_id = target_post_id and user_id = auth.uid()
  ) into exists_flag;

  if exists_flag then
    delete from public.wall_reactions
    where post_id = target_post_id and user_id = auth.uid();
    update public.wall_posts
    set likes_count = greatest(0, likes_count - 1)
    where id = target_post_id
    returning likes_count into new_count;
  else
    insert into public.wall_reactions(post_id, user_id) values (target_post_id, auth.uid());
    update public.wall_posts
    set likes_count = likes_count + 1
    where id = target_post_id
    returning likes_count into new_count;
  end if;

  return coalesce(new_count, 0);
end;
$$;
