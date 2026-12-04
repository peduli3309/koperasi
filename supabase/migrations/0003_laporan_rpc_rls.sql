-- =====================================================================
-- 0003_laporan_rpc_rls.sql
-- View laporan, tabel snapshot tutup buku, fungsi RPC, RLS, grants
-- (Fungsi fn_tutup_buku(tahun) menyusul di migration 0004 / Bagian 6)
-- =====================================================================

-- ---------------------------------------------------------------------
-- VIEW
-- ---------------------------------------------------------------------
create view v_loans with (security_invoker = true) as
select l.*, m.nip, m.nama,
  coalesce(p.pokok_terbayar, 0)  as pokok_terbayar,
  coalesce(p.jasa_terbayar, 0)   as jasa_terbayar,
  coalesce(p.pinalti_terbayar, 0) as pinalti_terbayar,
  coalesce(p.bulan_terbayar, 0)::int as bulan_terbayar,
  l.pokok - coalesce(p.pokok_terbayar, 0) as sisa_pokok,      -- = piutang pinjaman
  case when l.pokok - coalesce(p.pokok_terbayar, 0) <= 0 then 'lunas' else 'berjalan' end as status,
  case when l.pokok - coalesce(p.pokok_terbayar, 0) <= 0 then 0
       else greatest(l.tenor_bulan - coalesce(p.bulan_terbayar, 0), 0)::int end as sisa_bulan
from loans l
join members m on m.id = l.member_id
left join (
  select loan_id,
         sum(pokok_dibayar) as pokok_terbayar, sum(jasa_dibayar) as jasa_terbayar,
         sum(pinalti_jasa) as pinalti_terbayar,
         count(*) filter (where jenis = 'angsuran') as bulan_terbayar
  from loan_payments group by loan_id) p on p.loan_id = l.id;

create view v_bons with (security_invoker = true) as
select b.*, m.nip, m.nama, s.tanggal_lunas, s.jasa_dibayar, l.id as loan_id,
  case when s.bon_id is not null then 'lunas'
       when l.id is not null then 'dikonversi'
       when b.tanggal_jatuh_tempo < current_date then 'jatuh_tempo'
       else 'aktif' end as status,
  case when s.bon_id is null and l.id is null then b.nominal else 0 end as piutang
from bons b
join members m on m.id = b.member_id
left join bon_settlements s on s.bon_id = b.id
left join loans l on l.bon_id = b.id;

-- Rekap modal per anggota per tahun (dasar Lampiran 4 & pembagian SHU)
create view v_member_capital with (security_invoker = true) as
with tx as (
  select tahun, member_id,
    sum(nominal) filter (where jenis = 'simpanan_pokok')      as simpanan_pokok,
    sum(nominal) filter (where jenis = 'simpanan_wajib')      as simpanan_wajib,
    sum(nominal) filter (where jenis = 'simpanan_sukarela')   as simpanan_sukarela,
    sum(nominal) filter (where jenis = 'tambahan_modal')      as tambahan_modal,
    sum(nominal) filter (where jenis = 'pengambilan_modal')   as pengambilan_modal,
    sum(nominal) filter (where jenis = 'pengembalian_anggota_keluar') as modal_dikembalikan
  from capital_transactions group by tahun, member_id),
x as (
  select coalesce(o.tahun, tx.tahun) as tahun, coalesce(o.member_id, tx.member_id) as member_id,
    coalesce(o.modal_awal, 0) as modal_awal,
    coalesce(tx.simpanan_pokok, 0) as simpanan_pokok, coalesce(tx.simpanan_wajib, 0) as simpanan_wajib,
    coalesce(tx.simpanan_sukarela, 0) as simpanan_sukarela, coalesce(tx.tambahan_modal, 0) as tambahan_modal,
    coalesce(tx.pengambilan_modal, 0) as pengambilan_modal, coalesce(tx.modal_dikembalikan, 0) as modal_dikembalikan
  from member_opening_capital o
  full join tx on tx.tahun = o.tahun and tx.member_id = o.member_id)
select x.*, m.nip, m.nama, m.status,
  x.modal_awal + x.simpanan_pokok + x.simpanan_wajib + x.simpanan_sukarela + x.tambahan_modal
    - x.pengambilan_modal - x.modal_dikembalikan as modal_sebelum_shu
from x join members m on m.id = x.member_id;

