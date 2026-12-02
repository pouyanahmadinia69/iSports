-- ============================================================================
-- کوئری‌های کمکی برای بررسی و عیب‌یابی (هیچ‌کدام چیزی را تغییر نمی‌دهند، فقط می‌خوانند)
-- هر کدام را جداگانه در یک New query اجرا کنید.
-- ============================================================================

-- ۱) ایمیل و شناسه‌ی همه‌ی کاربران ورود (Auth). ایمیل باید «نام‌کاربری@isport.app» باشد.
select id, email, created_at from auth.users order by created_at;

-- ۲) پروفایل‌ها: نقش، ورزش، تیم و فعال بودن هر کاربر.
select username, full_name, role, sport, team_id, active from public.profiles order by created_at;

-- ۳) بررسی نصب بودن توابع مدیریتی. باید دو ردیف بیاید: admin_delete_user و admin_set_password.
select proname from pg_proc where proname like 'admin_%';

-- ۴) وضعیت قفل ویرایش کاپیتان‌ها برای هر ورزش (اگر ردیفی نیست یعنی قفل نشده).
select sport, locked, updated_at from public.sport_settings;

-- ۵) شمارش اطلاعات ذخیره‌شده به تفکیک ورزش و نوع.
select sport, kind, count(*) from public.records group by sport, kind order by sport, kind;

-- ۶) فایل‌های آپلودشده (عکس/PDF لباس).
select name, created_at, (metadata->>'size')::int as bytes from storage.objects where bucket_id = 'team-files' order by created_at desc;
