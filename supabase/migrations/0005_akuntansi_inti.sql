-- =====================================================================
-- 0005_akuntansi_inti.sql  (Bagian 5A)
-- Hasil kajian terhadap Transaksi_Harian_2024.xlsx:
--  1. Pinalti pelunasan: dua dasar hitung (default 5% x sisa pokok bila angsuran < 50% tenor)
--  2. Bon dapat dibayar sebagian (bon_payments menggantikan bon_settlements)
--  3. Tagihan setoran anggota baru (member_dues) otomatis, sampai dibayar
--  4. Hutang SHU: SHU dibayar tahun berikutnya -> kas berkurang saat dibayar, bukan 31 Des
--  5. Perbarui/perbesar pinjaman (refinance) atomik dengan pratinjau
--  6. rpc_ringkasan (posisi, pendapatan berjalan & tahunan) dan rpc_cek_saldo diperkaya
-- Jalankan SETELAH 0001-0004.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PINALTI PELUNASAN
-- ---------------------------------------------------------------------
alter table app_settings
  add column pinalti_dasar text not null default 'persen_sisa_pokok'
    check (pinalti_dasar in ('persen_sisa_pokok', 'kali_jasa')),
  add column pinalti_persen_di_bawah_batas numeric(5,2) not null default 5 check (pinalti_persen_di_bawah_batas >= 0),
  add column pinalti_persen_di_atas_batas  numeric(5,2) not null default 0 check (pinalti_persen_di_atas_batas >= 0);

alter table loan_payments add column pinalti_satuan text;   -- '%' atau '×' saat dicatat

drop function if exists rpc_preview_pelunasan(uuid, numeric);
drop function if exists rpc_pelunasan_pinjaman(uuid, date, numeric, numeric);

create or replace function fn_calc_pinalti(p_loan uuid, p_nilai numeric default null)
returns table (dasar text, satuan text, nilai_default numeric, nilai_dipakai numeric, pinalti numeric,
               persen_terbayar numeric, sisa_pokok numeric, bulan_terbayar int, tenor int, jasa_bulanan numeric)
language plpgsql stable security definer set search_path = public as $$
declare l v_loans%rowtype; st app_settings%rowtype; pct numeric; nd numeric; nv numeric; pn numeric;
begin
  select * into l from v_loans where id = p_loan;
  if not found then raise exception 'Pinjaman tidak ditemukan'; end if;
  select * into st from app_settings;
  pct := round(l.bulan_terbayar::numeric / l.tenor_bulan * 100, 2);
  if st.pinalti_dasar = 'persen_sisa_pokok' then
    nd := case when pct < st.pinalti_batas_persen then st.pinalti_persen_di_bawah_batas else st.pinalti_persen_di_atas_batas end;
    nv := coalesce(p_nilai, nd);
    pn := round(l.sisa_pokok * nv / 100);
  else
    nd := case when pct < st.pinalti_batas_persen then st.pinalti_kali_di_bawah_batas else st.pinalti_kali_di_atas_batas end;
    nv := coalesce(p_nilai, nd);
    pn := round(nv * l.jasa_bulanan);
  end if;
  return query select st.pinalti_dasar,
    case when st.pinalti_dasar = 'persen_sisa_pokok' then '%' else '×' end,
    nd, nv, pn, pct, l.sisa_pokok::numeric, l.bulan_terbayar, l.tenor_bulan::int, l.jasa_bulanan::numeric;
end $$;

