-- =====================================================================
-- 0002_master_transaksi.sql
-- Anggota, saldo awal, simpanan, bon, pinjaman, angsuran, operasional,
-- dana sosial, guard tahun buku & bulan libur, trigger, index
-- =====================================================================

-- ---------------------------------------------------------------------
-- ANGGOTA
-- ---------------------------------------------------------------------
create table members (
  id               uuid primary key default gen_random_uuid(),
  nip              text not null unique,
  nama             text not null,
  status           member_status not null default 'aktif',
  tanggal_bergabung date not null,
  tanggal_keluar   date,
  catatan          text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid default auth.uid(),
  check ((status = 'keluar') = (tanggal_keluar is not null)),
  check (tanggal_keluar is null or tanggal_keluar >= tanggal_bergabung)
);
create index idx_members_nama   on members (lower(nama));
create index idx_members_status on members (status);

-- PIN cek saldo publik: tabel terpisah, TANPA policy (hanya bisa lewat fungsi security definer)
create table member_pins (
  member_id  uuid primary key references members(id) on delete cascade,
  pin_hash   text not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- SALDO AWAL (migrasi sekali pakai)
-- ---------------------------------------------------------------------
create table initial_setup (
  id               smallint primary key default 1 check (id = 1),
  tahun_mulai      smallint not null,      -- tahun buku pertama di aplikasi; data = posisi 31 Des (tahun_mulai-1)
  kas_tunai_awal   rupiah not null default 0,
  dana_sosial_awal rupiah not null default 0,
  is_locked        boolean not null default false,
  locked_at        timestamptz,
  locked_by        uuid
);

-- Modal awal per anggota per tahun. sumber 'migrasi' = input awal, 'tutup_buku' = hasil Tutup Buku tahun sebelumnya
create table member_opening_capital (
  tahun      smallint not null,
  member_id  uuid not null references members(id),
  modal_awal rupiah not null check (modal_awal >= 0),
  sumber     text not null check (sumber in ('migrasi','tutup_buku')),
  primary key (tahun, member_id)
);

-- ---------------------------------------------------------------------
-- BON  (status diturunkan di view v_bons: aktif / jatuh_tempo / lunas / dikonversi)
-- ---------------------------------------------------------------------
create table bons (
  id                  uuid primary key default gen_random_uuid(),
  member_id           uuid not null references members(id),
  nominal             rupiah not null check (nominal > 0),
  tanggal_pinjam      date not null,
  tanggal_jatuh_tempo date not null,
  biaya_jasa          rupiah not null check (biaya_jasa >= 0),   -- flat, diambil dari settings saat input
  is_migrasi          boolean not null default false,
  tahun               smallint not null,
  catatan             text,
  created_at          timestamptz not null default now(),
  created_by          uuid default auth.uid(),
  check (tanggal_jatuh_tempo >= tanggal_pinjam)
);

create table bon_settlements (                 -- pelunasan bon; jasa diakui di tahun pelunasan
  bon_id        uuid primary key references bons(id),
  tanggal_lunas date not null,
  jasa_dibayar  rupiah not null check (jasa_dibayar >= 0),
  tahun         smallint not null,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid()
);

-- ---------------------------------------------------------------------
-- PINJAMAN REGULER
-- Jasa & angsuran dibekukan saat pinjaman dibuat -> perubahan skema tidak memengaruhi pinjaman lama.
-- Piutang = pokok - total pokok dibayar (flat). Angsuran terakhir: UI mengisi pokok_dibayar = sisa pokok.
-- ---------------------------------------------------------------------
create table loans (
  id             uuid primary key default gen_random_uuid(),
  member_id      uuid not null references members(id),
  sumber         loan_source not null default 'baru',
  bon_id         uuid unique references bons(id),
  tanggal_mulai  date not null,
  tahun          smallint not null,
  pokok          rupiah not null check (pokok > 0),            -- migrasi: sisa pokok saat saldo awal
  tenor_bulan    smallint not null check (tenor_bulan between 1 and 120),  -- migrasi: sisa bulan
  angsuran_pokok rupiah not null check (angsuran_pokok > 0),
  jasa_bulanan   rupiah not null check (jasa_bulanan >= 0),
  jasa_scheme_id bigint references jasa_schemes(id),
  catatan        text,
  created_at     timestamptz not null default now(),
  created_by     uuid default auth.uid(),
  check ((sumber = 'konversi_bon') = (bon_id is not null))
);

create table loan_payments (
  id            uuid primary key default gen_random_uuid(),
  loan_id       uuid not null references loans(id),
  tanggal       date not null,
  tahun         smallint not null,
  jenis         loan_pay_type not null default 'angsuran',
  periode_bulan smallint check (periode_bulan between 1 and 12),
  pokok_dibayar rupiah not null default 0 check (pokok_dibayar >= 0),
  jasa_dibayar  rupiah not null default 0 check (jasa_dibayar >= 0),   -- -> "Bagi Hasil Pinjaman"
  pinalti_jasa  rupiah not null default 0 check (pinalti_jasa >= 0),   -- -> "Bagi Hasil Pelunasan Pinjaman"
  pinalti_kali  numeric(5,2),                                          -- Nx jasa bulanan (null jika nominal manual)
  pinalti_manual boolean not null default false,
  catatan       text,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  check (jenis <> 'angsuran' or periode_bulan is not null),
  check (jenis <> 'angsuran' or pinalti_jasa = 0),
  check (jenis <> 'pelunasan' or jasa_dibayar = 0)
);
create unique index uq_angsuran_bulan on loan_payments (loan_id, tahun, periode_bulan) where jenis = 'angsuran';
create unique index uq_pelunasan      on loan_payments (loan_id) where jenis = 'pelunasan';

-- ---------------------------------------------------------------------
-- SIMPANAN / MODAL ANGGOTA
-- Simpanan wajib: periode_bulan dalam tahun yang sama dengan tanggal setoran.
-- ---------------------------------------------------------------------
create table capital_transactions (
  id            uuid primary key default gen_random_uuid(),
  member_id     uuid not null references members(id),
  jenis         capital_type not null,
  tanggal       date not null,
  tahun         smallint not null,
  periode_bulan smallint check (periode_bulan between 1 and 12),
  nominal       rupiah not null check (nominal > 0),
  catatan       text,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  check (jenis <> 'simpanan_wajib' or periode_bulan is not null)
);
create unique index uq_wajib_bulan on capital_transactions (member_id, tahun, periode_bulan) where jenis = 'simpanan_wajib';
create unique index uq_pokok       on capital_transactions (member_id) where jenis = 'simpanan_pokok';

create table member_exits (
  id                uuid primary key default gen_random_uuid(),
  member_id         uuid not null unique references members(id),
  tanggal_keluar    date not null,
  tahun             smallint not null,
  modal_dikembalikan rupiah not null,
  rincian           jsonb,
  catatan           text,
  created_at        timestamptz not null default now(),
  created_by        uuid default auth.uid()
);

-- ---------------------------------------------------------------------
-- OPERASIONAL
-- ---------------------------------------------------------------------
create table expense_categories (           -- kategori pengeluaran dinamis
  id     smallint generated always as identity primary key,
  nama   text not null unique,
  urutan smallint not null default 100,
  aktif  boolean not null default true
);

create table expenses (
  id          uuid primary key default gen_random_uuid(),
  tanggal     date not null,
  tahun       smallint not null,
  category_id smallint not null references expense_categories(id),
  nominal     rupiah not null check (nominal > 0),
  keterangan  text,
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create table other_incomes (                -- mis. Bagi Hasil Rekening Bank
  id         uuid primary key default gen_random_uuid(),
  tanggal    date not null,
  tahun      smallint not null,
  kategori   text not null default 'bagi_hasil_bank' check (kategori in ('bagi_hasil_bank','lainnya')),
  nominal    rupiah not null check (nominal > 0),
  keterangan text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table social_fund_entries (          -- buku kas dana sosial multi-tahun
  id         bigint generated always as identity primary key,
  tanggal    date not null,
  tahun      smallint not null,
  jenis      social_type not null,
  masuk      rupiah not null default 0 check (masuk >= 0),
  keluar     rupiah not null default 0 check (keluar >= 0),
  member_id  uuid references members(id),   -- penerima santunan
  keterangan text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  check (jenis <> 'penggunaan' or keluar > 0)
);
create unique index uq_social_saldo_awal on social_fund_entries (jenis) where jenis = 'saldo_awal';

create table shu_payouts (                  -- diisi otomatis oleh Tutup Buku (kas keluar pembayaran SHU)
  id        uuid primary key default gen_random_uuid(),
  tahun     smallint not null,
  tipe      payout_type not null,
  member_id uuid references members(id),
  nominal   rupiah not null check (nominal >= 0),
  tanggal   date not null
);

-- ---------------------------------------------------------------------
-- GUARD: tahun buku, kunci saldo awal, bulan libur
-- ---------------------------------------------------------------------
-- Mengisi kolom tahun dari kolom tanggal (nama kolom = argumen trigger),
-- menolak transaksi pada tahun yang belum dibuka / sudah ditutup.
-- Baris migrasi (saldo awal) dikecualikan.
create or replace function fn_guard_period() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; d date; y int; st fiscal_status; migr boolean;
begin
  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  migr := coalesce((r->>'is_migrasi')::boolean, false) or coalesce(r->>'sumber' = 'migrasi', false);

  if tg_op in ('UPDATE','DELETE') and not migr then
    select status into st from fiscal_years where tahun = (to_jsonb(old)->>'tahun')::int;
    if st = 'ditutup' then raise exception 'Tahun buku sudah ditutup; data tidak dapat diubah/dihapus'; end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;

  d := (r->>tg_argv[0])::date;
  y := extract(year from d);
  new := jsonb_populate_record(new, jsonb_build_object('tahun', y));
  if not migr then
    select status into st from fiscal_years where tahun = y;
    if st is null then
      raise exception 'Tahun buku % belum dibuka (Kunci Data Awal / Tutup Buku tahun sebelumnya dulu)', y;
    elsif st = 'ditutup' then
      raise exception 'Tahun buku % sudah ditutup', y;
    end if;
  end if;
  return new;
end $$;

-- Data migrasi tidak boleh diubah setelah "Kunci Data Awal"
create or replace function fn_guard_initial_lock() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; locked boolean;
begin
  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  select is_locked into locked from initial_setup;
  if coalesce(locked, false) and (
       tg_table_name = 'initial_setup'
       or r->>'sumber' = 'migrasi'
       or coalesce((r->>'is_migrasi')::boolean, false)) then
    raise exception 'Data awal sudah dikunci permanen dan tidak dapat diubah';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create or replace function fn_check_capital() returns trigger
language plpgsql security definer set search_path = public as $$
declare m members%rowtype; libur smallint;
begin
  select * into m from members where id = new.member_id;
  if m.status = 'keluar' and new.jenis <> 'pengembalian_anggota_keluar' and new.tanggal > m.tanggal_keluar then
    raise exception 'Anggota sudah keluar pada %', m.tanggal_keluar;
  end if;
  if new.jenis = 'simpanan_wajib' then
    select bulan_libur into libur from fiscal_years where tahun = new.tahun;
    if new.periode_bulan = libur then
      raise exception 'Bulan % adalah bulan libur (tanpa potongan)', libur;
    end if;
    if m.status = 'keluar' and new.periode_bulan > extract(month from m.tanggal_keluar) then
      raise exception 'Simpanan wajib hanya sampai bulan anggota keluar';
    end if;
  end if;
  return new;
end $$;

create or replace function fn_check_loan_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare l loans%rowtype; paid numeric; libur smallint;
begin
  select * into l from loans where id = new.loan_id;
  select coalesce(sum(pokok_dibayar), 0) into paid
    from loan_payments where loan_id = new.loan_id and id <> new.id;
  if paid + new.pokok_dibayar > l.pokok then
    raise exception 'Pembayaran pokok melebihi sisa pinjaman';
  end if;
  if exists (select 1 from loan_payments where loan_id = new.loan_id and jenis = 'pelunasan' and id <> new.id) then
    raise exception 'Pinjaman sudah dilunasi';
  end if;
  if new.jenis = 'angsuran' then
    select bulan_libur into libur from fiscal_years where tahun = new.tahun;
    if new.periode_bulan = libur then
      raise exception 'Bulan % adalah bulan libur (tanpa potongan)', libur;
    end if;
  end if;
  return new;
end $$;

create or replace function fn_check_bon_settlement() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from loans where bon_id = new.bon_id) then
    raise exception 'Bon sudah dikonversi menjadi pinjaman';
  end if;
  return new;
end $$;

-- Skema jasa yang sudah dipakai pinjaman tidak boleh diubah/dihapus -> buat versi baru
create or replace function fn_protect_scheme() returns trigger
language plpgsql as $$
declare sid bigint;
begin
  if tg_table_name = 'jasa_scheme_ranges' then
    sid := case when tg_op = 'DELETE' then old.scheme_id else new.scheme_id end;
  else
    sid := old.id;
    if tg_op = 'UPDATE' and
       (new.mode, new.persen_per_bulan, new.kelipatan_nominal, new.jasa_per_kelipatan)
       is not distinct from
       (old.mode, old.persen_per_bulan, old.kelipatan_nominal, old.jasa_per_kelipatan) then
      return new;     -- hanya ganti nama / is_active
    end if;
  end if;
  if exists (select 1 from loans where jasa_scheme_id = sid) then
    raise exception 'Skema jasa sudah dipakai pinjaman. Buat skema baru lalu aktifkan.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- Pasang trigger (a_* jalan lebih dulu agar kolom tahun terisi sebelum b_* )
create trigger a_guard_period before insert or update or delete on capital_transactions
  for each row execute function fn_guard_period('tanggal');
create trigger b_check before insert or update on capital_transactions
  for each row execute function fn_check_capital();

create trigger a_guard_period before insert or update or delete on loans
  for each row execute function fn_guard_period('tanggal_mulai');
create trigger a_guard_period before insert or update or delete on bons
  for each row execute function fn_guard_period('tanggal_pinjam');
create trigger a_guard_period before insert or update or delete on bon_settlements
  for each row execute function fn_guard_period('tanggal_lunas');
create trigger b_check before insert on bon_settlements
  for each row execute function fn_check_bon_settlement();
create trigger a_guard_period before insert or update or delete on loan_payments
  for each row execute function fn_guard_period('tanggal');
create trigger b_check before insert or update on loan_payments
  for each row execute function fn_check_loan_payment();
create trigger a_guard_period before insert or update or delete on expenses
  for each row execute function fn_guard_period('tanggal');
create trigger a_guard_period before insert or update or delete on other_incomes
  for each row execute function fn_guard_period('tanggal');
create trigger a_guard_period before insert or update or delete on social_fund_entries
  for each row execute function fn_guard_period('tanggal');
create trigger a_guard_period before insert or update or delete on member_exits
  for each row execute function fn_guard_period('tanggal_keluar');

create trigger a_initial_lock before insert or update or delete on initial_setup
  for each row execute function fn_guard_initial_lock();
create trigger a_initial_lock before insert or update or delete on member_opening_capital
  for each row execute function fn_guard_initial_lock();
create trigger b_initial_lock before insert or update or delete on loans
  for each row execute function fn_guard_initial_lock();
create trigger b_initial_lock before insert or update or delete on bons
  for each row execute function fn_guard_initial_lock();

create trigger a_protect before update or delete on jasa_schemes
  for each row execute function fn_protect_scheme();
create trigger a_protect before insert or update or delete on jasa_scheme_ranges
  for each row execute function fn_protect_scheme();

create trigger trg_upd_members before update on members for each row execute function set_updated_at();

-- Audit (member_pins sengaja tidak diaudit agar hash PIN tidak tersalin)
do $$ declare t text; begin
  foreach t in array array['members','initial_setup','member_opening_capital','bons','bon_settlements',
    'loans','loan_payments','capital_transactions','member_exits','expense_categories','expenses',
    'other_incomes','social_fund_entries','app_settings','koperasi_profile','pengurus_signatories',
    'simpanan_wajib_rates','jasa_schemes','jasa_scheme_ranges','fiscal_years','profiles'] loop
    execute format('create trigger zz_audit after insert or update or delete on %I
                    for each row execute function fn_audit()', t);
  end loop;
end $$;

-- Index
create index idx_loans_member     on loans (member_id);
create index idx_loanpay_loan     on loan_payments (loan_id);
create index idx_loanpay_tahun    on loan_payments (tahun, periode_bulan);
create index idx_capital_member   on capital_transactions (member_id, tahun);
create index idx_capital_tahun    on capital_transactions (tahun, jenis);
create index idx_bons_member      on bons (member_id);
create index idx_expenses_tahun   on expenses (tahun, category_id);
create index idx_social_tahun     on social_fund_entries (tahun);
create index idx_opening_member   on member_opening_capital (member_id);

-- Seed kategori pengeluaran (dinamis, bisa ditambah Bendahara)
insert into expense_categories (nama, urutan) values
  ('Bingkisan Lebaran', 10), ('Fotocopy Laporan RAT', 20), ('Doorprize RAT', 30),
  ('Konsumsi Pra RAT dan RAT', 40), ('Uang Transport RAT', 50), ('Uang Kebersihan RAT', 60),
  ('Pembelian Amplop / ATK RAT', 70), ('Upah Bendahara', 80), ('Biaya Administrasi Bank', 90),
  ('Biaya Transfer Bank', 100), ('Pajak Tabungan', 110), ('Lain-lain', 999);
