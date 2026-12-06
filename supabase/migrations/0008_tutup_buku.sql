-- =====================================================================
-- 0008_tutup_buku.sql  (Bagian 6A)
-- Perhitungan SHU sesuai ART, pratinjau, Tutup Buku (snapshot permanen), dan pembayaran SHU.
-- Algoritma diuji terhadap LPJ 2024 (alokasi 47,5/10/40/2,5; dana jasa 70/30; pecahan; honor pengurus).
-- Jalankan SETELAH 0007.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PERHITUNGAN (dipakai bersama oleh pratinjau dan eksekusi). Membuat tabel sementara tmp_tb.
-- ---------------------------------------------------------------------
create or replace function fn_hitung_tutup_buku(p_tahun int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f fiscal_years%rowtype; st app_settings%rowtype;
  v_pend_jasa numeric; v_pend_pel numeric; v_pend_bank numeric; v_pend_lain numeric; v_pend numeric;
  v_peng numeric; v_shu numeric; v_jbon numeric;
  a_cad numeric; a_peng numeric; a_sos numeric; a_jasa numeric; pm_modal numeric; pm_jasa numeric;
  s_modal numeric; s_jasa numeric; n_aktif int; k numeric; v_resid numeric; v_top uuid;
  d_peng numeric; sisa_honor numeric;
  v_kas numeric; v_pbon numeric; v_ppin numeric; v_sosial numeric; v_hutang numeric; v_modal numeric; v_selisih numeric;
  aktiva numeric; pasiva numeric;
begin
  if not is_staff() then raise exception 'Tidak berwenang'; end if;
  select * into f from fiscal_years where tahun = p_tahun;
  if not found then raise exception 'Tahun buku % tidak ada', p_tahun; end if;
  if f.status <> 'terbuka' then raise exception 'Tahun buku % sudah ditutup', p_tahun; end if;
  if exists (select 1 from fiscal_years where status = 'terbuka' and tahun < p_tahun) then
    raise exception 'Tutup tahun buku sebelumnya terlebih dahulu';
  end if;
  select * into st from app_settings;
  k := st.shu_pembulatan_kelipatan;

  -- Pendapatan & pengeluaran tahun berjalan (jasa anggota yang sudah keluar tetap menjadi pendapatan)
  v_pend_jasa := coalesce((select sum(jasa_dibayar) from loan_payments where tahun = p_tahun), 0);
  v_pend_pel  := coalesce((select sum(pinalti_jasa) from loan_payments where tahun = p_tahun), 0);
  v_pend_bank := coalesce((select sum(nominal) from other_incomes where tahun = p_tahun and kategori = 'bagi_hasil_bank'), 0);
  v_pend_lain := coalesce((select sum(nominal) from other_incomes where tahun = p_tahun and kategori = 'lainnya'), 0);
  v_pend := v_pend_jasa + v_pend_pel + v_pend_bank + v_pend_lain;
  v_peng := coalesce((select sum(nominal) from expenses where tahun = p_tahun), 0);
  v_shu  := v_pend - v_peng;
  v_jbon := coalesce((select sum(jasa_dibayar) from bon_payments where tahun = p_tahun), 0);   -- di luar SHU
  if v_shu < 0 then
    raise exception 'Tahun % rugi (Rp %). Tutup buku untuk kondisi rugi belum didukung.', p_tahun, v_shu;
  end if;

  -- Data per anggota
  drop table if exists tmp_tb;
  create temp table tmp_tb (
    member_id uuid, nip text, nama text, is_keluar boolean,
    modal_awal numeric, simpanan_pokok numeric, simpanan_wajib numeric, simpanan_sukarela numeric, tambahan_modal numeric,
    pengambilan_modal numeric, modal_dikembalikan numeric, modal_sebelum_shu numeric, jasa_part numeric,
    bagi_modal numeric, bagi_jasa numeric, bagi_bon numeric, hak numeric, diterima numeric, pecahan numeric,
    cadangan numeric, modal_akhir numeric) on commit drop;
  insert into tmp_tb
  select m.id, m.nip, m.nama, (m.status = 'keluar'),
         coalesce(c.modal_awal, 0), coalesce(c.simpanan_pokok, 0), coalesce(c.simpanan_wajib, 0), coalesce(c.simpanan_sukarela, 0),
         coalesce(c.tambahan_modal, 0), coalesce(c.pengambilan_modal, 0), coalesce(c.modal_dikembalikan, 0), coalesce(c.modal_sebelum_shu, 0),
         coalesce(j.jasa, 0), 0, 0, 0, 0, 0, 0, 0, 0
  from members m
  left join v_member_capital c on c.member_id = m.id and c.tahun = p_tahun
  left join (select l.member_id, sum(p.jasa_dibayar + p.pinalti_jasa) as jasa
             from loan_payments p join loans l on l.id = p.loan_id where p.tahun = p_tahun group by l.member_id) j on j.member_id = m.id
  where m.status = 'aktif' or c.member_id is not null;

  select coalesce(sum(modal_sebelum_shu), 0), coalesce(sum(jasa_part), 0), count(*)
    into s_modal, s_jasa, n_aktif from tmp_tb where not is_keluar;
  if n_aktif = 0 or s_modal <= 0 then raise exception 'Tidak ada anggota aktif yang bermodal'; end if;

  -- Alokasi SHU (sisa dibebankan ke dana jasa anggota agar jumlahnya tepat)
  a_cad  := round(v_shu * st.shu_pct_cadangan / 100);
  a_peng := round(v_shu * st.shu_pct_pengurus / 100);
  a_sos  := round(v_shu * st.shu_pct_sosial / 100);
  a_jasa := v_shu - a_cad - a_peng - a_sos;
  pm_modal := round(a_jasa * st.jasa_pct_modal / 100);
  pm_jasa  := a_jasa - pm_modal;

  -- Hanya anggota aktif saat tutup buku yang ikut dibagi
  update tmp_tb set
    bagi_modal = round(pm_modal * modal_sebelum_shu / s_modal),
    bagi_jasa  = case when s_jasa > 0 then round(pm_jasa * jasa_part / s_jasa)
                      else round(pm_jasa * modal_sebelum_shu / s_modal) end,
    bagi_bon   = round(v_jbon / n_aktif),
    cadangan   = round(a_cad * modal_sebelum_shu / s_modal)
  where not is_keluar;

  -- Selisih pembulatan antar-anggota (beberapa rupiah) dibebankan ke anggota dengan hak terbesar
  select (a_jasa + v_jbon) - coalesce(sum(bagi_modal + bagi_jasa + bagi_bon), 0) into v_resid from tmp_tb where not is_keluar;
  if v_resid <> 0 then
    select member_id into v_top from tmp_tb where not is_keluar order by (bagi_modal + bagi_jasa + bagi_bon) desc, nama limit 1;
    update tmp_tb set bagi_modal = bagi_modal + v_resid where member_id = v_top;
  end if;
  select a_cad - coalesce(sum(cadangan), 0) into v_resid from tmp_tb where not is_keluar;
  if v_resid <> 0 then
    select member_id into v_top from tmp_tb where not is_keluar order by modal_sebelum_shu desc, nama limit 1;
    update tmp_tb set cadangan = cadangan + v_resid where member_id = v_top;
  end if;

  -- Hak anggota dibulatkan ke bawah (kelipatan di Pengaturan); pecahan masuk modal
  update tmp_tb set hak = bagi_modal + bagi_jasa + bagi_bon,
                    diterima = floor((bagi_modal + bagi_jasa + bagi_bon) / k) * k
   where not is_keluar;
  update tmp_tb set pecahan = hak - diterima, modal_akhir = modal_sebelum_shu + cadangan + (hak - diterima)
   where not is_keluar;

  -- Dana pengurus dibulatkan ke bawah; sisa honor masuk dana sosial
  d_peng := floor(a_peng / st.dana_pengurus_pembulatan) * st.dana_pengurus_pembulatan;
  sisa_honor := a_peng - d_peng;

  -- Neraca setelah alokasi: Aktiva harus = Pasiva
  v_kas  := (select kas_akhir from v_kas_saldo where tahun = p_tahun);
  v_pbon := coalesce((select sum(piutang) from v_bons), 0);
  v_ppin := coalesce((select sum(sisa_pokok) from v_loans where status = 'berjalan'), 0);
  v_sosial := coalesce((select sum(masuk - keluar) from social_fund_entries), 0) + a_sos + sisa_honor;
  v_hutang := coalesce((select sum(nominal) from shu_payouts where tanggal_dibayar is null), 0)
              + coalesce((select sum(diterima) from tmp_tb where not is_keluar), 0) + d_peng;
  v_modal := coalesce((select sum(modal_akhir) from tmp_tb), 0);
  v_selisih := coalesce((select selisih_awal from initial_setup), 0);
  aktiva := v_kas + v_pbon + v_ppin;
  pasiva := v_modal + v_sosial + v_hutang + v_selisih;

  return jsonb_build_object(
    'tahun', p_tahun,
    'pendapatan', jsonb_build_object('bagi_hasil_pinjaman', v_pend_jasa, 'bagi_hasil_pelunasan', v_pend_pel,
                                     'bagi_hasil_bank', v_pend_bank, 'pendapatan_lain', v_pend_lain),
    'total_pendapatan', v_pend, 'total_pengeluaran', v_peng, 'shu_bersih', v_shu, 'jasa_bon', v_jbon,
    'alokasi', jsonb_build_object('cadangan', a_cad, 'pengurus', a_peng, 'jasa_anggota', a_jasa, 'sosial', a_sos),
    'dana_jasa', jsonb_build_object('modal', pm_modal, 'partisipasi', pm_jasa, 'bon', v_jbon,
                                    'penyebut_modal', s_modal, 'penyebut_jasa', s_jasa),
    'pengurus', jsonb_build_object('alokasi', a_peng, 'dibayar', d_peng, 'sisa_honor', sisa_honor),
    'total_diterima', coalesce((select sum(diterima) from tmp_tb where not is_keluar), 0),
    'total_pecahan', coalesce((select sum(pecahan) from tmp_tb where not is_keluar), 0),
    'jumlah_anggota_aktif', n_aktif,
    'neraca', jsonb_build_object('kas', v_kas, 'piutang_bon', v_pbon, 'piutang_pinjaman', v_ppin, 'total_aktiva', aktiva,
              'modal_anggota', v_modal, 'dana_sosial', v_sosial, 'hutang_shu', v_hutang, 'selisih_saldo_awal', v_selisih,
              'total_pasiva', pasiva),
    'seimbang', aktiva = pasiva, 'selisih', aktiva - pasiva);
end $$;

-- ---------------------------------------------------------------------
-- 2. PRATINJAU (tidak menulis apa pun)
-- ---------------------------------------------------------------------
create or replace function rpc_preview_tutup_buku(p_tahun int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare calc jsonb;
begin
  if not is_staff() then raise exception 'Tidak berwenang'; end if;
  calc := fn_hitung_tutup_buku(p_tahun);
  return calc || jsonb_build_object('anggota', (select coalesce(jsonb_agg(to_jsonb(t) order by t.nama), '[]'::jsonb) from tmp_tb t));
end $$;

-- ---------------------------------------------------------------------
-- 3. TUTUP BUKU (permanen)
-- ---------------------------------------------------------------------
create or replace function rpc_tutup_buku(p_tahun int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  calc jsonb; v_kas numeric; v_tgl date := make_date(p_tahun, 12, 31);
  st app_settings%rowtype; kop koperasi_profile%rowtype; v_settings jsonb;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara yang dapat menutup buku'; end if;
  calc := fn_hitung_tutup_buku(p_tahun);
  if not (calc->>'seimbang')::boolean then
    raise exception 'Neraca tidak seimbang (selisih Rp %). Tutup buku ditolak; periksa pratinjau, saldo awal, dan rekonsiliasi kas.', calc->>'selisih';
  end if;
  v_kas := (calc->'neraca'->>'kas')::numeric;
  select * into st from app_settings;
  select * into kop from koperasi_profile;
  v_settings := to_jsonb(st) || jsonb_build_object('koperasi', to_jsonb(kop),
      'pengurus', (select coalesce(jsonb_agg(jsonb_build_object('jabatan', jabatan, 'nama', nama, 'nip', nip)), '[]'::jsonb)
                   from pengurus_signatories where is_current));

  perform set_config('app.closing', '1', true);

  -- Dana sosial: alokasi 2,5% SHU + sisa honor (tanpa gerakan kas)
  if (calc->'alokasi'->>'sosial')::numeric > 0 then
    insert into social_fund_entries (tanggal, jenis, masuk, keterangan)
    values (v_tgl, 'alokasi_shu', (calc->'alokasi'->>'sosial')::numeric, 'Alokasi dana sosial dari SHU ' || p_tahun);
  end if;
  if (calc->'pengurus'->>'sisa_honor')::numeric > 0 then
    insert into social_fund_entries (tanggal, jenis, masuk, keterangan)
    values (v_tgl, 'sisa_honor_pengurus', (calc->'pengurus'->>'sisa_honor')::numeric, 'Sisa honor pengurus ' || p_tahun);
  end if;

  -- Hutang SHU: kas berkurang saat dibayar (bukan 31 Desember)
  insert into shu_payouts (tahun, tipe, member_id, nominal, tanggal)
  select p_tahun, 'shu_anggota', member_id, diterima, v_tgl from tmp_tb where not is_keluar and diterima > 0;
  if (calc->'pengurus'->>'dibayar')::numeric > 0 then
    insert into shu_payouts (tahun, tipe, nominal, tanggal)
    values (p_tahun, 'dana_pengurus', (calc->'pengurus'->>'dibayar')::numeric, v_tgl);
  end if;

  -- Snapshot laporan
  insert into closing_snapshots (tahun, settings, rugi_laba, shu, perubahan_modal, neraca, dana_sosial, piutang_bon,
                                 total_pendapatan, total_pengeluaran, shu_bersih, kas_akhir, jasa_bon_dibagi)
  values (p_tahun, v_settings,
    jsonb_build_object('pendapatan', calc->'pendapatan', 'total_pendapatan', calc->'total_pendapatan',
      'pengeluaran', (select coalesce(jsonb_agg(jsonb_build_object('kategori', q.nama, 'total', q.tot) order by q.tot desc), '[]'::jsonb)
                      from (select c.nama, sum(e.nominal) as tot from expenses e join expense_categories c on c.id = e.category_id
                            where e.tahun = p_tahun group by c.nama) q),
      'total_pengeluaran', calc->'total_pengeluaran', 'shu_bersih', calc->'shu_bersih', 'jasa_bon_di_luar_shu', calc->'jasa_bon'),
    jsonb_build_object('shu_bersih', calc->'shu_bersih', 'alokasi', calc->'alokasi', 'dana_jasa', calc->'dana_jasa',
      'pengurus', calc->'pengurus', 'pembulatan_kelipatan', st.shu_pembulatan_kelipatan,
      'total_diterima', calc->'total_diterima', 'total_pecahan', calc->'total_pecahan', 'jumlah_anggota_aktif', calc->'jumlah_anggota_aktif'),
    (select jsonb_build_object('modal_awal', sum(modal_awal), 'simpanan_pokok', sum(simpanan_pokok), 'simpanan_wajib', sum(simpanan_wajib),
        'simpanan_sukarela', sum(simpanan_sukarela), 'tambahan_modal', sum(tambahan_modal), 'shu_disertakan', sum(cadangan),
        'pecahan', sum(pecahan), 'pengambilan_modal', sum(pengambilan_modal), 'modal_dikembalikan', sum(modal_dikembalikan),
        'modal_akhir', sum(modal_akhir),
        'anggota_baru', (select coalesce(jsonb_agg(jsonb_build_object('nama', nama, 'nominal', simpanan_pokok) order by nama), '[]'::jsonb) from tmp_tb where simpanan_pokok > 0),
        'anggota_keluar', (select coalesce(jsonb_agg(jsonb_build_object('nama', nama, 'nominal', modal_dikembalikan) order by nama), '[]'::jsonb) from tmp_tb where modal_dikembalikan > 0))
     from tmp_tb),
    calc->'neraca' || jsonb_build_object('seimbang', true),
    (select coalesce(jsonb_agg(to_jsonb(d) order by d.tanggal, d.id), '[]'::jsonb) from v_dana_sosial d),
    (select coalesce(jsonb_agg(jsonb_build_object('nama', nama, 'sisa', sisa, 'jatuh_tempo', tanggal_jatuh_tempo) order by nama), '[]'::jsonb)
       from v_bons where piutang > 0),
    (calc->>'total_pendapatan')::numeric, (calc->>'total_pengeluaran')::numeric, (calc->>'shu_bersih')::numeric,
    v_kas, (calc->>'jasa_bon')::numeric);

  -- Snapshot per anggota (sumber lampiran PDF: piutang, jasa bulanan, wajib bulanan, modal akhir, SHU)
  insert into closing_member_snapshots (tahun, member_id, nip, nama, is_keluar, modal, jasa_bulanan, wajib_bulanan, piutang, shu, modal_akhir)
  select p_tahun, t.member_id, t.nip, t.nama, t.is_keluar,
    jsonb_build_object('modal_awal', t.modal_awal, 'simpanan_pokok', t.simpanan_pokok, 'simpanan_wajib', t.simpanan_wajib,
      'simpanan_sukarela', t.simpanan_sukarela, 'tambahan_modal', t.tambahan_modal, 'pengambilan_modal', t.pengambilan_modal,
      'modal_dikembalikan', t.modal_dikembalikan, 'modal_sebelum_shu', t.modal_sebelum_shu,
      'shu_disertakan', t.cadangan, 'pecahan', t.pecahan, 'modal_akhir', t.modal_akhir),
    jsonb_build_object(
      'bulanan', (select jsonb_agg(coalesce(x.j, 0) order by g)
                  from generate_series(1, 12) g
                  left join (select extract(month from p.tanggal)::int as mo, sum(p.jasa_dibayar) as j
                             from loan_payments p join loans l on l.id = p.loan_id
                             where l.member_id = t.member_id and p.tahun = p_tahun group by 1) x on x.mo = g),
      'pelunasan', (select coalesce(sum(p.pinalti_jasa), 0) from loan_payments p join loans l on l.id = p.loan_id
                    where l.member_id = t.member_id and p.tahun = p_tahun),
      'bon', (select coalesce(sum(bp.jasa_dibayar), 0) from bon_payments bp join bons b on b.id = bp.bon_id
              where b.member_id = t.member_id and bp.tahun = p_tahun)),
    jsonb_build_object(
      'bulanan', (select jsonb_agg(coalesce(w.n, 0) order by g)
                  from generate_series(1, 12) g
                  left join (select c.periode_bulan as mo, sum(c.nominal) as n from capital_transactions c
                             where c.member_id = t.member_id and c.tahun = p_tahun and c.jenis = 'simpanan_wajib' group by 1) w on w.mo = g),
      'total', t.simpanan_wajib),
    (select coalesce(jsonb_agg(jsonb_build_object('sisa_bulan', l.sisa_bulan, 'angsuran_pokok', l.angsuran_pokok,
              'jasa_bulanan', l.jasa_bulanan, 'sisa_pokok', l.sisa_pokok)), '[]'::jsonb)
       from v_loans l where l.member_id = t.member_id and l.status = 'berjalan'),
    jsonb_build_object('bagi_hasil_modal', t.bagi_modal, 'bagi_hasil_jasa', t.bagi_jasa, 'bagi_hasil_bon', t.bagi_bon,
      'hak_total', t.hak, 'diterima', t.diterima, 'pecahan', t.pecahan, 'cadangan', t.cadangan, 'partisipasi_jasa', t.jasa_part),
    t.modal_akhir
  from tmp_tb t;

  -- Tutup tahun ini, buka tahun berikutnya: kas akhir & modal akhir menjadi saldo awal
  update fiscal_years set status = 'ditutup', ditutup_pada = now(), ditutup_oleh = auth.uid() where tahun = p_tahun;
  insert into fiscal_years (tahun, kas_awal) values (p_tahun + 1, v_kas);
  insert into member_opening_capital (tahun, member_id, modal_awal, sumber)
  select p_tahun + 1, member_id, modal_akhir, 'tutup_buku' from tmp_tb where not is_keluar;

  perform set_config('app.closing', '', true);
  return calc;
end $$;

-- ---------------------------------------------------------------------
-- 4. PEMBAYARAN SHU & HONOR (kas berkurang pada tanggal bayar)
-- ---------------------------------------------------------------------
create or replace function rpc_bayar_shu(p_tanggal date, p_ids uuid[]) returns numeric
language plpgsql security definer set search_path = public as $$
declare st fiscal_status; total numeric;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  select status into st from fiscal_years where tahun = extract(year from p_tanggal);
  if st is distinct from 'terbuka' then raise exception 'Tahun buku % tidak terbuka', extract(year from p_tanggal); end if;
  if p_ids is null or array_length(p_ids, 1) is null then raise exception 'Pilih minimal satu pembayaran'; end if;
  if exists (select 1 from shu_payouts where id = any(p_ids) and tanggal > p_tanggal) then
    raise exception 'Tanggal pembayaran tidak boleh sebelum hak SHU timbul';
  end if;
  select coalesce(sum(nominal), 0) into total from shu_payouts where id = any(p_ids) and tanggal_dibayar is null;
  if total = 0 then raise exception 'Tidak ada hutang SHU yang dipilih'; end if;
  update shu_payouts set tanggal_dibayar = p_tanggal where id = any(p_ids) and tanggal_dibayar is null;
  return total;
end $$;

-- Koreksi salah catat: batalkan pembayaran (hanya bila tahun pembayaran masih terbuka)
create or replace function rpc_batalkan_bayar_shu(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d date; st fiscal_status;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  select tanggal_dibayar into d from shu_payouts where id = p_id;
  if d is null then raise exception 'Pembayaran tidak ditemukan atau belum dibayar'; end if;
  select status into st from fiscal_years where tahun = extract(year from d);
  if st is distinct from 'terbuka' then raise exception 'Tahun buku pembayaran sudah ditutup'; end if;
  update shu_payouts set tanggal_dibayar = null where id = p_id;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function rpc_simulasi_pinjaman(numeric, int), rpc_cek_saldo(text, text) to anon;
