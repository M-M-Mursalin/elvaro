-- Run once in the Supabase SQL editor after creating your user under Authentication → Users.
insert into public.admin_profiles (user_id, role)
select id, 'owner' from auth.users where email = 'YOU@example.com';
