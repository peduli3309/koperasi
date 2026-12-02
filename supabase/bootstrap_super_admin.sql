-- Membuat Super Admin pertama (sekali saja).
-- 1) Supabase Dashboard > Authentication > Users > Add user (centang "Auto Confirm User").
-- 2) Authentication > Providers > Email: matikan "Allow new users to sign up".
-- 3) Jalankan di SQL Editor (berjalan sebagai postgres, melewati RLS):
insert into profiles (id, nama, role)
select id, 'Nama Super Admin', 'super_admin'
from auth.users
where email = 'email-anda@contoh.com';
