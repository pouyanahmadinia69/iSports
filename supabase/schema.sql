-- ============================================================================
-- iSport: کل ساختار پایگاه داده (نسخه‌ی کامل و نهایی)
-- اجرا: Supabase > SQL Editor > New query > کل فایل را Paste کنید > Run
-- امن است: چندبار اجرا کردن چیزی را پاک نمی‌کند و اطلاعات ثبت‌شده (کاربران، تیم‌ها، بازی‌ها، فایل‌ها) دست نمی‌خورد.
--
-- فهرست بخش‌ها:
--  1) جدول profiles       : کاربران و نقش‌ها
--  2) جدول records        : همه‌ی اطلاعات والیبال و فوتبال (تیم، بازیکنان، بازی، تمرین ...)
--  3) دسترسی و RLS        : روشن کردن قفل امنیتی جدول‌ها و دادن مجوز پایه
--  4) توابع کمکی نقش      : تشخیص نقش/ورزش/تیم کاربر واردشده
--  5) قوانین profiles     : چه کسی چه کاربری را ببیند/بسازد/حذف کند
--  6) قفل ویرایش          : قفل کردن ویرایش کاپیتان‌ها برای هر ورزش
--  7) قوانین records      : چه کسی چه اطلاعاتی را ببیند و تغییر بدهد
--  8) فایل‌ها (Storage)   : محل ذخیره‌ی عکس و PDF لباس و قوانینش
--  9) توابع مدیریتی       : تغییر رمز و حذف کاربر توسط مدیرها
-- 10) تازه‌سازی API       : یک خط برای شناخته شدن توابع تازه
-- ساخت اولین مدیر ارشد و کوئری‌های کمکی در فایل‌های جداگانه‌اند (bootstrap-admin.sql و helper-queries.sql).
-- ============================================================================

-- ===== 1) جدول profiles =====
-- برای هر کاربر یک ردیف: نام کاربری، نقش (super=مدیر ارشد، manager=مدیر ورزش، user=کاپیتان)، ورزش، تیم و فعال بودن.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  full_name text not null default '',
  role text not null check (role in ('super','manager','user')),   -- مدیر ارشد / مدیر ورزش / کاربر (کاپیتان)
  sport text check (sport in ('volleyball','football')),
  team_id text,                                                     -- تیم کاپیتان
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint role_needs_sport check (role = 'super' or sport is not null)
);

-- ===== 2) جدول records =====
-- همه‌ی اطلاعات برنامه‌ها اینجاست. kind نوع را مشخص می‌کند: team (نام تیم)، roster (بازیکنان/سایز/لباس)، match، practice، slot، meta.
create table if not exists public.records (
  sport text not null check (sport in ('volleyball','football')),
  kind text not null,          -- team | roster | match | practice | slot | meta
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (sport, kind, id)
);

-- ===== 3) دسترسی و RLS =====
-- RLS یعنی هر کاربر فقط ردیف‌هایی را ببیند که قوانین (بخش‌های 5 و 7) اجازه می‌دهند. grant مجوز پایه‌ی خواندن/نوشتن جدول است
-- (بدون grant خطای "permission denied for table" می‌آید).
alter table public.profiles enable row level security;
alter table public.records  enable row level security;

-- دسترسی جدول‌ها برای کاربران واردشده (بدون این خط خطای permission denied می‌آید)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.records  to authenticated;

-- ===== 4) توابع کمکی نقش =====
-- نقش، ورزش و تیم کاربرِ واردشده را برمی‌گردانند؛ قوانین پایین از آن‌ها استفاده می‌کنند. اگر حساب غیرفعال باشد هیچ‌چیز برنمی‌گردد.
create or replace function public.me_role()  returns text language sql stable security definer set search_path = public as $$ select role    from public.profiles where id = auth.uid() and active $$;
create or replace function public.me_sport() returns text language sql stable security definer set search_path = public as $$ select sport   from public.profiles where id = auth.uid() and active $$;
create or replace function public.me_team()  returns text language sql stable security definer set search_path = public as $$ select team_id from public.profiles where id = auth.uid() and active $$;