-- Buku kas (satu kas: tunai + bank). SHU yang dialokasikan ke modal/dana sosial tetap di kas.
create view v_kas_ledger with (security_invoker = true) as
  select tanggal, tahun, 'simpanan' as sumber,
    case when jenis in ('pengambilan_modal','pengembalian_anggota_keluar') then 0 else nominal end as masuk,
    case when jenis in ('pengambilan_modal','pengembalian_anggota_keluar') then nominal else 0 end as keluar
  from capital_transactions
union all
  select tanggal_mulai, tahun, 'pencairan_pinjaman', 0, pokok from loans where sumber = 'baru'
union all
  select tanggal_pinjam, tahun, 'pencairan_bon', 0, nominal from bons where not is_migrasi
union all
  select s.tanggal_lunas, s.tahun, 'pelunasan_bon', b.nominal + s.jasa_dibayar, 0
  from bon_settlements s join bons b on b.id = s.bon_id
union all
  select tanggal, tahun, 'angsuran_pinjaman', pokok_dibayar + jasa_dibayar + pinalti_jasa, 0 from loan_payments
union all
  select tanggal, tahun, 'pendapatan_lain', nominal, 0 from other_incomes
union all
  select tanggal, tahun, 'pengeluaran', 0, nominal from expenses
union all
  select tanggal, tahun, 'santunan_sosial', 0, keluar from social_fund_entries where jenis = 'penggunaan'
union all
  select tanggal, tahun, 'pembayaran_shu', 0, nominal from shu_payouts;

create view v_kas_saldo with (security_invoker = true) as
select f.tahun, f.kas_awal,
  coalesce(sum(k.masuk), 0) as total_masuk, coalesce(sum(k.keluar), 0) as total_keluar,
  f.kas_awal + coalesce(sum(k.masuk), 0) - coalesce(sum(k.keluar), 0) as kas_akhir
from fiscal_years f left join v_kas_ledger k on k.tahun = f.tahun
group by f.tahun, f.kas_awal;

create view v_dana_sosial with (security_invoker = true) as
select e.*, m.nama as nama_penerima,
  sum(e.masuk - e.keluar) over (order by e.tanggal, e.id) as saldo
from social_fund_entries e left join members m on m.id = e.member_id;

-- ---------------------------------------------------------------------
-- TABEL SNAPSHOT TUTUP BUKU (immutable; diisi fn_tutup_buku di Bagian 6)
-- ---------------------------------------------------------------------
create table closing_snapshots (
  tahun          smallint primary key references fiscal_years(tahun),
  settings       jsonb not null,      -- salinan app_settings + koperasi + pengurus saat tutup buku
  rugi_laba      jsonb not null,
  shu            jsonb not null,      -- alokasi 47,5/10/40/2,5, dana jasa 70/30, pembulatan, sisa honor
  perubahan_modal jsonb not null,
  neraca         jsonb not null,      -- aktiva = pasiva (pasiva: modal + dana sosial)
  dana_sosial    jsonb not null,
  piutang_bon    jsonb not null,
  total_pendapatan rupiah not null,
  total_pengeluaran rupiah not null,
  shu_bersih     rupiah not null,
  kas_akhir      rupiah not null,
  jasa_bon_dibagi rupiah not null default 0,
  created_at     timestamptz not null default now(),
  created_by     uuid default auth.uid()
);

create table closing_member_snapshots (   -- 1 baris per anggota per tahun = sumber lampiran PDF
  tahun        smallint not null references closing_snapshots(tahun),
  member_id    uuid not null references members(id),
  nip          text not null,
  nama         text not null,
  is_keluar    boolean not null default false,
  modal        jsonb not null,          -- rekap modal (Lampiran 4)
  jasa_bulanan jsonb not null,          -- jasa per bulan + pelunasan + bon (Lampiran 2)
  wajib_bulanan jsonb not null,         -- simpanan wajib per bulan (Lampiran 3)
  piutang      jsonb not null,          -- sisa bulan, angsuran, piutang (Lampiran 1)
  shu          jsonb not null,          -- bagi hasil modal/jasa/bon, diterima, pecahan
  modal_akhir  rupiah not null,
  primary key (tahun, member_id)
);

create or replace function fn_block_mutation() returns trigger
language plpgsql as $$
begin raise exception 'Snapshot tutup buku bersifat permanen (tidak dapat diubah/dihapus)'; end $$;
create trigger a_immutable before update or delete on closing_snapshots
  for each row execute function fn_block_mutation();
create trigger a_immutable before update or delete on closing_member_snapshots
  for each row execute function fn_block_mutation();

