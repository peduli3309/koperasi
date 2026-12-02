-- =====================================================================
-- 0001_core.sql
-- Extensions, enum, role & helper, pengaturan (settings), tahun buku, audit
-- Jalankan berurutan: 0001 -> 0002 -> 0003
-- =====================================================================

create extension if not exists pgcrypto  with schema extensions;
create extension if not exists btree_gist with schema extensions;

-- Semua nominal rupiah disimpan sebagai bilangan bulat
create domain rupiah as numeric(16,0);

create type user_role      as enum ('super_admin','bendahara','ketua');
create type member_status  as enum ('aktif','keluar');
create type capital_type   as enum (
  'simpanan_pokok','simpanan_wajib','simpanan_sukarela','tambahan_modal',
  'pengambilan_modal','pengembalian_anggota_keluar');
create type loan_source    as enum ('baru','migrasi','konversi_bon');
create type loan_pay_type  as enum ('angsuran','pelunasan');
create type jasa_mode      as enum ('persen','kelipatan','range');
create type fiscal_status  as enum ('terbuka','ditutup');
create type signer_role    as enum ('pengawas','ketua','sekretaris','bendahara');
create type social_type    as enum ('saldo_awal','alokasi_shu','sisa_honor_pengurus','penggunaan','penyesuaian');
create type payout_type    as enum ('shu_anggota','dana_pengurus');

-- ---------------------------------------------------------------------
-- Utilitas
-- ---------------------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ---------------------------------------------------------------------
-- Profil pengguna aplikasi (terhubung ke Supabase Auth)
-- Akun dibuat oleh Super Admin (service role), lalu baris profiles dibuat.
-- ---------------------------------------------------------------------
create table profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  nama       text not null,
  role       user_role not null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function current_app_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and is_active
$$;

create or replace function is_super_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(current_app_role() = 'super_admin', false) $$;

create or replace function is_bendahara() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(current_app_role() = 'bendahara', false) $$;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select current_app_role() is not null $$;

-- ---------------------------------------------------------------------
-- PENGATURAN (hanya Super Admin yang boleh mengubah; lihat RLS di 0003)
-- ---------------------------------------------------------------------
create table koperasi_profile (
  id          smallint primary key default 1 check (id = 1),   -- satu koperasi
  nama        text not null,
  badan_hukum text,
  alamat      text,
  telepon     text,
  instansi    text,
  kota_ttd    text,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);

create table pengurus_signatories (          -- nama untuk tanda tangan PDF
  id            uuid primary key default gen_random_uuid(),
  jabatan       signer_role not null,
  nama          text not null,
  nip           text,
  periode_mulai smallint,
  periode_selesai smallint,
  is_current    boolean not null default true,
  updated_at    timestamptz not null default now()
);
create unique index uq_signer_current on pengurus_signatories (jabatan) where is_current;

create table app_settings (
  id smallint primary key default 1 check (id = 1),
  simpanan_pokok_nominal        rupiah not null default 500000,
  biaya_jasa_bon                rupiah not null default 50000,
  bon_jatuh_tempo_hari          smallint not null default 30,
  tenor_maks_bulan              smallint not null default 60,
  -- Pinalti pelunasan dipercepat (default; Bendahara bisa override saat transaksi)
  pinalti_batas_persen          numeric(5,2) not null default 50,
  pinalti_kali_di_bawah_batas   numeric(5,2) not null default 3,
  pinalti_kali_di_atas_batas    numeric(5,2) not null default 0,
  -- Pembagian SHU sesuai ART
  shu_pct_cadangan              numeric(5,2) not null default 47.5,
  shu_pct_pengurus              numeric(5,2) not null default 10,
  shu_pct_jasa_anggota          numeric(5,2) not null default 40,
  shu_pct_sosial                numeric(5,2) not null default 2.5,
  jasa_pct_modal                numeric(5,2) not null default 70,
  jasa_pct_partisipasi          numeric(5,2) not null default 30,
  shu_pembulatan_kelipatan      rupiah not null default 5000,     -- hak SHU anggota
  dana_pengurus_pembulatan      rupiah not null default 100000,   -- dana pengurus; sisa -> dana sosial
  upah_bendahara_bulanan        rupiah not null default 100000,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  check (shu_pct_cadangan + shu_pct_pengurus + shu_pct_jasa_anggota + shu_pct_sosial = 100),
  check (jasa_pct_modal + jasa_pct_partisipasi = 100),
  check (shu_pembulatan_kelipatan > 0 and dana_pengurus_pembulatan > 0)
);

-- Riwayat nominal simpanan wajib (setoran lama tidak berubah karena tiap setoran menyimpan nominalnya sendiri)
create table simpanan_wajib_rates (
  id           bigint generated always as identity primary key,
  nominal      rupiah not null check (nominal > 0),
  berlaku_mulai date not null unique,        -- isi tanggal 1 bulan berlaku
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid()
);