-- ===== 5) قوانین profiles =====
-- هرکس ردیف خودش را می‌بیند. مدیر ارشد همه را. مدیر ورزش فقط کاپیتان‌های ورزش خودش را (و فقط همان‌ها را می‌تواند بسازد/تغییر دهد/حذف کند).
drop policy if exists p_sel on public.profiles;
drop policy if exists p_ins on public.profiles;
drop policy if exists p_upd on public.profiles;
drop policy if exists p_del on public.profiles;
create policy p_sel on public.profiles for select to authenticated
  using (id = auth.uid() or public.me_role() = 'super' or (public.me_role() = 'manager' and sport = public.me_sport()));
create policy p_ins on public.profiles for insert to authenticated
  with check (public.me_role() = 'super' or (public.me_role() = 'manager' and role = 'user' and sport = public.me_sport()));
create policy p_upd on public.profiles for update to authenticated
  using      (public.me_role() = 'super' or (public.me_role() = 'manager' and role = 'user' and sport = public.me_sport()))
  with check (public.me_role() = 'super' or (public.me_role() = 'manager' and role = 'user' and sport = public.me_sport()));
create policy p_del on public.profiles for delete to authenticated
  using ((public.me_role() = 'super' and id <> auth.uid()) or (public.me_role() = 'manager' and role = 'user' and sport = public.me_sport()));

-- ===== 6) قفل ویرایش کاپیتان‌ها (برای هر ورزش) =====
-- جدول تنظیمات: locked=true یعنی کاپیتان‌های آن ورزش فقط می‌بینند و نمی‌توانند چیزی را تغییر دهند. فقط مدیرها قفل را تغییر می‌دهند.
create table if not exists public.sport_settings (
  sport text primary key check (sport in ('volleyball','football')),
  locked boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.sport_settings enable row level security;
grant select, insert, update on public.sport_settings to authenticated;
create or replace function public.is_locked(s text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select locked from public.sport_settings where sport = s), false) $$;
drop policy if exists s_sel on public.sport_settings;
drop policy if exists s_ins on public.sport_settings;
drop policy if exists s_upd on public.sport_settings;
create policy s_sel on public.sport_settings for select to authenticated
  using (public.me_role() = 'super' or sport = public.me_sport());
create policy s_ins on public.sport_settings for insert to authenticated
  with check (public.me_role() = 'super' or (public.me_role() = 'manager' and sport = public.me_sport()));
create policy s_upd on public.sport_settings for update to authenticated
  using      (public.me_role() = 'super' or (public.me_role() = 'manager' and sport = public.me_sport()))
  with check (public.me_role() = 'super' or (public.me_role() = 'manager' and sport = public.me_sport()));

-- ===== 7) قوانین records =====
-- خواندن/نوشتن اطلاعات برنامه‌ها بر اساس نقش.
drop policy if exists r_sel on public.records;
drop policy if exists r_ins on public.records;
drop policy if exists r_upd on public.records;
drop policy if exists r_del on public.records;
-- مدیر ارشد: همه. مدیر: همه‌ی ورزش خودش. کاربر: همه‌ی ورزش خودش به‌جز لیست بازیکنان تیم‌های دیگر
create policy r_sel on public.records for select to authenticated
  using (public.me_role() = 'super'
         or (sport = public.me_sport() and (public.me_role() = 'manager' or kind <> 'roster' or id = public.me_team())));
create policy r_ins on public.records for insert to authenticated
  with check (public.me_role() = 'super'
         or (sport = public.me_sport() and (public.me_role() = 'manager' or (kind = 'roster' and id = public.me_team() and not public.is_locked(sport)))));
