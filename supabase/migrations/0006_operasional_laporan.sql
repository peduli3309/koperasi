-- =====================================================================
-- 0006_operasional_laporan.sql  (Bagian 5B)
--  - Potongan gaji bulanan: satu transaksi (wajib + angsuran) + cek terhadap jumlah diterima
--  - Catatan bank bulanan (bunga, admin, SMS, transfer, pajak) atomik
--  - Buku Kas Harian (uraian lengkap, potongan gaji dikelompokkan) + cek kecocokan dengan ledger
--  - Rekonsiliasi kas (saldo buku vs saldo fisik/bank) tersimpan
-- Jalankan SETELAH 0005.
-- =====================================================================

-- ---------------------------------------------------------------------
-- POTONGAN GAJI
-- ---------------------------------------------------------------------
create table payroll_batches (
  id              uuid primary key default gen_random_uuid(),
  tahun           smallint not null,
  bulan           smallint not null check (bulan between 1 and 12),
  tanggal         date not null,
  jumlah_anggota  int not null,
  total_wajib     rupiah not null,
  total_pokok     rupiah not null,
  total_jasa      rupiah not null,
  total_dihitung  rupiah not null,
  total_diterima  rupiah,                 -- sesuai laporan/rekening dari bagian gaji
  selisih         rupiah,                 -- diterima - dihitung
  catatan         text,
  created_at      timestamptz not null default now(),
  created_by      uuid default auth.uid()
);
alter table capital_transactions add column batch_id uuid references payroll_batches(id);
alter table loan_payments        add column batch_id uuid references payroll_batches(id);
create index idx_capital_batch on capital_transactions (batch_id) where batch_id is not null;
create index idx_loanpay_batch on loan_payments (batch_id) where batch_id is not null;

-- Satu sumber kebenaran: angsuran per pinjaman yang jatuh tempo di bulan tsb dan belum dibayar
-- (pinjaman mulai diangsur bulan SETELAH tanggal mulai; angsuran terakhir = sisa pokok)
create or replace function fn_potongan_loans(p_tahun int, p_bulan int)
returns table (loan_id uuid, member_id uuid, pokok numeric, jasa numeric)
language sql stable security definer set search_path = public as $$
  select l.id, l.member_id,
         case when l.sisa_bulan <= 1 then l.sisa_pokok else least(l.angsuran_pokok, l.sisa_pokok) end::numeric,
         l.jasa_bulanan::numeric
  from v_loans l
  where l.status = 'berjalan' and l.tanggal_mulai < make_date(p_tahun, p_bulan, 1)
    and not exists (select 1 from loan_payments p where p.loan_id = l.id and p.tahun = p_tahun
                    and p.jenis = 'angsuran' and p.periode_bulan = p_bulan)
$$;

create or replace function fn_potongan_rows(p_tahun int, p_bulan int)
returns table (member_id uuid, nip text, nama text, wajib numeric, angsuran_pokok numeric, angsuran_jasa numeric, jumlah_pinjaman int)
language sql stable security definer set search_path = public as $$
  with fd as (select make_date(p_tahun, p_bulan, 1) as d),
  rate as (select r.nominal from simpanan_wajib_rates r, fd where r.berlaku_mulai <= fd.d order by r.berlaku_mulai desc limit 1),
  w as (
    select m.id as mid, (select nominal from rate) as nom
    from members m, fd
    where m.status = 'aktif'
      and (m.tanggal_bergabung <= (fd.d + interval '1 month - 1 day')::date
           or exists (select 1 from member_dues d where d.member_id = m.id and d.tahun = p_tahun
                      and d.jenis = 'simpanan_wajib' and d.periode_bulan = p_bulan))
      and not exists (select 1 from capital_transactions c where c.member_id = m.id and c.tahun = p_tahun
                      and c.jenis = 'simpanan_wajib' and c.periode_bulan = p_bulan)),
  a as (select pl.member_id as mid, sum(pl.pokok) as pokok, sum(pl.jasa) as jasa, count(*) as n
        from fn_potongan_loans(p_tahun, p_bulan) pl group by pl.member_id)
  select m.id, m.nip, m.nama, coalesce(w.nom, 0), coalesce(a.pokok, 0), coalesce(a.jasa, 0), coalesce(a.n, 0)::int
  from members m left join w on w.mid = m.id left join a on a.mid = m.id
  where m.status = 'aktif' and (w.mid is not null or a.mid is not null)
  order by m.nama
$$;

