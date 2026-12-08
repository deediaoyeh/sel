-- ============================================================================
-- SEL 每天正向小扭蛋 — v1.4.0 資料庫升級腳本
-- 1. 新增安全 RPC 讓總管理者直接開設/刪除帳號（免部署 Edge Function 即刻生效）
-- 2. 新增安全 RPC 讓教師從試算表批次開設學生帳號
-- 3. 強化佈告欄按讚每人每卡限一讚且需登入
-- ============================================================================

-- 1. 總管理者建立教師/學生/管理者帳號 RPC
create or replace function public.admin_create_user(
  p_email text,
  p_password text,
  p_display_name text,
  p_role text,
  p_class_name text default null,
  p_class_id uuid default null,
  p_seat_number text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_caller_role text;
  v_caller_active boolean;
  v_email text;
  v_user_id uuid;
  v_class_id uuid;
  v_join_code text;
begin
  select role, is_active into v_caller_role, v_caller_active
  from public.profiles where id = auth.uid();

  if v_caller_role is distinct from 'admin' or v_caller_active is not true then
    raise exception '權限不足：僅啟用中的總管理者可建立帳號';
  end if;

  v_email := lower(trim(p_email));
  if v_email = '' or length(coalesce(p_password, '')) < 6 or trim(coalesce(p_display_name, '')) = '' then
    raise exception '請填寫完整 Email、姓名與至少 6 碼密碼';
  end if;
  if p_role not in ('teacher', 'student', 'admin') then
    raise exception '無效的角色類型';
  end if;
  if exists(select 1 from auth.users where email = v_email) then
    raise exception '此電子郵件已存在，請勿重複建立';
  end if;

  v_user_id := gen_random_uuid();

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000',
    v_user_id,
    'authenticated',
    'authenticated',
    v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('display_name', trim(p_display_name), 'role', p_role),
    now(), now(), '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(),
    v_user_id,
    jsonb_build_object('sub', v_user_id::text, 'email', v_email),
    'email',
    v_user_id::text,
    now(), now(), now()
  );

  insert into public.profiles (id, role, display_name, email, class_id, seat_number, student_code, is_active)
  values (v_user_id, p_role, trim(p_display_name), v_email, p_class_id, p_seat_number, split_part(v_email, '@', 1), true);

  v_class_id := p_class_id;
  if p_role = 'teacher' and trim(coalesce(p_class_name, '')) <> '' then
    v_join_code := upper(substr(md5(random()::text), 1, 6));
    insert into public.classes (name, join_code, teacher_id)
    values (trim(p_class_name), v_join_code, v_user_id)
    returning id into v_class_id;

    update public.profiles set class_id = v_class_id where id = v_user_id;
  end if;

  return jsonb_build_object('ok', true, 'user_id', v_user_id, 'class_id', v_class_id);
end;
$$;

-- 2. 總管理者永久刪除帳號 RPC
create or replace function public.admin_delete_user(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_caller_role text;
begin
  select role into v_caller_role from public.profiles where id = auth.uid();
  if v_caller_role is distinct from 'admin' then
    raise exception '權限不足：僅總管理者可刪除帳號';
  end if;
  if target_user_id = auth.uid() then
    raise exception '無法刪除自己目前登入的總管理者帳號';
  end if;

  delete from auth.users where id = target_user_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- 3. 教師試算表批次建立學生帳號 RPC
create or replace function public.teacher_batch_create_students(
  target_class_id uuid,
  students jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_caller_role text;
  v_caller_class uuid;
  v_allow_students boolean;
  v_item jsonb;
  v_email text;
  v_pw text;
  v_name text;
  v_seat text;
  v_uid uuid;
  v_ok_count int := 0;
  v_skip_count int := 0;
begin
  select role, class_id into v_caller_role, v_caller_class
  from public.profiles where id = auth.uid() and is_active = true;

  if v_caller_role not in ('teacher', 'admin') then
    raise exception '權限不足：僅教師或總管理者可批次開設學生帳號';
  end if;

  select allow_teacher_create_students into v_allow_students from public.site_settings where id = 1;
  if v_caller_role = 'teacher' and coalesce(v_allow_students, true) = false then
    raise exception '總管理者尚未開放教師自行開設學生帳號';
  end if;

  if v_caller_role = 'teacher' and target_class_id is distinct from v_caller_class then
    raise exception '僅可匯入學生至您自己的班級';
  end if;

  for v_item in select * from jsonb_array_elements(students) loop
    v_email := lower(trim(coalesce(v_item->>'email', '')));
    v_pw := trim(coalesce(v_item->>'password', ''));
    v_name := trim(coalesce(v_item->>'display_name', ''));
    v_seat := trim(coalesce(v_item->>'seat_number', ''));

    if v_email = '' or length(v_pw) < 6 or v_name = '' or exists(select 1 from auth.users where email = v_email) then
      v_skip_count := v_skip_count + 1;
      continue;
    end if;

    v_uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
      v_email, extensions.crypt(v_pw, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('display_name', v_name, 'role', 'student'),
      now(), now(), '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v_uid, jsonb_build_object('sub', v_uid::text, 'email', v_email),
      'email', v_uid::text, now(), now(), now()
    );

    insert into public.profiles (id, role, display_name, email, class_id, seat_number, student_code, is_active)
    values (v_uid, 'student', v_name, v_email, target_class_id, v_seat, split_part(v_email, '@', 1), true);

    v_ok_count := v_ok_count + 1;
  end loop;

  return jsonb_build_object('created', v_ok_count, 'skipped', v_skip_count);
end;
$$;

-- 4. 確保按讚 RPC 僅限已登入啟用帳號，且每人每卡限 1 讚
create or replace function public.toggle_wall_like(target_post_id uuid)
returns int language plpgsql security definer as $$
declare
  exists_flag boolean;
  new_count int;
begin
  if auth.uid() is null or not public.current_user_active() then
    raise exception '請先登入有效帳號後再按讚';
  end if;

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

grant execute on function public.admin_create_user(text, text, text, text, text, uuid, text) to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
grant execute on function public.teacher_batch_create_students(uuid, jsonb) to authenticated;
grant execute on function public.toggle_wall_like(uuid) to authenticated;