-- Skema jasa pinjaman (versi). Hanya 1 yang aktif. Skema yang sudah dipakai pinjaman tidak boleh diubah.
create table jasa_schemes (
  id                 bigint generated always as identity primary key,
  nama               text not null,
  mode               jasa_mode not null,
  persen_per_bulan   numeric(7,4),     -- mode persen: % dari POKOK AWAL per bulan
  kelipatan_nominal  rupiah,           -- mode kelipatan: tiap kelipatan ini (dibulatkan ke atas)
  jasa_per_kelipatan rupiah,           --   dikenakan jasa per bulan sebesar ini
  berlaku_mulai      date not null default current_date,
  is_active          boolean not null default false,
  created_at         timestamptz not null default now(),
  created_by         uuid default auth.uid(),
  check (
    (mode = 'persen'    and persen_per_bulan > 0) or
    (mode = 'kelipatan' and kelipatan_nominal > 0 and jasa_per_kelipatan >= 0) or
    (mode = 'range')
  )
);
create unique index uq_jasa_scheme_active on jasa_schemes ((true)) where is_active;

-- Range setengah-terbuka [min, max): Rp1-5jt & Rp5-10jt tidak bentrok; pinjaman Rp5jt masuk tier kedua.
create table jasa_scheme_ranges (
  id            bigint generated always as identity primary key,
  scheme_id     bigint not null references jasa_schemes(id) on delete cascade,
  min_nominal   rupiah not null check (min_nominal >= 0),
  max_nominal   rupiah,                    -- null = tanpa batas atas
  jasa_per_bulan rupiah not null check (jasa_per_bulan >= 0),
  check (max_nominal is null or max_nominal > min_nominal),
  exclude using gist (scheme_id with =, numrange(min_nominal, max_nominal, '[)') with &&)
);

-- ---------------------------------------------------------------------
-- TAHUN BUKU
-- ---------------------------------------------------------------------
create table fiscal_years (
  tahun        smallint primary key,
  status       fiscal_status not null default 'terbuka',
  bulan_libur  smallint check (bulan_libur between 1 and 12),  -- bulan tanpa potongan (Lebaran)
  kas_awal     rupiah not null default 0,
  ditutup_pada timestamptz,
  ditutup_oleh uuid,
  created_at   timestamptz not null default now()
);

-- Status/kas_awal hanya boleh diubah oleh fungsi Tutup Buku (set app.closing = '1')
create or replace function fn_guard_fiscal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'ditutup' then
    raise exception 'Tahun buku % sudah ditutup dan tidak dapat diubah', old.tahun;
  end if;
  -- Bulan libur boleh diatur Super Admin & Bendahara, tapi tidak boleh jatuh di bulan
  -- yang sudah memiliki setoran wajib / angsuran.
  if new.bulan_libur is not null and new.bulan_libur is distinct from old.bulan_libur then
    if exists (select 1 from capital_transactions
                where tahun = new.tahun and jenis = 'simpanan_wajib' and periode_bulan = new.bulan_libur)
       or exists (select 1 from loan_payments
                where tahun = new.tahun and jenis = 'angsuran' and periode_bulan = new.bulan_libur) then
      raise exception 'Bulan % sudah memiliki setoran wajib/angsuran; tidak dapat dijadikan bulan libur', new.bulan_libur;
    end if;
  end if;
  if (new.status <> old.status or new.kas_awal is distinct from old.kas_awal)
     and coalesce(current_setting('app.closing', true), '') <> '1' then
    raise exception 'Status/kas awal hanya dapat diubah lewat fungsi Tutup Buku';
  end if;
  return new;
end $$;
create trigger a_guard_fiscal before update on fiscal_years
  for each row execute function fn_guard_fiscal();

-- ---------------------------------------------------------------------
-- AUDIT LOG
-- ---------------------------------------------------------------------
create table audit_log (
  id        bigint generated always as identity primary key,
  waktu     timestamptz not null default now(),
  user_id   uuid default auth.uid(),
  tabel     text not null,
  aksi      text not null,
  row_id    text,
  data_lama jsonb,
  data_baru jsonb
);
create index idx_audit_tabel on audit_log (tabel, waktu desc);

create or replace function fn_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into audit_log (tabel, aksi, row_id, data_lama, data_baru)
  values (tg_table_name, tg_op, coalesce(r->>'id', r->>'tahun'),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Seed awal
-- ---------------------------------------------------------------------
insert into app_settings default values;
insert into koperasi_profile (nama, badan_hukum, alamat, telepon, instansi, kota_ttd) values
  ('KPRI "Peduli" BPS Kabupaten Boyolali', '795/BH/XIV.5/II/2007',
   'Jl. Raya Boyolali - Solo Km. 2 Boyolali 57311', '0276-321061',
   'BPS Kabupaten Boyolali', 'Boyolali');
insert into simpanan_wajib_rates (nominal, berlaku_mulai) values (100000, date '2000-01-01');
-- Skema jasa sengaja tidak di-seed: Super Admin membuat & mengaktifkan skema pertama.

create trigger trg_upd_koperasi before update on koperasi_profile for each row execute function set_updated_at();
create trigger trg_upd_signer   before update on pengurus_signatories for each row execute function set_updated_at();
create trigger trg_upd_settings before update on app_settings for each row execute function set_updated_at();