create or replace function rpc_preview_potongan(p_tahun int, p_bulan int)
returns table (member_id uuid, nip text, nama text, wajib numeric, angsuran_pokok numeric, angsuran_jasa numeric, jumlah_pinjaman int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Tidak berwenang'; end if;
  return query select * from fn_potongan_rows(p_tahun, p_bulan);
end $$;

create or replace function rpc_potongan_gaji(p_tahun int, p_bulan int, p_tanggal date, p_members uuid[],
                                             p_diterima numeric default null, p_catatan text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare libur smallint; st fiscal_status; t_w numeric; t_p numeric; t_j numeric; n int; v_batch uuid; total numeric;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  select status, bulan_libur into st, libur from fiscal_years where tahun = p_tahun;
  if st is distinct from 'terbuka' then raise exception 'Tahun buku % tidak terbuka', p_tahun; end if;
  if libur = p_bulan then raise exception 'Bulan % adalah bulan libur (tanpa potongan)', p_bulan; end if;
  if extract(year from p_tanggal) <> p_tahun then raise exception 'Tanggal harus berada di tahun %', p_tahun; end if;
  if p_members is null or array_length(p_members, 1) is null then raise exception 'Pilih minimal satu anggota'; end if;

  select coalesce(sum(wajib), 0), coalesce(sum(angsuran_pokok), 0), coalesce(sum(angsuran_jasa), 0), count(*)
    into t_w, t_p, t_j, n
    from fn_potongan_rows(p_tahun, p_bulan) where member_id = any(p_members);
  total := t_w + t_p + t_j;
  if total = 0 then raise exception 'Tidak ada tagihan untuk anggota terpilih'; end if;
  if p_diterima is not null and p_diterima <> total and coalesce(trim(p_catatan), '') = '' then
    raise exception 'Jumlah diterima (Rp %) berbeda dari yang dihitung (Rp %). Isi catatan untuk menjelaskan selisih.', p_diterima, total;
  end if;

  insert into payroll_batches (tahun, bulan, tanggal, jumlah_anggota, total_wajib, total_pokok, total_jasa,
                               total_dihitung, total_diterima, selisih, catatan)
  values (p_tahun, p_bulan, p_tanggal, n, t_w, t_p, t_j, total, p_diterima, p_diterima - total, nullif(trim(p_catatan), ''))
  returning id into v_batch;

  insert into capital_transactions (member_id, jenis, tanggal, periode_bulan, nominal, batch_id)
  select member_id, 'simpanan_wajib'::capital_type, p_tanggal, p_bulan, wajib, v_batch
  from fn_potongan_rows(p_tahun, p_bulan) where member_id = any(p_members) and wajib > 0;

  insert into loan_payments (loan_id, tanggal, jenis, periode_bulan, pokok_dibayar, jasa_dibayar, batch_id)
  select loan_id, p_tanggal, 'angsuran'::loan_pay_type, p_bulan, pokok, jasa, v_batch
  from fn_potongan_loans(p_tahun, p_bulan) where member_id = any(p_members);

  return jsonb_build_object('batch_id', v_batch, 'jumlah_anggota', n, 'total_wajib', t_w, 'total_pokok', t_p,
                            'total_jasa', t_j, 'total_dihitung', total, 'selisih', p_diterima - total);
end $$;

create or replace function rpc_batalkan_potongan(p_batch uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  delete from capital_transactions where batch_id = p_batch;
  delete from loan_payments where batch_id = p_batch;
  delete from payroll_batches where id = p_batch;
end $$;

-- ---------------------------------------------------------------------
-- CATATAN BANK BULANAN
-- ---------------------------------------------------------------------
create or replace function fn_ensure_category(p_nama text) returns smallint
language plpgsql security definer set search_path = public as $$
declare v smallint;
begin
  insert into expense_categories (nama, urutan) values (p_nama, 100) on conflict (nama) do nothing;
  select id into v from expense_categories where nama = p_nama;
  return v;
end $$;

create or replace function rpc_catat_bank_bulanan(p_tanggal date, p_bunga numeric, p_admin numeric,
                                                  p_sms numeric, p_transfer numeric, p_pajak numeric)
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; ket text := to_char(p_tanggal, 'MM/YYYY');
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  if coalesce(p_bunga, 0) > 0 then
    insert into other_incomes (tanggal, kategori, nominal, keterangan) values (p_tanggal, 'bagi_hasil_bank', p_bunga, 'Bagi hasil rekening bank ' || ket);
    n := n + 1;
  end if;
  if coalesce(p_admin, 0) > 0 then
    insert into expenses (tanggal, category_id, nominal, keterangan) values (p_tanggal, fn_ensure_category('Biaya Administrasi Bank'), p_admin, 'Administrasi bank ' || ket); n := n + 1;
  end if;
  if coalesce(p_sms, 0) > 0 then
    insert into expenses (tanggal, category_id, nominal, keterangan) values (p_tanggal, fn_ensure_category('Biaya SMS Banking'), p_sms, 'SMS banking ' || ket); n := n + 1;
  end if;
  if coalesce(p_transfer, 0) > 0 then
    insert into expenses (tanggal, category_id, nominal, keterangan) values (p_tanggal, fn_ensure_category('Biaya Transfer Bank'), p_transfer, 'Transfer bank ' || ket); n := n + 1;
  end if;
  if coalesce(p_pajak, 0) > 0 then
    insert into expenses (tanggal, category_id, nominal, keterangan) values (p_tanggal, fn_ensure_category('Pajak Tabungan'), p_pajak, 'Pajak bunga ' || ket); n := n + 1;
  end if;
  if n = 0 then raise exception 'Isi minimal satu nominal'; end if;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- BUKU KAS HARIAN
-- ---------------------------------------------------------------------
create or replace function rpc_buku_kas(p_tahun int, p_bulan int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_awal date := make_date(p_tahun, p_bulan, 1);
  v_akhir date := (make_date(p_tahun, p_bulan, 1) + interval '1 month - 1 day')::date;
  v_kas_awal numeric; v_saldo_awal numeric; v_saldo_ledger numeric; v_baris jsonb;
  bln text[] := array['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
begin
  if not is_staff() then raise exception 'Tidak berwenang'; end if;
  select f.kas_awal into v_kas_awal from fiscal_years f where f.tahun = p_tahun;
  if not found then return jsonb_build_object('ada', false); end if;
  select v_kas_awal + coalesce(sum(masuk - keluar), 0) into v_saldo_awal from v_kas_ledger where tahun = p_tahun and tanggal < v_awal;
  select v_kas_awal + coalesce(sum(masuk - keluar), 0) into v_saldo_ledger from v_kas_ledger where tahun = p_tahun and tanggal <= v_akhir;

  select coalesce(jsonb_agg(jsonb_build_object('tanggal', x.tanggal, 'uraian', x.uraian, 'masuk', x.masuk, 'keluar', x.keluar, 'kelompok', x.kelompok)
                            order by x.tanggal, x.urut), '[]'::jsonb) into v_baris
  from (
    select b.tanggal, b.created_at as urut, 'Potongan gaji ' || bln[b.bulan] || ' ' || b.tahun || ' (' || b.jumlah_anggota || ' anggota)' as uraian,
           b.total_dihitung::numeric as masuk, 0::numeric as keluar, 'potongan_gaji' as kelompok
      from payroll_batches b where b.tanggal between v_awal and v_akhir
    union all
    select c.tanggal, c.created_at,
           (case c.jenis when 'simpanan_pokok' then 'Simpanan pokok' when 'simpanan_wajib' then 'Simpanan wajib'
              when 'simpanan_sukarela' then 'Simpanan sukarela' when 'tambahan_modal' then 'Tambahan modal'
              when 'pengambilan_modal' then 'Pengambilan modal' else 'Pengembalian modal anggota keluar' end)
             || ' ' || m.nama || case when c.jenis = 'simpanan_wajib' then ' (' || bln[c.periode_bulan] || ')' else '' end,
           case when c.jenis in ('pengambilan_modal', 'pengembalian_anggota_keluar') then 0 else c.nominal end::numeric,
           case when c.jenis in ('pengambilan_modal', 'pengembalian_anggota_keluar') then c.nominal else 0 end::numeric,
           'simpanan'
      from capital_transactions c join members m on m.id = c.member_id
     where c.batch_id is null and c.tanggal between v_awal and v_akhir
    union all
    select l.tanggal_mulai, l.created_at, 'Pinjaman baru ' || m.nama, 0::numeric, l.pokok::numeric, 'pinjaman'
      from loans l join members m on m.id = l.member_id where l.sumber = 'baru' and l.tanggal_mulai between v_awal and v_akhir
    union all
    select b.tanggal_pinjam, b.created_at, 'Bon ' || m.nama, 0::numeric, b.nominal::numeric, 'bon'
      from bons b join members m on m.id = b.member_id where not b.is_migrasi and b.tanggal_pinjam between v_awal and v_akhir
    union all
    select p.tanggal, p.created_at, 'Pembayaran bon ' || m.nama || case when p.jasa_dibayar > 0 then ' (+ jasa)' else '' end,
           (p.pokok_dibayar + p.jasa_dibayar)::numeric, 0::numeric, 'bon'
      from bon_payments p join bons b on b.id = p.bon_id join members m on m.id = b.member_id where p.tanggal between v_awal and v_akhir
    union all
    select p.tanggal, p.created_at,
           case when p.jenis = 'pelunasan' then 'Tutup pinjaman ' || m.nama else 'Angsuran ' || m.nama || ' (' || bln[p.periode_bulan] || ')' end,
           (p.pokok_dibayar + p.jasa_dibayar)::numeric, 0::numeric, 'pinjaman'
      from loan_payments p join loans l on l.id = p.loan_id join members m on m.id = l.member_id
     where p.batch_id is null and p.tanggal between v_awal and v_akhir and (p.pokok_dibayar + p.jasa_dibayar) > 0
    union all
    select p.tanggal, p.created_at, 'Pinalti pelunasan pinjaman ' || m.nama, p.pinalti_jasa::numeric, 0::numeric, 'pinjaman'
      from loan_payments p join loans l on l.id = p.loan_id join members m on m.id = l.member_id
     where p.pinalti_jasa > 0 and p.tanggal between v_awal and v_akhir
    union all
    select o.tanggal, o.created_at, coalesce(o.keterangan, case o.kategori when 'bagi_hasil_bank' then 'Bagi hasil rekening bank' else 'Pendapatan lain' end),
           o.nominal::numeric, 0::numeric, 'pendapatan_lain'
      from other_incomes o where o.tanggal between v_awal and v_akhir
    union all
    select e.tanggal, e.created_at, k.nama || coalesce(' - ' || e.keterangan, ''), 0::numeric, e.nominal::numeric, 'pengeluaran'
      from expenses e join expense_categories k on k.id = e.category_id where e.tanggal between v_awal and v_akhir
    union all
    select s.tanggal, s.created_at, 'Santunan dana sosial' || coalesce(' ' || m.nama, '') || coalesce(' - ' || s.keterangan, ''), 0::numeric, s.keluar::numeric, 'sosial'
      from social_fund_entries s left join members m on m.id = s.member_id where s.jenis = 'penggunaan' and s.tanggal between v_awal and v_akhir
    union all
    select h.tanggal_dibayar, h.tanggal_dibayar::timestamptz, case h.tipe when 'dana_pengurus' then 'Honor/dana pengurus SHU ' else 'SHU ' end || h.tahun
             || coalesce(' ' || m.nama, ''), 0::numeric, h.nominal::numeric, 'shu'
      from shu_payouts h left join members m on m.id = h.member_id where h.tanggal_dibayar between v_awal and v_akhir
  ) x;

  return jsonb_build_object('ada', true, 'saldo_awal', v_saldo_awal, 'saldo_ledger_akhir', v_saldo_ledger, 'baris', v_baris);
end $$;

-- ---------------------------------------------------------------------
-- REKONSILIASI KAS
-- ---------------------------------------------------------------------
create table kas_reconciliations (
  id           uuid primary key default gen_random_uuid(),
  tanggal      date not null,
  saldo_buku   numeric(16,0) not null,
  saldo_fisik  numeric(16,0) not null,
  selisih      numeric(16,0) not null,
  keterangan   text,
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid()
);

create or replace function rpc_saldo_kas(p_tanggal date) returns numeric
language sql stable security definer set search_path = public as $$
  select f.kas_awal + coalesce((select sum(masuk - keluar) from v_kas_ledger where tahun = f.tahun and tanggal <= p_tanggal), 0)
  from fiscal_years f where f.tahun = extract(year from p_tanggal)
$$;

create or replace function rpc_catat_rekonsiliasi(p_tanggal date, p_fisik numeric, p_keterangan text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_buku numeric; v_sel numeric;
begin
  if not is_bendahara() then raise exception 'Hanya Bendahara'; end if;
  v_buku := rpc_saldo_kas(p_tanggal);
  if v_buku is null then raise exception 'Tahun buku % belum dibuka', extract(year from p_tanggal); end if;
  v_sel := p_fisik - v_buku;
  if v_sel <> 0 and coalesce(trim(p_keterangan), '') = '' then
    raise exception 'Ada selisih Rp %. Isi keterangan untuk menjelaskan selisih.', v_sel;
  end if;
  insert into kas_reconciliations (tanggal, saldo_buku, saldo_fisik, selisih, keterangan)
  values (p_tanggal, v_buku, p_fisik, v_sel, nullif(trim(p_keterangan), ''));
  return jsonb_build_object('saldo_buku', v_buku, 'saldo_fisik', p_fisik, 'selisih', v_sel);
end $$;

-- ---------------------------------------------------------------------
-- RLS, audit, grant
-- ---------------------------------------------------------------------
alter table payroll_batches enable row level security;
alter table kas_reconciliations enable row level security;
create policy payroll_batches_sel on payroll_batches for select to authenticated using (is_staff());
create policy kas_reconciliations_sel on kas_reconciliations for select to authenticated using (is_staff());
create trigger zz_audit after insert or update or delete on payroll_batches for each row execute function fn_audit();
create trigger zz_audit after insert or update or delete on kas_reconciliations for each row execute function fn_audit();
grant select on payroll_batches, kas_reconciliations to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function rpc_simulasi_pinjaman(numeric, int), rpc_cek_saldo(text, text) to anon;
