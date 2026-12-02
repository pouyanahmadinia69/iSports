-- ============================================================================
-- ساخت اولین مدیر ارشد (فقط یک بار، بعد از اجرای schema.sql)
-- مرحله‌ی ۱: در Supabase > Authentication > Users > Add user > Create new user:
--            ایمیل admin@isport.app ، یک رمز دلخواه، و تیک Auto Confirm User.
-- مرحله‌ی ۲: این دستور را در SQL Editor اجرا کنید. نام کاربری برای ورود به سایت: admin
-- اگر قبلاً اجرا شده، دوباره اجرا کردنش فقط نقش را 'super' و حساب را فعال نگه می‌دارد.
-- ============================================================================
insert into public.profiles (id, username, full_name, role, active)
select id, 'admin', 'مدیر ارشد', 'super', true
from auth.users
where email = 'admin@isport.app'
on conflict (id) do update set role = 'super', active = true, username = 'admin'
returning *;