-- کاربر فقط تیم و لیست بازیکنان خودش را ویرایش می‌کند، آن هم تا وقتی مدیر ورزش را قفل نکرده باشد
create policy r_upd on public.records for update to authenticated
  using (public.me_role() = 'super'
         or (sport = public.me_sport() and (public.me_role() = 'manager' or (kind in ('team','roster') and id = public.me_team() and not public.is_locked(sport)))))
  with check (public.me_role() = 'super'
         or (sport = public.me_sport() and (public.me_role() = 'manager' or (kind in ('team','roster') and id = public.me_team() and not public.is_locked(sport)))));
create policy r_del on public.records for delete to authenticated
  using (public.me_role() = 'super' or (public.me_role() = 'manager' and sport = public.me_sport()));

-- ===== 8) فایل‌ها (Storage) =====
-- یک باکت خصوصی به اسم team-files برای عکس/PDF لباس (حداکثر 5 مگابایت). کاپیتان فقط به پوشه‌ی تیم خودش دسترسی دارد و در حالت قفل نمی‌تواند آپلود کند.
-- مسیر فایل‌ها: ورزش/شناسه‌ی تیم/نام فایل
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-files', 'team-files', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists f_sel on storage.objects;
drop policy if exists f_ins on storage.objects;
drop policy if exists f_del on storage.objects;
create policy f_sel on storage.objects for select to authenticated
  using (bucket_id = 'team-files' and (public.me_role() = 'super'
         or ((storage.foldername(name))[1] = public.me_sport() and (public.me_role() = 'manager' or (storage.foldername(name))[2] = public.me_team()))));
create policy f_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'team-files' and (public.me_role() = 'super'
         or ((storage.foldername(name))[1] = public.me_sport() and (public.me_role() = 'manager'
              or ((storage.foldername(name))[2] = public.me_team() and not public.is_locked(public.me_sport()))))));
create policy f_del on storage.objects for delete to authenticated
  using (bucket_id = 'team-files' and (public.me_role() = 'super'
         or ((storage.foldername(name))[1] = public.me_sport() and (public.me_role() = 'manager'
              or ((storage.foldername(name))[2] = public.me_team() and not public.is_locked(public.me_sport()))))));

-- ===== 9) توابع مدیریتی =====
-- admin_set_password: تغییر رمز یک کاربر. admin_delete_user: حذف کاربر. فقط مدیر ارشد، یا مدیرِ همان ورزش برای کاپیتان‌هایش.
create or replace function public.admin_set_password(target uuid, new_pw text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare t public.profiles;
begin
  select * into t from public.profiles where id = target;
  if t.id is null then raise exception 'not found'; end if;
  if not (public.me_role() = 'super' or (public.me_role() = 'manager' and t.role = 'user' and t.sport = public.me_sport())) then raise exception 'denied'; end if;
  if length(coalesce(new_pw,'')) < 6 then raise exception 'short password'; end if;
  update auth.users set encrypted_password = crypt(new_pw, gen_salt('bf')), updated_at = now() where id = target;
end $$;

create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare t public.profiles;
begin
  select * into t from public.profiles where id = target;
  if t.id is null then raise exception 'not found'; end if;
  if target = auth.uid() then raise exception 'cannot delete yourself'; end if;
  if not (public.me_role() = 'super' or (public.me_role() = 'manager' and t.role = 'user' and t.sport = public.me_sport())) then raise exception 'denied'; end if;
  delete from auth.users where id = target;   -- پروفایل هم خودکار حذف می‌شود
end $$;

revoke execute on function public.admin_set_password(uuid, text) from public, anon;
revoke execute on function public.admin_delete_user(uuid) from public, anon;
grant  execute on function public.admin_set_password(uuid, text) to authenticated;
grant  execute on function public.admin_delete_user(uuid) to authenticated;

-- ===== 10) تازه‌سازی API =====
-- فهرست توابع را برای API تازه می‌کند تا توابع جدید فوراً شناخته شوند.
notify pgrst, 'reload schema';
