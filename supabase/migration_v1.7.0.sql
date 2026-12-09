-- ============================================================================
-- SEL 每天正向小扭蛋 — v1.7.0 資料庫升級腳本 (每台扭蛋機獨立專屬向度)
-- ============================================================================

alter table public.gacha_categories
  add column if not exists machine_id text not null default 'default_sel'
  references public.gacha_machines(id) on delete cascade;

create index if not exists idx_gacha_categories_machine
  on public.gacha_categories(machine_id, sort_order);