-- ---------------------------------------------------------------------
-- FUNGSI JASA & KALKULATOR (publik)
-- ---------------------------------------------------------------------
create or replace function fn_calc_jasa_bulanan(p_pokok numeric, p_scheme bigint default null)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare s jasa_schemes%rowtype; j numeric;
begin
  select * into s from jasa_schemes
   where (p_scheme is null and is_active) or id = p_scheme limit 1;
  if not found then raise exception 'Skema jasa pinjaman aktif belum diatur'; end if;
  if s.mode = 'persen' then
    j := round(p_pokok * s.persen_per_bulan / 100);
  elsif s.mode = 'kelipatan' then
    j := ceil(p_pokok / s.kelipatan_nominal) * s.jasa_per_kelipatan;
  else
    select r.jasa_per_bulan into j from jasa_scheme_ranges r
     where r.scheme_id = s.id and p_pokok >= r.min_nominal
       and (r.max_nominal is null or p_pokok < r.max_nominal);
    if j is null then raise exception 'Nominal pinjaman di luar range skema jasa'; end if;
  end if;
  return j;
end $$;

create or replace function rpc_simulasi_pinjaman(p_pokok numeric, p_tenor int)
returns table (mode_jasa text, jasa_bulanan numeric, angsuran_pokok numeric,
               angsuran_total numeric, total_jasa numeric, total_bayar numeric)
language plpgsql stable security definer set search_path = public as $$
declare mx int; j numeric; ap numeric; md text;
begin
  select tenor_maks_bulan into mx from app_settings;
  if p_pokok is null or p_pokok <= 0 or p_tenor < 1 or p_tenor > mx then
    raise exception 'Input tidak valid (pokok > 0, tenor 1-% bulan)', mx;
  end if;
  j  := fn_calc_jasa_bulanan(p_pokok);
  ap := round(p_pokok / p_tenor);
  select s.mode::text into md from jasa_schemes s where s.is_active;
  return query select md, j, ap, ap + j, j * p_tenor, p_pokok + j * p_tenor;
end $$;

-- ---------------------------------------------------------------------
-- CEK SALDO PUBLIK (NIP + PIN, dibatasi 5 gagal / 15 menit per NIP)
-- Tidak memakai exception untuk kegagalan agar catatan percobaan tidak ter-rollback.
-- ---------------------------------------------------------------------
create table public_check_attempts (
  id     bigint generated always as identity primary key,
  nip    text not null,
  waktu  timestamptz not null default now(),
  sukses boolean not null
);
create index idx_attempts on public_check_attempts (nip, waktu desc);

