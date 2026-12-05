-- =====================================================================
-- 0007_penyesuaian.sql  (Bagian 5C)
--  1. Saldo awal: hutang SHU awal, hutang dana pengurus awal, selisih saldo awal (tercatat & dijelaskan,
--     bukan angka penyeimbang tersembunyi)
--  2. Super Admin dapat mengisi/membuka kunci/mengunci ulang saldo awal (dengan alasan tertulis, diaudit)
--  3. Preview potongan gaji menampilkan SEMUA anggota aktif beserta status wajib & angsuran
-- Jalankan SETELAH 0006. (fn_tutup_buku menjadi migration 0008, Bagian 6.)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. SALDO AWAL
-- ---------------------------------------------------------------------
alter table initial_setup
  add column hutang_shu_awal       rupiah not null default 0,   -- SHU tahun lalu untuk anggota yang belum dibayar (ada di dalam kas)
  add column hutang_pengurus_awal  rupiah not null default 0,   -- dana pengurus/honor yang belum dibayar
  add column selisih_awal          rupiah not null default 0,   -- selisih belum teridentifikasi (boleh negatif)
  add column selisih_awal_catatan  text;

-- Penjaga kunci: boleh dilewati hanya oleh rpc_unlock_initial_setup (app.unlocking = '1')
create or replace function fn_guard_initial_lock() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; locked boolean;
begin
  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  select is_locked into locked from initial_setup;
  if coalesce(locked, false) and coalesce(current_setting('app.unlocking', true), '') <> '1' and (
       tg_table_name = 'initial_setup'
       or r->>'sumber' = 'migrasi'
       or coalesce((r->>'is_migrasi')::boolean, false)) then
    raise exception 'Data awal terkunci. Super Admin dapat membuka kunci dengan alasan tertulis.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- Kunci (atau kunci ulang setelah dibuka): Aktiva harus = Pasiva
create or replace function rpc_lock_initial_setup() returns void
language plpgsql security definer set search_path = public as $$
declare s initial_setup%rowtype; aktiva numeric; pasiva numeric;
begin
  if not (is_bendahara() or is_super_admin()) then raise exception 'Hanya Bendahara atau Super Admin'; end if;
  select * into s from initial_setup;
  if not found then raise exception 'Isi data awal terlebih dahulu'; end if;
  if s.is_locked then raise exception 'Data awal sudah dikunci'; end if;

  aktiva := s.kas_tunai_awal
          + coalesce((select sum(nominal) from bons  where is_migrasi), 0)
          + coalesce((select sum(pokok)   from loans where sumber = 'migrasi'), 0);
  pasiva := coalesce((select sum(modal_awal) from member_opening_capital
                       where tahun = s.tahun_mulai and sumber = 'migrasi'), 0)
          + s.dana_sosial_awal + s.hutang_shu_awal + s.hutang_pengurus_awal + s.selisih_awal;
  if aktiva <> pasiva then
    raise exception 'Neraca awal tidak seimbang: Aktiva % <> Pasiva % (selisih %). Periksa kas, modal, piutang, dana sosial, hutang SHU, atau isi Selisih saldo awal beserta penjelasannya.', aktiva, pasiva, aktiva - pasiva;
  end if;
  if s.selisih_awal <> 0 and coalesce(trim(s.selisih_awal_catatan), '') = '' then
    raise exception 'Isi catatan penjelasan untuk selisih saldo awal';
  end if;

  if exists (select 1 from fiscal_years where tahun = s.tahun_mulai) then
    perform set_config('app.closing', '1', true);
    update fiscal_years set kas_awal = s.kas_tunai_awal where tahun = s.tahun_mulai;
    perform set_config('app.closing', '', true);
  else
    insert into fiscal_years (tahun, kas_awal) values (s.tahun_mulai, s.kas_tunai_awal);
  end if;

  if exists (select 1 from social_fund_entries where jenis = 'saldo_awal') then
    update social_fund_entries set masuk = s.dana_sosial_awal where jenis = 'saldo_awal';
  else
    insert into social_fund_entries (tanggal, jenis, masuk, keterangan)
    values (make_date(s.tahun_mulai, 1, 1), 'saldo_awal', s.dana_sosial_awal, 'Saldo awal dana sosial');
  end if;

  delete from shu_payouts where tahun = s.tahun_mulai - 1 and tanggal_dibayar is null and member_id is null;
  if s.hutang_shu_awal > 0 then
    insert into shu_payouts (tahun, tipe, nominal, tanggal) values (s.tahun_mulai - 1, 'shu_anggota', s.hutang_shu_awal, make_date(s.tahun_mulai - 1, 12, 31));
  end if;
  if s.hutang_pengurus_awal > 0 then
    insert into shu_payouts (tahun, tipe, nominal, tanggal) values (s.tahun_mulai - 1, 'dana_pengurus', s.hutang_pengurus_awal, make_date(s.tahun_mulai - 1, 12, 31));
  end if;

  update initial_setup set is_locked = true, locked_at = now(), locked_by = auth.uid();
end $$;