create or replace function rpc_preview_pelunasan(p_loan uuid, p_nilai numeric default null)
returns table (dasar text, satuan text, nilai_default numeric, nilai_dipakai numeric, pinalti numeric,
               persen_terbayar numeric, sisa_pokok numeric, bulan_terbayar int, tenor int, jasa_bulanan numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Tidak berwenang'; end if;
  return query select * from fn_calc_pinalti(p_loan, p_nilai);
end $$;

create or replace function rpc_pelunasan_pinjaman(p_loan uuid, p_tanggal date,
    p_nilai numeric default null, p_pinalti_nominal numeric default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare pv record; pin numeric; v_id uuid;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  select * into pv from fn_calc_pinalti(p_loan, p_nilai);
  if pv.sisa_pokok <= 0 then raise exception 'Pinjaman sudah lunas'; end if;
  pin := coalesce(p_pinalti_nominal, pv.pinalti);
  insert into loan_payments (loan_id, tanggal, jenis, pokok_dibayar, jasa_dibayar, pinalti_jasa,
                             pinalti_kali, pinalti_satuan, pinalti_manual)
  values (p_loan, p_tanggal, 'pelunasan', pv.sisa_pokok, 0, pin,
          case when p_pinalti_nominal is null then pv.nilai_dipakai end,
          case when p_pinalti_nominal is null then pv.satuan end,
          p_pinalti_nominal is not null)
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 2. BON DAPAT DICICIL  (bon_settlements -> bon_payments)
-- ---------------------------------------------------------------------
create table bon_payments (
  id            uuid primary key default gen_random_uuid(),
  bon_id        uuid not null references bons(id),
  tanggal       date not null,
  tahun         smallint not null,
  pokok_dibayar rupiah not null check (pokok_dibayar >= 0),
  jasa_dibayar  rupiah not null default 0 check (jasa_dibayar >= 0),   -- jasa bon (di luar SHU)
  catatan       text,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid(),
  check (pokok_dibayar + jasa_dibayar > 0)
);
create index idx_bonpay_bon on bon_payments (bon_id);

insert into bon_payments (bon_id, tanggal, tahun, pokok_dibayar, jasa_dibayar, created_at, created_by)
select s.bon_id, s.tanggal_lunas, s.tahun, b.nominal, s.jasa_dibayar, s.created_at, s.created_by
from bon_settlements s join bons b on b.id = s.bon_id;

drop view if exists v_kas_saldo;
drop view if exists v_kas_ledger;
drop view if exists v_bons;
drop table bon_settlements;
drop function if exists fn_check_bon_settlement();

create view v_bons with (security_invoker = true) as
select b.*, m.nip, m.nama,
  coalesce(p.pokok_terbayar, 0) as pokok_terbayar,
  coalesce(p.jasa_terbayar, 0)  as jasa_dibayar,
  b.nominal - coalesce(p.pokok_terbayar, 0) as sisa,
  p.tanggal_terakhir,
  l.id as loan_id,
  case when l.id is not null then 'dikonversi'
       when b.nominal - coalesce(p.pokok_terbayar, 0) <= 0 then 'lunas'
       when b.tanggal_jatuh_tempo < current_date then 'jatuh_tempo'
       else 'aktif' end as status,
  case when l.id is null and b.nominal - coalesce(p.pokok_terbayar, 0) > 0
       then b.nominal - coalesce(p.pokok_terbayar, 0) else 0 end as piutang
from bons b
join members m on m.id = b.member_id
left join (select bon_id, sum(pokok_dibayar) as pokok_terbayar, sum(jasa_dibayar) as jasa_terbayar,
                  max(tanggal) as tanggal_terakhir
           from bon_payments group by bon_id) p on p.bon_id = b.id
left join loans l on l.bon_id = b.id;

-- Jasa bon bawaan: dikenakan sekali, hanya jika pembayaran melewati jatuh tempo
create or replace function fn_default_jasa_bon(p_bon uuid, p_tanggal date) returns numeric
language sql stable security definer set search_path = public as $$
  select case when p_tanggal > b.tanggal_jatuh_tempo
               and coalesce((select sum(jasa_dibayar) from bon_payments where bon_id = b.id), 0) = 0
              then b.biaya_jasa else 0 end
  from bons b where b.id = p_bon
$$;

create or replace function fn_check_bon_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare b bons%rowtype; paid numeric;
begin
  select * into b from bons where id = new.bon_id;
  if exists (select 1 from loans where bon_id = new.bon_id) then raise exception 'Bon sudah dikonversi menjadi pinjaman'; end if;
  if new.tanggal < b.tanggal_pinjam then raise exception 'Tanggal pembayaran sebelum tanggal pinjam'; end if;
  select coalesce(sum(pokok_dibayar), 0) into paid from bon_payments where bon_id = new.bon_id and id <> new.id;
  if paid + new.pokok_dibayar > b.nominal then raise exception 'Pembayaran melebihi sisa bon'; end if;
  return new;
end $$;

create trigger a_guard_period before insert or update or delete on bon_payments
  for each row execute function fn_guard_period('tanggal');
create trigger b_check before insert or update on bon_payments
  for each row execute function fn_check_bon_payment();
create trigger zz_audit after insert or update or delete on bon_payments
  for each row execute function fn_audit();

-- Pembayaran SHU terjadi di tahun berikutnya: kas berkurang saat tanggal_dibayar, bukan saat hak timbul
alter table shu_payouts add column tanggal_dibayar date;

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
  select tanggal, tahun, 'pembayaran_bon', pokok_dibayar + jasa_dibayar, 0 from bon_payments
union all
  select tanggal, tahun, 'angsuran_pinjaman', pokok_dibayar + jasa_dibayar + pinalti_jasa, 0 from loan_payments
union all
  select tanggal, tahun, 'pendapatan_lain', nominal, 0 from other_incomes
union all
  select tanggal, tahun, 'pengeluaran', 0, nominal from expenses
union all
  select tanggal, tahun, 'santunan_sosial', 0, keluar from social_fund_entries where jenis = 'penggunaan'
union all
  select tanggal_dibayar, extract(year from tanggal_dibayar)::smallint, 'pembayaran_shu', 0, nominal
  from shu_payouts where tanggal_dibayar is not null;

create view v_kas_saldo with (security_invoker = true) as
select f.tahun, f.kas_awal,
  coalesce(sum(k.masuk), 0) as total_masuk, coalesce(sum(k.keluar), 0) as total_keluar,
  f.kas_awal + coalesce(sum(k.masuk), 0) - coalesce(sum(k.keluar), 0) as kas_akhir
from fiscal_years f left join v_kas_ledger k on k.tahun = f.tahun
group by f.tahun, f.kas_awal;

alter table bon_payments enable row level security;
create policy bon_payments_sel on bon_payments for select to authenticated using (is_staff());
create policy bon_payments_w on bon_payments for all to authenticated using (is_bendahara()) with check (is_bendahara());

-- Konversi bon jatuh tempo -> pinjaman (yang dikonversi = SISA bon setelah cicilan)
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
  j := fn_calc_jasa_bulanan(b.sisa, sid);
  insert into loans (member_id, sumber, bon_id, tanggal_mulai, pokok, tenor_bulan, angsuran_pokok,
                     jasa_bulanan, jasa_scheme_id, catatan)
  values (b.member_id, 'konversi_bon', b.id, p_tanggal_mulai, b.sisa, p_tenor,
          round(b.sisa / p_tenor), j, sid, 'Konversi dari bon')
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 3. TAGIHAN SETORAN ANGGOTA BARU (piutang setoran, otomatis)
-- Modal baru diakui saat disetor; tagihan = catatan piutang, bukan bagian Aktiva/Modal.
-- Lunas = ada setoran yang cocok di capital_transactions.
-- ---------------------------------------------------------------------
create table member_dues (
  id            uuid primary key default gen_random_uuid(),
  member_id     uuid not null references members(id) on delete cascade,
  tahun         smallint not null,
  jenis         capital_type not null check (jenis in ('simpanan_pokok', 'simpanan_wajib')),
  periode_bulan smallint check (periode_bulan between 1 and 12),
  nominal       rupiah not null check (nominal > 0),
  created_at    timestamptz not null default now(),
  check ((jenis = 'simpanan_wajib') = (periode_bulan is not null))
);
create unique index uq_member_dues on member_dues (member_id, jenis, tahun, coalesce(periode_bulan, 0));

create view v_member_dues with (security_invoker = true) as
select d.id, d.member_id, m.nip, m.nama, d.tahun, d.jenis, d.periode_bulan, d.nominal,
  exists (select 1 from capital_transactions c
           where c.member_id = d.member_id and c.jenis = d.jenis
             and (d.jenis = 'simpanan_pokok' or (c.tahun = d.tahun and c.periode_bulan = d.periode_bulan))) as lunas
from member_dues d join members m on m.id = d.member_id
where m.status = 'aktif';

-- Anggota baru setelah data awal dikunci: tagihan pokok + wajib mundur dari Januari s.d. bulan bergabung
create or replace function fn_create_member_dues() returns trigger
language plpgsql security definer set search_path = public as $$
declare st fiscal_status; libur smallint; y int; mth int; v_pokok numeric; v_nom numeric;
begin
  if not coalesce((select is_locked from initial_setup), false) then return new; end if;
  y := extract(year from new.tanggal_bergabung);
  select status, bulan_libur into st, libur from fiscal_years where tahun = y;
  if st is distinct from 'terbuka' then return new; end if;

  select simpanan_pokok_nominal into v_pokok from app_settings;
  if v_pokok > 0 then
    insert into member_dues (member_id, tahun, jenis, nominal) values (new.id, y, 'simpanan_pokok', v_pokok);
  end if;
  for mth in 1..extract(month from new.tanggal_bergabung)::int loop
    continue when mth = libur;
    select r.nominal into v_nom from simpanan_wajib_rates r
     where r.berlaku_mulai <= make_date(y, mth, 1) order by r.berlaku_mulai desc limit 1;
    if v_nom > 0 then
      insert into member_dues (member_id, tahun, jenis, periode_bulan, nominal) values (new.id, y, 'simpanan_wajib', mth, v_nom);
    end if;
  end loop;
  return new;
end $$;
create trigger zz_dues after insert on members for each row execute function fn_create_member_dues();

alter table member_dues enable row level security;
create policy member_dues_sel on member_dues for select to authenticated using (is_staff());
create policy member_dues_del on member_dues for delete to authenticated using (is_bendahara());   -- membebaskan tagihan
create trigger zz_audit after insert or update or delete on member_dues for each row execute function fn_audit();
grant select, insert, update, delete on bon_payments, member_dues to authenticated;

-- ---------------------------------------------------------------------
-- 5. PERBARUI / PERBESAR PINJAMAN (refinance)
-- Menutup pinjaman lama (+pinalti), melunasi bon aktif, lalu membuat pinjaman baru; semua tercatat
-- sebagai transaksi terpisah (jejak audit seperti buku kas). Dana diterima = pokok baru - kewajiban lama.
-- ---------------------------------------------------------------------
create or replace function fn_refinance_calc(p_member uuid, p_pokok_baru numeric, p_tanggal date, p_override numeric)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r record; pv record; arr jsonb := '[]'::jsonb;
  n_loans int := 0; sisa_t numeric := 0; pin_t numeric := 0; bon_t numeric := 0; jbon_t numeric := 0; wajib_t numeric;
begin
  for r in select id from v_loans where member_id = p_member and status = 'berjalan' order by tanggal_mulai loop
    select * into pv from fn_calc_pinalti(r.id);
    n_loans := n_loans + 1;
    sisa_t := sisa_t + pv.sisa_pokok;
    pin_t := pin_t + pv.pinalti;
    arr := arr || jsonb_build_object('loan_id', r.id, 'sisa_pokok', pv.sisa_pokok, 'pinalti', pv.pinalti,
             'persen_terbayar', pv.persen_terbayar, 'satuan', pv.satuan, 'nilai', pv.nilai_dipakai);
  end loop;
  if p_override is not null then
    if n_loans > 1 then raise exception 'Nominal pinalti manual hanya untuk satu pinjaman lama'; end if;
    pin_t := p_override;
  end if;
  for r in select id, sisa from v_bons where member_id = p_member and status in ('aktif', 'jatuh_tempo') loop
    bon_t := bon_t + r.sisa;
    jbon_t := jbon_t + coalesce(fn_default_jasa_bon(r.id, p_tanggal), 0);
  end loop;
  wajib_t := sisa_t + pin_t + bon_t + jbon_t;
  return jsonb_build_object('pinjaman_lama', arr, 'jumlah_pinjaman_lama', n_loans,
    'sisa_pokok_lama', sisa_t, 'pinalti', pin_t, 'bon_pokok', bon_t, 'bon_jasa', jbon_t,
    'kewajiban_total', wajib_t, 'pokok_baru', p_pokok_baru, 'dana_diterima', p_pokok_baru - wajib_t);
end $$;

create or replace function rpc_preview_refinance(p_member uuid, p_pokok_baru numeric, p_tanggal date, p_override numeric default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Tidak berwenang'; end if;
  return fn_refinance_calc(p_member, p_pokok_baru, p_tanggal, p_override);
end $$;

create or replace function rpc_refinance_loan(p_member uuid, p_pokok_baru numeric, p_tenor int, p_tanggal date,
                                              p_override numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare calc jsonb; r record; pv record; pin numeric; v_id uuid;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  calc := fn_refinance_calc(p_member, p_pokok_baru, p_tanggal, p_override);
  if (calc->>'jumlah_pinjaman_lama')::int = 0 and (calc->>'bon_pokok')::numeric = 0 then
    raise exception 'Anggota tidak memiliki pinjaman atau bon aktif. Gunakan menu Pinjaman baru.';
  end if;
  if (calc->>'dana_diterima')::numeric < 0 then
    raise exception 'Pokok pinjaman baru lebih kecil dari kewajiban lama (Rp %)', (calc->>'kewajiban_total');
  end if;

  for r in select id from v_loans where member_id = p_member and status = 'berjalan' loop
    select * into pv from fn_calc_pinalti(r.id);
    pin := coalesce(p_override, pv.pinalti);
    insert into loan_payments (loan_id, tanggal, jenis, pokok_dibayar, jasa_dibayar, pinalti_jasa,
                               pinalti_kali, pinalti_satuan, pinalti_manual, catatan)
    values (r.id, p_tanggal, 'pelunasan', pv.sisa_pokok, 0, pin,
            case when p_override is null then pv.nilai_dipakai end,
            case when p_override is null then pv.satuan end,
            p_override is not null, 'Ditutup dengan pinjaman baru');
  end loop;

  for r in select id, sisa from v_bons where member_id = p_member and status in ('aktif', 'jatuh_tempo') loop
    insert into bon_payments (bon_id, tanggal, pokok_dibayar, jasa_dibayar, catatan)
    values (r.id, p_tanggal, r.sisa, coalesce(fn_default_jasa_bon(r.id, p_tanggal), 0), 'Lunas dengan pinjaman baru');
  end loop;

  v_id := rpc_create_loan(p_member, p_pokok_baru, p_tenor, p_tanggal, 'Pinjaman baru (perbarui pinjaman)');
  return calc || jsonb_build_object('loan_id', v_id);
end $$;

-- ---------------------------------------------------------------------
-- 6a. CEK SALDO ANGGOTA (diperkaya: cicilan ke-x dari y, pokok, jasa, tagihan)
-- ---------------------------------------------------------------------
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
    'pinjaman', (select coalesce(jsonb_agg(jsonb_build_object(
                'sumber', sumber, 'tanggal_mulai', tanggal_mulai, 'pokok_awal', pokok, 'tenor', tenor_bulan,
                'bulan_terbayar', bulan_terbayar, 'cicilan_ke', least(bulan_terbayar + 1, tenor_bulan),
                'sisa_bulan', sisa_bulan, 'angsuran_pokok', angsuran_pokok, 'jasa_bulanan', jasa_bulanan,
                'angsuran_total', angsuran_pokok + jasa_bulanan, 'sisa_pokok', sisa_pokok,
                'sisa_jasa', sisa_bulan * jasa_bulanan, 'pokok_terbayar', pokok_terbayar, 'jasa_terbayar', jasa_terbayar)
                order by tanggal_mulai), '[]'::jsonb)
                from v_loans where member_id = m.id and status = 'berjalan'),
    'riwayat', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
                select lp.tanggal, lp.jenis, lp.periode_bulan, lp.pokok_dibayar, lp.jasa_dibayar, lp.pinalti_jasa
                from loan_payments lp join loans l on l.id = lp.loan_id
                where l.member_id = m.id order by lp.tanggal desc, lp.created_at desc limit 6) x),
    'bon', (select coalesce(jsonb_agg(jsonb_build_object('nominal', nominal, 'terbayar', pokok_terbayar, 'sisa', sisa,
                'jatuh_tempo', tanggal_jatuh_tempo, 'status', status, 'jasa_jika_terlambat', biaya_jasa)
                order by tanggal_jatuh_tempo), '[]'::jsonb)
            from v_bons where member_id = m.id and status in ('aktif', 'jatuh_tempo')),
    'tagihan', (select coalesce(jsonb_agg(jsonb_build_object('jenis', jenis, 'bulan', periode_bulan, 'tahun', tahun, 'nominal', nominal)
                order by tahun, periode_bulan nulls first), '[]'::jsonb)
            from v_member_dues where member_id = m.id and not lunas));
end $$;

-- ---------------------------------------------------------------------
-- 6b. RINGKASAN / HALAMAN DEPAN: posisi lengkap, pendapatan berjalan & per tahun
-- Neraca:  Aktiva = Kas + Piutang Bon (sisa) + Piutang Pinjaman (sisa pokok)
--          Pasiva = Modal Anggota + Dana Sosial + Hutang SHU + Laba Berjalan + Jasa Bon (belum dibagi)
-- ---------------------------------------------------------------------
create or replace function rpc_ringkasan(p_tahun smallint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  f fiscal_years%rowtype;
  kas numeric; pbon numeric; ppin numeric; sosial numeric; hutang_shu numeric;
  m_awal numeric; m_setor numeric; m_kurang numeric; modal numeric;
  p_jasa numeric; p_pel numeric; p_bank numeric; p_lain numeric; peng numeric; jbon numeric;
  laba numeric; aktiva numeric; pasiva numeric;
  n_aktif int; wajib_nom numeric; bln int; bln_lalu int;
  belum_wajib jsonb := '[]'::jsonb; n_belum int := 0; alerts text[] := '{}';
  bon_jt_n int; bon_jt_nom numeric; due_n int; due_nom numeric;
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

  kas    := (select kas_akhir from v_kas_saldo where tahun = f.tahun);
  pbon   := coalesce((select sum(piutang) from v_bons), 0);
  ppin   := coalesce((select sum(sisa_pokok) from v_loans where status = 'berjalan'), 0);
  sosial := coalesce((select sum(masuk - keluar) from social_fund_entries), 0);
  hutang_shu := coalesce((select sum(nominal) from shu_payouts where tanggal_dibayar is null), 0);

  select coalesce(sum(modal_awal), 0),
         coalesce(sum(simpanan_pokok + simpanan_wajib + simpanan_sukarela + tambahan_modal), 0),
         coalesce(sum(pengambilan_modal + modal_dikembalikan), 0),
         coalesce(sum(modal_sebelum_shu), 0)
    into m_awal, m_setor, m_kurang, modal
    from v_member_capital where tahun = f.tahun;

  p_jasa := coalesce((select sum(jasa_dibayar) from loan_payments where tahun = f.tahun), 0);
  p_pel  := coalesce((select sum(pinalti_jasa) from loan_payments where tahun = f.tahun), 0);
  p_bank := coalesce((select sum(nominal) from other_incomes where tahun = f.tahun and kategori = 'bagi_hasil_bank'), 0);
  p_lain := coalesce((select sum(nominal) from other_incomes where tahun = f.tahun and kategori = 'lainnya'), 0);
  peng   := coalesce((select sum(nominal) from expenses where tahun = f.tahun), 0);
  jbon   := coalesce((select sum(jasa_dibayar) from bon_payments where tahun = f.tahun), 0);
  laba   := p_jasa + p_pel + p_bank + p_lain - peng;
  aktiva := kas + pbon + ppin;
  pasiva := modal + sosial + hutang_shu + laba + jbon;

  select count(*) into n_aktif from members where status = 'aktif';
  select nominal into wajib_nom from simpanan_wajib_rates where berlaku_mulai <= current_date order by berlaku_mulai desc limit 1;
  select count(*), coalesce(sum(piutang), 0) into bon_jt_n, bon_jt_nom from v_bons where status = 'jatuh_tempo';
  select count(distinct member_id), coalesce(sum(nominal), 0) into due_n, due_nom from v_member_dues where not lunas;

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

  if not exists (select 1 from jasa_schemes where is_active) then alerts := alerts || 'Skema jasa pinjaman belum diaktifkan (Super Admin)'; end if;
  if f.bulan_libur is null then alerts := alerts || 'Bulan libur (tanpa potongan) tahun ini belum ditetapkan'; end if;
  if bon_jt_n > 0 then alerts := alerts || format('%s bon jatuh tempo menunggu verifikasi/konversi', bon_jt_n); end if;
  if due_n > 0 then alerts := alerts || format('%s anggota memiliki tagihan setoran yang belum dibayar', due_n); end if;
  if n_belum > 0 then alerts := alerts || format('%s anggota belum setor simpanan wajib bulan lalu', n_belum); end if;
  if aktiva <> pasiva then alerts := alerts || format('Neraca berjalan tidak seimbang (selisih Rp%s) - periksa transaksi', aktiva - pasiva); end if;

  return jsonb_build_object(
    'ada_tahun_buku', true, 'tahun', f.tahun, 'status', 'terbuka', 'bulan_libur', f.bulan_libur,
    'peringatan', to_jsonb(alerts),
    'neraca', jsonb_build_object(
      'kas_awal', f.kas_awal,
      'aktiva', jsonb_build_object('kas', kas, 'piutang_bon', pbon, 'piutang_pinjaman', ppin, 'total', aktiva),
      'pasiva', jsonb_build_object('modal_awal', m_awal, 'setoran_tahun_ini', m_setor, 'pengurangan_tahun_ini', m_kurang,
                'modal_anggota', modal, 'dana_sosial', sosial, 'hutang_shu', hutang_shu, 'laba_berjalan', laba,
                'jasa_bon_belum_dibagi', jbon, 'total', pasiva),
      'selisih', aktiva - pasiva),
    'laba_rugi', jsonb_build_object('bagi_hasil_pinjaman', p_jasa, 'bagi_hasil_pelunasan', p_pel,
      'bagi_hasil_bank', p_bank, 'pendapatan_lain', p_lain, 'total_pendapatan', p_jasa + p_pel + p_bank + p_lain,
      'total_pengeluaran', peng, 'laba_berjalan', laba, 'jasa_bon_di_luar_shu', jbon),
    'pendapatan_bulanan', (select jsonb_agg(jsonb_build_object('bulan', g, 'jasa_pinjaman', coalesce(a.j, 0), 'pinalti', coalesce(a.p, 0),
          'bank_lain', coalesce(o.n, 0), 'jasa_bon', coalesce(bb.n, 0)) order by g)
        from generate_series(1, 12) g
        left join (select extract(month from tanggal)::int mo, sum(jasa_dibayar) j, sum(pinalti_jasa) p from loan_payments where tahun = f.tahun group by 1) a on a.mo = g
        left join (select extract(month from tanggal)::int mo, sum(nominal) n from other_incomes where tahun = f.tahun group by 1) o on o.mo = g
        left join (select extract(month from tanggal)::int mo, sum(jasa_dibayar) n from bon_payments where tahun = f.tahun group by 1) bb on bb.mo = g),
    'pendapatan_tahunan', (select coalesce(jsonb_agg(jsonb_build_object('tahun', y.tahun, 'status', y.status,
          'pendapatan', y.pend, 'pengeluaran', y.peng, 'laba', y.pend - y.peng, 'jasa_bon', y.jbon) order by y.tahun), '[]'::jsonb)
        from (select fy.tahun, fy.status::text as status,
                coalesce((select sum(jasa_dibayar + pinalti_jasa) from loan_payments where tahun = fy.tahun), 0)
                  + coalesce((select sum(nominal) from other_incomes where tahun = fy.tahun), 0) as pend,
                coalesce((select sum(nominal) from expenses where tahun = fy.tahun), 0) as peng,
                coalesce((select sum(jasa_dibayar) from bon_payments where tahun = fy.tahun), 0) as jbon
              from fiscal_years fy) y),
    'pengeluaran_per_kategori', (select coalesce(jsonb_agg(jsonb_build_object('kategori', k.nama, 'total', k.tot) order by k.tot desc), '[]'::jsonb)
      from (select c.nama, sum(e.nominal) tot from expenses e join expense_categories c on c.id = e.category_id
             where e.tahun = f.tahun group by c.nama) k),
    'anggota', jsonb_build_object('aktif', n_aktif,
      'baru_tahun_ini', (select count(*) from members where extract(year from tanggal_bergabung) = f.tahun),
      'keluar_tahun_ini', (select count(*) from member_exits where tahun = f.tahun),
      'peminjam_aktif', (select count(distinct member_id) from v_loans where status = 'berjalan')),
    'pinjaman', jsonb_build_object(
      'jumlah_berjalan', (select count(*) from v_loans where status = 'berjalan'),
      'total_piutang', ppin,
      'hampir_lunas_3_bulan', (select count(*) from v_loans where status = 'berjalan' and sisa_bulan <= 3),
      'tagihan_bulanan_pokok_jasa', (select coalesce(sum(angsuran_pokok + jasa_bulanan), 0) from v_loans where status = 'berjalan' and sisa_bulan > 0),
      'estimasi_wajib_bulanan', coalesce(wajib_nom, 0) * n_aktif),
    'bon', jsonb_build_object(
      'aktif_jumlah', (select count(*) from v_bons where status = 'aktif'),
      'aktif_nominal', (select coalesce(sum(piutang), 0) from v_bons where status = 'aktif'),
      'jatuh_tempo_jumlah', bon_jt_n, 'jatuh_tempo_nominal', bon_jt_nom,
      'daftar_jatuh_tempo', (select coalesce(jsonb_agg(jsonb_build_object('nama', nama, 'sisa', sisa,
          'jatuh_tempo', tanggal_jatuh_tempo, 'hari_terlambat', current_date - tanggal_jatuh_tempo)
          order by tanggal_jatuh_tempo), '[]'::jsonb)
        from (select * from v_bons where status = 'jatuh_tempo' order by tanggal_jatuh_tempo limit 10) b)),
    'tagihan_anggota', jsonb_build_object('jumlah_anggota', due_n, 'total', due_nom,
      'daftar', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
          select nama, sum(nominal) as total from v_member_dues where not lunas group by nama order by nama limit 10) t)),
    'dana_sosial', jsonb_build_object('saldo', sosial,
      'santunan_tahun_ini_jumlah', (select count(*) from social_fund_entries where tahun = f.tahun and jenis = 'penggunaan'),
      'santunan_tahun_ini_nominal', (select coalesce(sum(keluar), 0) from social_fund_entries where tahun = f.tahun and jenis = 'penggunaan')),
    'belum_setor_wajib_bulan_lalu', jsonb_build_object('bulan', bln_lalu, 'jumlah', n_belum, 'contoh_nama', belum_wajib),
    'bulanan', (select jsonb_agg(jsonb_build_object('bulan', g, 'libur', coalesce(g = f.bulan_libur, false),
          'wajib', coalesce(w.n, 0), 'angsuran_pokok', coalesce(a.p, 0), 'angsuran_jasa', coalesce(a.j, 0)) order by g)
        from generate_series(1, 12) g
        left join (select periode_bulan b, sum(nominal) n from capital_transactions
                    where tahun = f.tahun and jenis = 'simpanan_wajib' group by 1) w on w.b = g
        left join (select periode_bulan b, sum(pokok_dibayar) p, sum(jasa_dibayar) j from loan_payments
                    where tahun = f.tahun and jenis = 'angsuran' group by 1) a on a.b = g),
    'pengaturan_aktif', jsonb_build_object('skema_jasa_aktif', (select nama from jasa_schemes where is_active),
      'mode_jasa', (select mode::text from jasa_schemes where is_active),
      'pinalti_dasar', (select pinalti_dasar from app_settings),
      'pinalti_batas_persen', (select pinalti_batas_persen from app_settings)));
end $$;

-- ---------------------------------------------------------------------
-- GRANT (ulangi agar fungsi baru ikut tertata)
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function rpc_simulasi_pinjaman(numeric, int), rpc_cek_saldo(text, text) to anon;