create or replace function rpc_cek_saldo(p_nip text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare m members%rowtype; ph text; gagal int; thn smallint; nip_c text := left(coalesce(p_nip, ''), 30);
begin
  perform pg_sleep(0.3);
  select count(*) into gagal from public_check_attempts
   where nip = nip_c and not sukses and waktu > now() - interval '15 minutes';
  if gagal >= 5 then
    return jsonb_build_object('ok', false, 'error', 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  end if;

  select * into m from members where nip = nip_c and status = 'aktif';
  if found then select pin_hash into ph from member_pins where member_id = m.id; end if;
  if not found or ph is null or ph <> crypt(coalesce(p_pin, ''), ph) then
    insert into public_check_attempts (nip, sukses) values (nip_c, false);
    return jsonb_build_object('ok', false, 'error', 'NIP atau PIN salah');
  end if;
  insert into public_check_attempts (nip, sukses) values (nip_c, true);

  select max(tahun) into thn from fiscal_years where status = 'terbuka';
  return jsonb_build_object(
    'ok', true, 'nama', m.nama, 'tahun', thn,
    'modal', (select jsonb_build_object('modal_awal', c.modal_awal, 'simpanan_pokok', c.simpanan_pokok,
                'simpanan_wajib', c.simpanan_wajib, 'simpanan_sukarela', c.simpanan_sukarela,
                'tambahan_modal', c.tambahan_modal, 'pengambilan_modal', c.pengambilan_modal,
                'modal_berjalan', c.modal_sebelum_shu)
              from v_member_capital c where c.tahun = thn and c.member_id = m.id),
    'pinjaman', (select coalesce(jsonb_agg(jsonb_build_object('sisa_bulan', sisa_bulan,
                'angsuran_pokok', angsuran_pokok, 'jasa_bulanan', jasa_bulanan, 'sisa_pokok', sisa_pokok)), '[]'::jsonb)
                from v_loans where member_id = m.id and status = 'berjalan'),
    'bon', (select coalesce(jsonb_agg(jsonb_build_object('nominal', nominal,
                'jatuh_tempo', tanggal_jatuh_tempo, 'status', status)), '[]'::jsonb)
            from v_bons where member_id = m.id and status in ('aktif','jatuh_tempo')));
end $$;

create or replace function rpc_set_member_pin(p_member uuid, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara yang dapat mengatur PIN'; end if;
  if p_pin !~ '^[0-9]{6}$' then raise exception 'PIN harus 6 digit angka'; end if;
  insert into member_pins (member_id, pin_hash) values (p_member, crypt(p_pin, gen_salt('bf')))
  on conflict (member_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
end $$;

-- ---------------------------------------------------------------------
-- TRANSAKSI (Bendahara)
-- ---------------------------------------------------------------------
create or replace function rpc_create_loan(p_member uuid, p_pokok numeric, p_tenor int,
                                           p_tanggal date, p_catatan text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare mx int; sid bigint; j numeric; v_id uuid;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  select tenor_maks_bulan into mx from app_settings;
  if p_pokok <= 0 or p_tenor < 1 or p_tenor > mx then raise exception 'Pokok/tenor tidak valid (maks % bulan)', mx; end if;
  if not exists (select 1 from members where id = p_member and status = 'aktif') then
    raise exception 'Anggota tidak aktif';
  end if;
  select id into sid from jasa_schemes where is_active;
  j := fn_calc_jasa_bulanan(p_pokok, sid);
  insert into loans (member_id, sumber, tanggal_mulai, pokok, tenor_bulan, angsuran_pokok,
                     jasa_bulanan, jasa_scheme_id, catatan)
  values (p_member, 'baru', p_tanggal, p_pokok, p_tenor, round(p_pokok / p_tenor), j, sid, p_catatan)
  returning id into v_id;
  return v_id;
end $$;

-- Konversi bon jatuh tempo -> pinjaman reguler (tenor diisi manual oleh Bendahara)
create or replace function rpc_convert_bon(p_bon uuid, p_tenor int, p_tanggal_mulai date)
returns uuid language plpgsql security definer set search_path = public as $$
declare b v_bons%rowtype; mx int; sid bigint; j numeric; v_id uuid;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  select * into b from v_bons where id = p_bon;
  if not found then raise exception 'Bon tidak ditemukan'; end if;
  if b.status <> 'jatuh_tempo' then raise exception 'Hanya bon berstatus jatuh tempo yang dapat dikonversi'; end if;
  select tenor_maks_bulan into mx from app_settings;
  if p_tenor < 1 or p_tenor > mx then raise exception 'Tenor tidak valid (maks % bulan)', mx; end if;
  select id into sid from jasa_schemes where is_active;
  j := fn_calc_jasa_bulanan(b.nominal, sid);
  insert into loans (member_id, sumber, bon_id, tanggal_mulai, pokok, tenor_bulan, angsuran_pokok,
                     jasa_bulanan, jasa_scheme_id, catatan)
  values (b.member_id, 'konversi_bon', b.id, p_tanggal_mulai, b.nominal, p_tenor,
          round(b.nominal / p_tenor), j, sid, 'Konversi dari bon')
  returning id into v_id;
  return v_id;
end $$;

create or replace function rpc_preview_pelunasan(p_loan uuid, p_kali numeric default null)
returns table (sisa_pokok numeric, bulan_terbayar int, tenor int, persen_terbayar numeric,
               kali_default numeric, kali_dipakai numeric, jasa_bulanan numeric,
               pinalti numeric, total_bayar numeric)
language plpgsql stable security definer set search_path = public as $$
declare l v_loans%rowtype; st app_settings%rowtype; pct numeric; kd numeric; kp numeric;
begin
  select * into l from v_loans where id = p_loan;
  if not found then raise exception 'Pinjaman tidak ditemukan'; end if;
  select * into st from app_settings;
  pct := round(l.bulan_terbayar::numeric / l.tenor_bulan * 100, 2);
  kd  := case when pct < st.pinalti_batas_persen then st.pinalti_kali_di_bawah_batas
              else st.pinalti_kali_di_atas_batas end;
  kp  := coalesce(p_kali, kd);
  return query select l.sisa_pokok::numeric, l.bulan_terbayar, l.tenor_bulan::int, pct, kd, kp,
                      l.jasa_bulanan::numeric, round(kp * l.jasa_bulanan),
                      l.sisa_pokok + round(kp * l.jasa_bulanan);
end $$;

-- Pelunasan dipercepat: pinalti = Nx jasa bulanan (default dari settings, bisa diubah Bendahara)
-- atau nominal manual (override). Pinalti masuk pos "Bagi Hasil Pelunasan Pinjaman".
create or replace function rpc_pelunasan_pinjaman(p_loan uuid, p_tanggal date,
    p_kali numeric default null, p_pinalti_nominal numeric default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare pv record; pin numeric; v_id uuid;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  select * into pv from rpc_preview_pelunasan(p_loan, p_kali);
  if pv.sisa_pokok <= 0 then raise exception 'Pinjaman sudah lunas'; end if;
  pin := coalesce(p_pinalti_nominal, pv.pinalti);
  insert into loan_payments (loan_id, tanggal, jenis, pokok_dibayar, jasa_dibayar, pinalti_jasa,
                             pinalti_kali, pinalti_manual)
  values (p_loan, p_tanggal, 'pelunasan', pv.sisa_pokok, 0, pin,
          case when p_pinalti_nominal is null then pv.kali_dipakai end, p_pinalti_nominal is not null)
  returning id into v_id;
  return v_id;
end $$;

-- Anggota keluar: kembalikan seluruh modal (pokok+wajib+sukarela+tambahan, sampai tanggal keluar)
create or replace function rpc_process_member_exit(p_member uuid, p_tanggal date, p_catatan text default null)
returns numeric language plpgsql security definer set search_path = public as $$
declare m members%rowtype; thn int; c v_member_capital%rowtype;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  select * into m from members where id = p_member and status = 'aktif';
  if not found then raise exception 'Anggota tidak ditemukan / sudah keluar'; end if;
  if exists (select 1 from v_loans where member_id = p_member and status = 'berjalan')
     or exists (select 1 from v_bons where member_id = p_member and status in ('aktif','jatuh_tempo')) then
    raise exception 'Anggota masih memiliki pinjaman/bon aktif';
  end if;
  thn := extract(year from p_tanggal);
  select * into c from v_member_capital where tahun = thn and member_id = p_member;
  if not found or c.modal_sebelum_shu <= 0 then raise exception 'Tidak ada modal untuk dikembalikan'; end if;

  insert into capital_transactions (member_id, jenis, tanggal, nominal, catatan)
  values (p_member, 'pengembalian_anggota_keluar', p_tanggal, c.modal_sebelum_shu, 'Pengembalian modal anggota keluar');
  insert into member_exits (member_id, tanggal_keluar, modal_dikembalikan, rincian, catatan)
  values (p_member, p_tanggal, c.modal_sebelum_shu, to_jsonb(c), p_catatan);
  update members set status = 'keluar', tanggal_keluar = p_tanggal where id = p_member;
  return c.modal_sebelum_shu;
end $$;

-- Kunci Data Awal: validasi Aktiva = Pasiva, buka tahun buku pertama, kunci permanen
create or replace function rpc_lock_initial_setup() returns void
language plpgsql security definer set search_path = public as $$
declare s initial_setup%rowtype; aktiva numeric; pasiva numeric;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  select * into s from initial_setup;
  if not found then raise exception 'Isi data awal terlebih dahulu'; end if;
  if s.is_locked then raise exception 'Data awal sudah dikunci'; end if;

  aktiva := s.kas_tunai_awal
          + coalesce((select sum(nominal) from bons  where is_migrasi), 0)
          + coalesce((select sum(pokok)   from loans where sumber = 'migrasi'), 0);
  pasiva := coalesce((select sum(modal_awal) from member_opening_capital
                       where tahun = s.tahun_mulai and sumber = 'migrasi'), 0) + s.dana_sosial_awal;
  if aktiva <> pasiva then
    raise exception 'Neraca awal tidak seimbang: Aktiva % <> Pasiva % (selisih %)', aktiva, pasiva, aktiva - pasiva;
  end if;

  insert into fiscal_years (tahun, kas_awal) values (s.tahun_mulai, s.kas_tunai_awal);
  insert into social_fund_entries (tanggal, jenis, masuk, keterangan)
  values (make_date(s.tahun_mulai, 1, 1), 'saldo_awal', s.dana_sosial_awal, 'Saldo awal dana sosial');
  update initial_setup set is_locked = true, locked_at = now(), locked_by = auth.uid();
end $$;

-- ---------------------------------------------------------------------
-- RINGKASAN (halaman ringkasan Pengurus & Bendahara)
-- Satu panggilan mengembalikan seluruh data halaman. Tahun terbuka = posisi berjalan (real-time);
-- tahun ditutup = diambil dari snapshot. Neraca berjalan:
--   Aktiva = Kas + Piutang Bon + Piutang Pinjaman
--   Pasiva = Modal Anggota + Dana Sosial + Laba Berjalan + Jasa Bon (belum dibagi)
-- ---------------------------------------------------------------------
create or replace function rpc_ringkasan(p_tahun smallint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  f fiscal_years%rowtype;
  kas numeric; pbon numeric; ppin numeric; modal numeric; sosial numeric;
  p_jasa numeric; p_pel numeric; p_bank numeric; p_lain numeric; peng numeric; jbon numeric;
  laba numeric; aktiva numeric; pasiva numeric;
  n_aktif int; tagihan numeric; wajib_nom numeric; bln int; bln_lalu int;
  belum_wajib jsonb; n_belum int := 0; alerts text[] := '{}';
  bon_jt_n int; bon_jt_nom numeric;
begin
  if not is_staff() then raise exception 'Tidak berwenang'; end if;

  select * into f from fiscal_years
   where tahun = coalesce(p_tahun, (select max(tahun) from fiscal_years where status = 'terbuka'));
  if not found then return jsonb_build_object('ada_tahun_buku', false); end if;

  if f.status = 'ditutup' then
    return (select jsonb_build_object('ada_tahun_buku', true, 'tahun', f.tahun, 'status', 'ditutup',
              'neraca', neraca, 'rugi_laba', rugi_laba, 'shu', shu, 'dana_sosial', dana_sosial,
              'shu_bersih', shu_bersih, 'kas_akhir', kas_akhir)
            from closing_snapshots where tahun = f.tahun);
  end if;

  kas   := (select kas_akhir from v_kas_saldo where tahun = f.tahun);
  pbon  := coalesce((select sum(piutang) from v_bons), 0);
  ppin  := coalesce((select sum(sisa_pokok) from v_loans where status = 'berjalan'), 0);
  modal := coalesce((select sum(modal_sebelum_shu) from v_member_capital where tahun = f.tahun), 0);
  sosial := coalesce((select sum(masuk - keluar) from social_fund_entries), 0);
  p_jasa := coalesce((select sum(jasa_dibayar) from loan_payments where tahun = f.tahun), 0);
  p_pel  := coalesce((select sum(pinalti_jasa) from loan_payments where tahun = f.tahun), 0);
  p_bank := coalesce((select sum(nominal) from other_incomes where tahun = f.tahun and kategori = 'bagi_hasil_bank'), 0);
  p_lain := coalesce((select sum(nominal) from other_incomes where tahun = f.tahun and kategori = 'lainnya'), 0);
  peng   := coalesce((select sum(nominal) from expenses where tahun = f.tahun), 0);
  jbon   := coalesce((select sum(jasa_dibayar) from bon_settlements where tahun = f.tahun), 0);
  laba   := p_jasa + p_pel + p_bank + p_lain - peng;
  aktiva := kas + pbon + ppin;
  pasiva := modal + sosial + laba + jbon;

  select count(*) into n_aktif from members where status = 'aktif';
  select coalesce(sum(angsuran_pokok + jasa_bulanan), 0) into tagihan from v_loans where status = 'berjalan' and sisa_bulan > 0;
  select nominal into wajib_nom from simpanan_wajib_rates where berlaku_mulai <= current_date order by berlaku_mulai desc limit 1;
  select count(*), coalesce(sum(nominal), 0) into bon_jt_n, bon_jt_nom from v_bons where status = 'jatuh_tempo';

  -- Anggota yang belum setor wajib bulan lalu (hanya jika tahun berjalan & bukan bulan libur)
  if f.tahun = extract(year from current_date) and extract(month from current_date) > 1 then
    bln := extract(month from current_date)::int;
    bln_lalu := bln - 1;
    if bln_lalu is distinct from f.bulan_libur then
      select count(*), coalesce(jsonb_agg(x.nama order by x.nama) filter (where x.rn <= 10), '[]'::jsonb)
        into n_belum, belum_wajib
      from (select m.nama, row_number() over (order by m.nama) rn from members m
             where m.status = 'aktif' and m.tanggal_bergabung <= make_date(f.tahun, bln_lalu, 28)
               and not exists (select 1 from capital_transactions c where c.member_id = m.id
                                and c.tahun = f.tahun and c.jenis = 'simpanan_wajib' and c.periode_bulan = bln_lalu)) x;
    end if;
  end if;

  -- Peringatan otomatis
  if not exists (select 1 from jasa_schemes where is_active) then alerts := alerts || 'Skema jasa pinjaman belum diaktifkan (Super Admin)'; end if;
  if f.bulan_libur is null then alerts := alerts || 'Bulan libur (tanpa potongan) tahun ini belum ditetapkan'; end if;
  if bon_jt_n > 0 then alerts := alerts || format('%s bon jatuh tempo menunggu verifikasi/konversi', bon_jt_n); end if;
  if n_belum > 0 then alerts := alerts || format('%s anggota belum setor simpanan wajib bulan lalu', n_belum); end if;
  if aktiva <> pasiva then alerts := alerts || format('Neraca berjalan tidak seimbang (selisih Rp%s) - periksa transaksi', aktiva - pasiva); end if;

  return jsonb_build_object(
    'ada_tahun_buku', true, 'tahun', f.tahun, 'status', 'terbuka', 'bulan_libur', f.bulan_libur,
    'peringatan', to_jsonb(alerts),
    'neraca', jsonb_build_object(
      'aktiva', jsonb_build_object('kas', kas, 'piutang_bon', pbon, 'piutang_pinjaman', ppin, 'total', aktiva),
      'pasiva', jsonb_build_object('modal_anggota', modal, 'dana_sosial', sosial, 'laba_berjalan', laba,
                                    'jasa_bon_belum_dibagi', jbon, 'total', pasiva),
      'selisih', aktiva - pasiva),
    'laba_rugi', jsonb_build_object('bagi_hasil_pinjaman', p_jasa, 'bagi_hasil_pelunasan', p_pel,
      'bagi_hasil_bank', p_bank, 'pendapatan_lain', p_lain, 'total_pendapatan', p_jasa + p_pel + p_bank + p_lain,
      'total_pengeluaran', peng, 'laba_berjalan', laba, 'jasa_bon_di_luar_shu', jbon),
    'pengeluaran_per_kategori', (select coalesce(jsonb_agg(jsonb_build_object('kategori', k.nama, 'total', k.tot) order by k.tot desc), '[]'::jsonb)
      from (select c.nama, sum(e.nominal) tot from expenses e join expense_categories c on c.id = e.category_id
             where e.tahun = f.tahun group by c.nama) k),
    'anggota', jsonb_build_object('aktif', n_aktif,
      'baru_tahun_ini', (select count(*) from members where extract(year from tanggal_bergabung) = f.tahun),
      'keluar_tahun_ini', (select count(*) from member_exits where tahun = f.tahun),
      'peminjam_aktif', (select count(distinct member_id) from v_loans where status = 'berjalan')),
    'modal', jsonb_build_object('total', modal,
      'rata_rata_per_anggota', case when n_aktif > 0 then round(modal / n_aktif) else 0 end,
      'rasio_piutang_terhadap_modal_persen', case when modal > 0 then round((pbon + ppin) / modal * 100, 1) else 0 end,
      'rasio_kas_terhadap_modal_persen', case when modal > 0 then round(kas / modal * 100, 1) else 0 end),
    'pinjaman', jsonb_build_object(
      'jumlah_berjalan', (select count(*) from v_loans where status = 'berjalan'),
      'total_piutang', ppin,
      'hampir_lunas_3_bulan', (select count(*) from v_loans where status = 'berjalan' and sisa_bulan <= 3),
      'tagihan_bulanan_pokok_jasa', tagihan,
      'estimasi_wajib_bulanan', coalesce(wajib_nom, 0) * n_aktif),
    'bon', jsonb_build_object(
      'aktif_jumlah', (select count(*) from v_bons where status = 'aktif'),
      'aktif_nominal', (select coalesce(sum(nominal), 0) from v_bons where status = 'aktif'),
      'jatuh_tempo_jumlah', bon_jt_n, 'jatuh_tempo_nominal', bon_jt_nom,
      'daftar_jatuh_tempo', (select coalesce(jsonb_agg(jsonb_build_object('nama', nama, 'nominal', nominal,
          'jatuh_tempo', tanggal_jatuh_tempo, 'hari_terlambat', current_date - tanggal_jatuh_tempo)
          order by tanggal_jatuh_tempo), '[]'::jsonb)
        from (select * from v_bons where status = 'jatuh_tempo' order by tanggal_jatuh_tempo limit 10) b)),
    'dana_sosial', jsonb_build_object('saldo', sosial,
      'santunan_tahun_ini_jumlah', (select count(*) from social_fund_entries where tahun = f.tahun and jenis = 'penggunaan'),
      'santunan_tahun_ini_nominal', (select coalesce(sum(keluar), 0) from social_fund_entries where tahun = f.tahun and jenis = 'penggunaan')),
    'belum_setor_wajib_bulan_lalu', jsonb_build_object('bulan', bln_lalu, 'jumlah', n_belum, 'contoh_nama', coalesce(belum_wajib, '[]'::jsonb)),
    'bulanan', (select jsonb_agg(jsonb_build_object('bulan', g, 'libur', coalesce(g = f.bulan_libur, false),
          'wajib', coalesce(w.n, 0), 'angsuran_pokok', coalesce(a.p, 0), 'angsuran_jasa', coalesce(a.j, 0)) order by g)
        from generate_series(1, 12) g
        left join (select periode_bulan b, sum(nominal) n from capital_transactions
                    where tahun = f.tahun and jenis = 'simpanan_wajib' group by 1) w on w.b = g
        left join (select periode_bulan b, sum(pokok_dibayar) p, sum(jasa_dibayar) j from loan_payments
                    where tahun = f.tahun and jenis = 'angsuran' group by 1) a on a.b = g),
    'pengaturan_aktif', jsonb_build_object('skema_jasa_aktif', (select nama from jasa_schemes where is_active),
      'mode_jasa', (select mode::text from jasa_schemes where is_active),
      'pinalti_batas_persen', (select pinalti_batas_persen from app_settings),
      'pinalti_kali_di_bawah_batas', (select pinalti_kali_di_bawah_batas from app_settings),
      'pinalti_kali_di_atas_batas', (select pinalti_kali_di_atas_batas from app_settings)));
end $$;

-- ---------------------------------------------------------------------
-- RLS
-- Super Admin : kelola pengaturan & pengguna, lihat semua
-- Bendahara   : baca pengaturan, tulis seluruh transaksi
-- Ketua       : baca saja (dashboard, laporan, PDF)
-- Anonim      : tidak ada akses tabel; hanya RPC kalkulator & cek saldo
-- ---------------------------------------------------------------------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Transaksi & master: staf baca, Bendahara tulis
do $$ declare t text; begin
  foreach t in array array['members','initial_setup','member_opening_capital','bons','bon_settlements',
    'loans','loan_payments','capital_transactions','member_exits','expense_categories','expenses',
    'other_incomes','social_fund_entries'] loop
    execute format('create policy %I on %I for select to authenticated using (is_staff())', t || '_sel', t);
    execute format('create policy %I on %I for all to authenticated using (is_bendahara()) with check (is_bendahara())', t || '_w', t);
  end loop;
end $$;

-- Pengaturan: staf baca, Super Admin tulis
do $$ declare t text; begin
  foreach t in array array['koperasi_profile','pengurus_signatories','app_settings',
    'simpanan_wajib_rates','jasa_schemes','jasa_scheme_ranges'] loop
    execute format('create policy %I on %I for select to authenticated using (is_staff())', t || '_sel', t);
    execute format('create policy %I on %I for all to authenticated using (is_super_admin()) with check (is_super_admin())', t || '_w', t);
  end loop;
end $$;

-- Hanya-baca dari klien (ditulis oleh fungsi security definer)
do $$ declare t text; begin
  foreach t in array array['shu_payouts','closing_snapshots','closing_member_snapshots','fiscal_years'] loop
    execute format('create policy %I on %I for select to authenticated using (is_staff())', t || '_sel', t);
  end loop;
end $$;
-- Bulan libur: Super Admin & Bendahara. Hak UPDATE dibatasi ke kolom bulan_libur saja (lihat GRANT di bawah).
create policy fiscal_years_upd on fiscal_years for update to authenticated
  using (is_super_admin() or is_bendahara()) with check (is_super_admin() or is_bendahara());

create policy profiles_self on profiles for select to authenticated using (id = auth.uid() or is_super_admin());
create policy profiles_admin on profiles for all to authenticated using (is_super_admin()) with check (is_super_admin());
create policy audit_sel on audit_log for select to authenticated using (is_super_admin());
-- member_pins & public_check_attempts: RLS aktif tanpa policy = hanya fungsi security definer

-- ---------------------------------------------------------------------
-- GRANT
-- ---------------------------------------------------------------------
-- Hak tabel dasar dibuat eksplisit (tidak bergantung pada default privileges Supabase).
-- Keamanan sebenarnya ada di RLS; grant ini hanya membuka pintu ke lapisan RLS.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;

revoke all on all tables in schema public from anon;
revoke all on member_pins, public_check_attempts from authenticated;      -- hanya via fungsi security definer
revoke insert, update, delete on audit_log, closing_snapshots, closing_member_snapshots, shu_payouts from authenticated;
revoke update on fiscal_years from authenticated;
grant update (bulan_libur) on fiscal_years to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function rpc_simulasi_pinjaman(numeric, int), rpc_cek_saldo(text, text) to anon;
