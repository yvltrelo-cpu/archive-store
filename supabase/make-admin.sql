-- 1. In Supabase: Authentication > Users > Add user (email + password, tick "Auto Confirm").
-- 2. Put that email below and run this in the SQL Editor.
insert into public.admin_users (user_id)
select id from auth.users where email = 'you@example.com'
on conflict do nothing;
-- It should say 1 row. 0 rows means the email does not match.