-- Buka kunci: hanya Super Admin, alasan tertulis, tercatat di audit log
create or replace function rpc_unlock_initial_setup(p_alasan text) returns void
language plpgsql security definer set search_path = public as $$
declare s initial_setup%rowtype;
begin
  if not is_super_admin() then raise exception 'Hanya Super Admin yang dapat membuka kunci data awal'; end if;
  if length(trim(coalesce(p_alasan, ''))) < 10 then raise exception 'Isi alasan pembukaan kunci (minimal 10 karakter)'; end if;
  select * into s from initial_setup;
  if not found or not s.is_locked then raise exception 'Data awal tidak sedang terkunci'; end if;
  if exists (select 1 from closing_snapshots) then raise exception 'Sudah ada tahun buku yang ditutup; data awal tidak dapat dibuka'; end if;
  if exists (select 1 from shu_payouts where tahun = s.tahun_mulai - 1 and tanggal_dibayar is not null) then
    raise exception 'Hutang SHU awal sudah dibayar; data awal tidak dapat dibuka';
  end if;
  perform set_config('app.unlocking', '1', true);
  update initial_setup set is_locked = false, locked_at = null, locked_by = null;
  perform set_config('app.unlocking', '', true);
  insert into audit_log (tabel, aksi, row_id, data_baru)
  values ('initial_setup', 'BUKA_KUNCI', '1', jsonb_build_object('alasan', trim(p_alasan)));
end $$;

-- Super Admin boleh mengisi/mengoreksi data saldo awal (hanya baris migrasi) selama belum terkunci
create policy initial_setup_w_sa on initial_setup for all to authenticated
  using (is_super_admin()) with check (is_super_admin());
create policy member_opening_capital_w_sa on member_opening_capital for all to authenticated
  using (is_super_admin() and sumber = 'migrasi') with check (is_super_admin() and sumber = 'migrasi');
create policy loans_w_sa on loans for all to authenticated
  using (is_super_admin() and sumber = 'migrasi') with check (is_super_admin() and sumber = 'migrasi');
create policy bons_w_sa on bons for all to authenticated
  using (is_super_admin() and is_migrasi) with check (is_super_admin() and is_migrasi);

-- ---------------------------------------------------------------------
-- 3. PREVIEW POTONGAN GAJI: semua anggota aktif + status wajib & angsuran
-- ---------------------------------------------------------------------
drop function if exists rpc_preview_potongan(int, int);
create or replace function rpc_preview_potongan(p_tahun int, p_bulan int)
returns table (member_id uuid, nip text, nama text, wajib numeric, wajib_tarif numeric, wajib_status text,
               angsuran_pokok numeric, angsuran_jasa numeric, jumlah_pinjaman int, angsuran_status text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_first date := make_date(p_tahun, p_bulan, 1);
  v_last  date := (make_date(p_tahun, p_bulan, 1) + interval '1 month - 1 day')::date;
  v_rate numeric;
begin
  if not is_staff() then raise exception 'Tidak berwenang'; end if;
  select r.nominal into v_rate from simpanan_wajib_rates r where r.berlaku_mulai <= v_first order by r.berlaku_mulai desc limit 1;
  return query
  select m.id, m.nip, m.nama,
         case when ws.st = 'tagih' then coalesce(v_rate, 0) else 0 end,
         coalesce(v_rate, 0), ws.st,
         coalesce(a.pokok, 0), coalesce(a.jasa, 0), coalesce(a.n, 0)::int,
         case when coalesce(a.n, 0) > 0 then 'tagih'
              when exists (select 1 from v_loans l where l.member_id = m.id and l.status = 'berjalan' and l.tanggal_mulai < v_first) then 'sudah'
              when exists (select 1 from v_loans l where l.member_id = m.id and l.status = 'berjalan') then 'belum_mulai'
              else 'tidak_ada' end
  from members m
  cross join lateral (select case
      when exists (select 1 from capital_transactions c where c.member_id = m.id and c.tahun = p_tahun
                   and c.jenis = 'simpanan_wajib' and c.periode_bulan = p_bulan) then 'sudah'
      when m.tanggal_bergabung <= v_last
           or exists (select 1 from member_dues d where d.member_id = m.id and d.tahun = p_tahun
                      and d.jenis = 'simpanan_wajib' and d.periode_bulan = p_bulan) then 'tagih'
      else 'belum_bergabung' end as st) ws
  left join (select pl.member_id as mid, sum(pl.pokok) as pokok, sum(pl.jasa) as jasa, count(*) as n
             from fn_potongan_loans(p_tahun, p_bulan) pl group by pl.member_id) a on a.mid = m.id
  where m.status = 'aktif'
  order by m.nama;
end $$;

-- ---------------------------------------------------------------------
-- RINGKASAN: pasiva memuat "selisih saldo awal"; kas_bebas = kas - dana sosial - hutang SHU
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
  bon_jt_n int; bon_jt_nom numeric; due_n int; due_nom numeric; v_selisih numeric;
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
  v_selisih := coalesce((select selisih_awal from initial_setup), 0);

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
  pasiva := modal + sosial + hutang_shu + laba + jbon + v_selisih;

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
      'kas_awal', f.kas_awal, 'kas_bebas', kas - sosial - hutang_shu,
      'aktiva', jsonb_build_object('kas', kas, 'piutang_bon', pbon, 'piutang_pinjaman', ppin, 'total', aktiva),
      'pasiva', jsonb_build_object('modal_awal', m_awal, 'setoran_tahun_ini', m_setor, 'pengurangan_tahun_ini', m_kurang,
                'modal_anggota', modal, 'dana_sosial', sosial, 'hutang_shu', hutang_shu, 'laba_berjalan', laba,
                'jasa_bon_belum_dibagi', jbon, 'selisih_saldo_awal', v_selisih, 'total', pasiva),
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

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function rpc_simulasi_pinjaman(numeric, int), rpc_cek_saldo(text, text) to anon;
