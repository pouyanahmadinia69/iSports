-- iSport: جدول‌ها و قوانین دسترسی (این فایل را یک بار در Supabase > SQL Editor اجرا کنید)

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

create table if not exists public.records (
  sport text not null check (sport in ('volleyball','football')),
  kind text not null,          -- team | roster | match | practice | slot | meta
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (sport, kind, id)
);

alter table public.profiles enable row level security;
alter table public.records  enable row level security;

create or replace function public.me_role()  returns text language sql stable security definer set search_path = public as $$ select role    from public.profiles where id = auth.uid() and active $$;
create or replace function public.me_sport() returns text language sql stable security definer set search_path = public as $$ select sport   from public.profiles where id = auth.uid() and active $$;
create or replace function public.me_team()  returns text language sql stable security definer set search_path = public as $$ select team_id from public.profiles where id = auth.uid() and active $$;

-- ===== profiles =====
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

-- ===== records =====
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
         or (sport = public.me_sport() and (public.me_role() = 'manager' or (kind = 'roster' and id = public.me_team()))));
-- کاربر فقط تیم و لیست بازیکنان خودش را ویرایش می‌کند
create policy r_upd on public.records for update to authenticated
  using (public.me_role() = 'super'
         or (sport = public.me_sport() and (public.me_role() = 'manager' or (kind in ('team','roster') and id = public.me_team()))))
  with check (public.me_role() = 'super'
         or (sport = public.me_sport() and (public.me_role() = 'manager' or (kind in ('team','roster') and id = public.me_team()))));
create policy r_del on public.records for delete to authenticated
  using (public.me_role() = 'super' or (public.me_role() = 'manager' and sport = public.me_sport()));

-- ===== ساخت اولین مدیر ارشد =====
-- اول در Authentication > Users یک کاربر با ایمیل admin@isport.app بسازید (گزینه‌ی Auto Confirm User روشن)، بعد این را اجرا کنید:
-- insert into public.profiles (id, username, full_name, role)
--   select id, 'admin', 'مدیر ارشد', 'super' from auth.users where email = 'admin@isport.app';
