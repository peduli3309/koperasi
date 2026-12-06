# PROJECT_CONTEXT.md — Koperasi LPJ (diperbarui: akhir Bagian 6B — semua bagian roadmap selesai)

## Status
Seluruh bagian roadmap (1–6B) selesai. Tinggal pengujian di lingkungan nyata & penyempurnaan.
Kode Bagian 1 belum dijalankan/di-typecheck di lingkungan penulis (tanpa akses npm) — jalankan `npm run typecheck` dulu.

## Cara menjalankan
1. Buat proyek Supabase. Jalankan `supabase/migrations/0001 → 0002 → 0003` berurutan (SQL Editor / `supabase db push`).
2. Buat Super Admin pertama: ikuti `supabase/bootstrap_super_admin.sql`. Matikan sign-up publik di Auth > Providers > Email.
3. `cp .env.example .env.local` lalu isi 3 variabel. `SUPABASE_SERVICE_ROLE_KEY` hanya server.
4. `npm install && npm run dev` → http://localhost:3000/login
5. (Setelah migrasi) `npm run types:gen` (set SUPABASE_PROJECT_ID) → `src/types/database.ts`; lalu beri generic `Database` pada 3 klien Supabase.

## File Bagian 1
- Konfigurasi: package.json, tsconfig.json, next.config.mjs, postcss.config.mjs (Tailwind v4), .env.example, middleware.ts
- `src/lib/supabase/`: client.ts (browser), server.ts (sesi pengguna, RLS aktif), admin.ts (service role, server-only), middleware.ts (`updateSession`: refresh sesi, redirect login, guard role)
- `src/lib/auth/roles.ts`: `Role`, `ROLE_LABEL`, `NAV` (item menu + `roles` + `ready`), `isProtectedPath`, `canAccess`, `canWriteTransactions`
- `src/lib/auth/session.ts`: `getSessionProfile()` (cache per request), `requireProfile(roles?)`
- `src/lib/format.ts`: `formatRupiah`, `formatTanggal`
- `src/components/`: page-header.tsx, nav-links.tsx
- `src/app/`: layout.tsx, globals.css (token warna/tipografi), page.tsx (publik, placeholder), `(auth)/login/*` (login, logout), `(dashboard)/layout.tsx` (sidebar per role), `dashboard/page.tsx` (placeholder), `pengguna/*` (kelola akun, khusus Super Admin)
- `supabase/migrations/0001–0003`, `supabase/bootstrap_super_admin.sql`

## Database yang dipakai Bagian 1
`profiles(id → auth.users, nama, role user_role, is_active, created_at)`. Fungsi DB: `current_app_role()`, `is_super_admin()`, `is_bendahara()`, `is_staff()`.
RLS: Super Admin kelola profiles; pengguna lain hanya membaca profil sendiri.

## Konvensi (ikuti di semua bagian)
- Setiap page/server action dilindungi: `await requireProfile([...roles])` di baris pertama. RLS tetap lapis utama.
- Server action mengembalikan `ActionResult = { ok: boolean; message: string }` (lihat pengguna/actions.ts).
- Tombol tulis transaksi ditampilkan hanya jika `canWriteTransactions(role)` (Bendahara).
- Nominal tampil dengan `formatRupiah`; di DB bilangan bulat (domain `rupiah`).
- Gaya: `.btn-primary`, `.btn-quiet`, `.input`, `.label` (globals.css); judul halaman dengan `<PageHeader>`; token warna `ink/paper/line/muted/brand/amber/danger/ok`.

## Menyambung ke Bagian 2
- Membuat halaman baru: letakkan di `src/app/(dashboard)/<nama>/page.tsx`, lalu ubah `ready: false → true` pada item terkait di `NAV` (roles.ts). Hak akses rute otomatis mengikuti `NAV.roles`.
- Bagian 2 mengisi: `/anggota`, `/saldo-awal`, `/pengaturan` (+ PIN anggota lewat RPC `rpc_set_member_pin`, kunci data awal lewat `rpc_lock_initial_setup`).
- Pengaturan: tulis oleh Super Admin (RLS); Bendahara hanya membaca + mengubah `fiscal_years.bulan_libur`.


---
## Tambahan Bagian 2A
### File baru
- `src/lib/action-result.ts`: `ActionResult`, `ok()`, `fail()`, `dbFail()`, `str()`, `int()`, `isDate()` (modul biasa, BUKAN "use server")
- `src/components/action-form.tsx`: `<ActionForm action={(fd)=>Promise<ActionResult>} submitLabel variant resetOnSuccess confirmText disabled>` — form klien untuk server action; isian dipertahankan saat gagal. Pola standar untuk semua form berikutnya.
- `src/features/anggota/actions.ts`: `createMember`, `importMembers` (tempel Excel: NIP, Nama, Tgl; pemisah tab/`;`/`|`), `updateMember`, `setMemberPin` (RPC `rpc_set_member_pin`)
- `src/features/saldo-awal/actions.ts`: `saveInitialSetup`, `saveOpeningCapital`, `addMigratedLoan`/`deleteMigratedLoan`, `addMigratedBon`/`deleteMigratedBon`, `lockInitialSetup` (RPC `rpc_lock_initial_setup`)
- Halaman: `/anggota` (daftar, cari, tambah, impor), `/anggota/[id]` (edit + PIN), `/saldo-awal` (5 langkah + cek neraca + kunci)
- NAV: `/anggota` dan `/saldo-awal` kini `ready: true`.

### Tabel/kolom yang dipakai
`members(id,nip unique,nama,status,tanggal_bergabung,tanggal_keluar,catatan)`; `initial_setup(id=1,tahun_mulai,kas_tunai_awal,dana_sosial_awal,is_locked,locked_at)`;
`member_opening_capital(tahun,member_id,modal_awal,sumber='migrasi')`; `loans(sumber='migrasi', pokok=sisa_bulan*angsuran_pokok, tenor_bulan=sisa bulan, tanggal_mulai=31 Des tahun_mulai-1)`;
`bons(is_migrasi=true)`; view `v_loans`, `v_bons`. Penulisan hanya Bendahara (RLS); Super Admin & Ketua baca.

### Aturan penting
- Semua angka saldo awal = posisi 31 Des (tahun_mulai-1). Kunci hanya aktif jika Aktiva = Pasiva (Pasiva = modal + dana sosial).
- Setelah kunci: trigger DB menolak ubah/hapus data migrasi; tahun buku `tahun_mulai` dibuka; entri `saldo_awal` dana sosial dibuat.
- Anggota keluar belum ada UI (Bagian 3, `rpc_process_member_exit`).

### Menyambung ke 2B
`/pengaturan` (NAV masih `ready:false`): profil koperasi & pengurus, simpanan pokok/wajib (`simpanan_wajib_rates`), skema jasa (`jasa_schemes`, `jasa_scheme_ranges`, 1 aktif), biaya bon & jatuh tempo, pinalti, persentase SHU & pembulatan, bulan libur (`fiscal_years.bulan_libur`, Bendahara juga boleh). Tulis: Super Admin saja (kecuali bulan libur).


---
## Tambahan Bagian 2B (Pengaturan)
- **SQL baru:** `supabase/migrations/0004_settings_rpc.sql` → `rpc_create_scheme(...)`, `rpc_activate_scheme(id)` (Super Admin, atomik). **Jalankan 0004 di Supabase.** `fn_tutup_buku` kini = migration **0005** (Bagian 6).
- `src/features/pengaturan/actions.ts`: `saveKoperasi`, `savePengurus`, `saveSimpananPokok`, `addWajibRate`, `saveBon`, `savePinjaman` (tenor maks + pinalti), `saveShu`, `createScheme`, `activateScheme`, `deleteScheme`, `setBulanLibur` (Super Admin & Bendahara). Semua lain: Super Admin saja.
- Halaman `/pengaturan` (8 bagian) + `scheme-form.tsx` (klien; form skema berubah sesuai mode). Bendahara melihat mode baca + bulan libur. NAV `/pengaturan` `ready:true`.
- Helper baru: `num()` di action-result.ts; `formatBulan`, `NAMA_BULAN` di format.ts; `ActionForm` prop `hideSubmit`.
- Pengaturan yang dibaca bagian lain: `app_settings.simpanan_pokok_nominal` (setoran pokok anggota baru), `simpanan_wajib_rates` (nominal wajib per bulan; ambil rate dengan `berlaku_mulai <= awal bulan` terbaru), `biaya_jasa_bon` & `bon_jatuh_tempo_hari` (bon baru), `tenor_maks_bulan`, `pinalti_*` (pelunasan; RPC sudah memakainya), `jasa_schemes` aktif (RPC `rpc_create_loan`/`rpc_simulasi_pinjaman` memakainya), `fiscal_years.bulan_libur` (ditegakkan trigger).
- Range jasa bersifat [min, max): batas atas tidak termasuk.


---
## Tambahan Bagian 3 (Simpanan, Bon & Konversi)
Tidak ada migration baru (memakai RPC & trigger yang sudah ada).
### File
- `src/lib/format.ts`: + `todayJakarta()` (yyyy-mm-dd WIB)
- `src/features/simpanan/`: `labels.ts` (`JENIS_LABEL`, `JENIS_MANUAL`), `actions.ts`: `catatSetoranWajib` (massal, nominal dari `simpanan_wajib_rates`, bulan libur ditolak trigger), `createCapitalTx` (pokok/sukarela/tambahan/pengambilan; pengambilan <= modal berjalan), `deleteCapitalTx` (pengembalian anggota keluar tidak bisa dihapus), `processMemberExit` (RPC `rpc_process_member_exit`)
- `src/features/bon/actions.ts`: `createBon` (jasa & jatuh tempo bawaan dari settings), `lunasiBon` (insert `bon_settlements`, jasa = `bons.biaya_jasa`), `konversiBon` (RPC `rpc_convert_bon`, tenor manual), `deleteBon`
- Halaman: `/simpanan` (`page.tsx`, `wajib-batch.tsx` klien), `/bon` (`page.tsx`). NAV `/simpanan`, `/bon` `ready:true`.
### Aturan
- Tahun buku aktif = `fiscal_years` status terbuka terbaru; halaman simpanan menolak jika belum ada (data awal belum dikunci).
- Anggota keluar: modal dikembalikan = `v_member_capital.modal_sebelum_shu` tahun itu; tidak boleh ada pinjaman/bon aktif; tidak ikut SHU (dihitung hanya anggota aktif saat Tutup Buku).
- Bon: status diturunkan di `v_bons` (aktif / jatuh_tempo / lunas / dikonversi). Jasa bon diakui di tahun pelunasan (masuk "jasa bon" di luar SHU).
### Menyambung ke Bagian 4
`/pinjaman` (NAV masih `ready:false`): pakai `rpc_create_loan`, `rpc_preview_pelunasan`, `rpc_pelunasan_pinjaman`, `rpc_simulasi_pinjaman` (publik), `rpc_cek_saldo` (publik); view `v_loans`. Angsuran bulanan = insert `loan_payments` (jenis `angsuran`, `periode_bulan`, `pokok_dibayar`, `jasa_dibayar`); angsuran terakhir: `pokok_dibayar = sisa_pokok`. Pinjaman hasil konversi bon sudah muncul di `v_loans` (`sumber='konversi_bon'`).


---
## Tambahan Bagian 4 (Pinjaman, Angsuran, Pelunasan, Publik)
Tidak ada migration baru.
### File
- `src/features/pinjaman/actions.ts`: `createLoan` (RPC `rpc_create_loan`), `catatAngsuranBulanan` (massal; nominal dihitung server dari `v_loans`; angsuran terakhir = sisa pokok; hanya pinjaman dengan `tanggal_mulai` < tanggal 1 bulan tsb), `pelunasanPinjaman` (RPC `rpc_pelunasan_pinjaman`; kali ATAU nominal manual), `deletePayment`, `deleteLoan` (bukan migrasi, tanpa pembayaran)
- Halaman dashboard: `/pinjaman` (`page.tsx`, `loan-form.tsx` pratinjau jasa via RPC publik, `angsuran-batch.tsx`), `/pinjaman/[id]` (`page.tsx`, `pelunasan-form.tsx` pratinjau pinalti lokal). NAV `/pinjaman` `ready:true`.
- Publik (tanpa login): `/` (kalkulator, `components/calculator.tsx`, RPC `rpc_simulasi_pinjaman`), `/cek-saldo` (`components/cek-saldo-form.tsx`, RPC `rpc_cek_saldo`: NIP + PIN, batas 5 gagal/15 menit/NIP), `components/public-shell.tsx`.
### Aturan
- Angsuran pertama = bulan SETELAH tanggal mulai pinjaman (asumsi; ubah filter `tanggal_mulai < first` di page & action jika berbeda).
- Pelunasan: pinalti masuk `loan_payments.pinalti_jasa` (pos "Bagi Hasil Pelunasan Pinjaman"); angsuran bulan berjalan dicatat terpisah.
- Bulan libur: angsuran ditolak trigger & `sisa_bulan` tidak berkurang (dihitung dari jumlah baris angsuran).
### Menyambung ke Bagian 5
Pendapatan lain & pengeluaran: `other_incomes`, `expenses`, `expense_categories`; dana sosial: `social_fund_entries`/`v_dana_sosial` (jenis `penggunaan` untuk santunan; saldo_awal sudah dibuat saat kunci data awal); dashboard memakai `rpc_ringkasan(tahun)`. NAV: `/operasional`, `/dana-sosial`, `/laporan` masih `ready:false`; `/dashboard` diganti dengan data `rpc_ringkasan`.


---
## Tambahan Bagian 5A (akuntansi inti, berdasarkan Transaksi_Harian_2024.xlsx)
**Jalankan `supabase/migrations/0005_akuntansi_inti.sql`** (setelah 0001–0004).
### Perubahan model
- **Pinalti**: `app_settings.pinalti_dasar` ('persen_sisa_pokok' default 5% bila terbayar < batas 50%, 0 bila >=; atau 'kali_jasa'). Fungsi `fn_calc_pinalti`, `rpc_preview_pelunasan(p_loan, p_nilai)`, `rpc_pelunasan_pinjaman(p_loan, p_tanggal, p_nilai, p_pinalti_nominal)`. `loan_payments.pinalti_satuan` ('%' / '×').
- **Bon cicil**: tabel `bon_payments` (pokok_dibayar, jasa_dibayar) MENGGANTIKAN `bon_settlements` (data dimigrasikan). `v_bons` kini punya `pokok_terbayar`, `sisa`, `piutang`, `tanggal_terakhir`. Jasa bon bawaan hanya bila bayar setelah jatuh tempo & belum pernah dikenakan (`fn_default_jasa_bon`). `rpc_convert_bon` mengonversi SISA bon.
- **Tagihan anggota baru**: tabel `member_dues` (dibuat trigger `fn_create_member_dues` saat anggota ditambah setelah data awal dikunci: pokok + wajib mundur Jan..bulan bergabung, kecuali bulan libur). `v_member_dues.lunas` diturunkan dari `capital_transactions`. Hanya catatan piutang (bukan Aktiva/Modal).
- **Hutang SHU**: `shu_payouts.tanggal_dibayar` (null = hutang). Kas berkurang saat tanggal_dibayar (`v_kas_ledger`). Pembuatan baris oleh `fn_tutup_buku` (Bagian 6); pembayaran via aksi "Bayar SHU" (belum ada UI).
- **Perbarui pinjaman**: `rpc_preview_refinance`, `rpc_refinance_loan` (tutup pinjaman lama + pinalti, lunasi bon, pinjaman baru; dana diterima = pokok baru - kewajiban lama).
- `rpc_cek_saldo` (cicilan_ke, pokok_awal, jasa, sisa_jasa, riwayat, bon sisa, tagihan) dan `rpc_ringkasan` (neraca lengkap, pendapatan_bulanan, pendapatan_tahunan, tagihan_anggota) dibuat ulang.
### UI baru/ubah
`/dashboard` (posisi saat ini + keseimbangan, pendapatan berjalan & per tahun, tindakan cepat Bendahara), `/pinjaman/perbarui`, `/bon` (bayar sebagian), `/anggota/[id]` (tagihan setoran), `/simpanan` (batch memuat anggota baru yang punya tagihan bulan itu), `/pengaturan` bagian 6 (dasar pinalti), halaman publik `/cek-saldo` diperkaya. Komponen: `components/quick-actions.tsx`.
### Temuan data 2024 untuk migrasi (cek sebelum Kunci Data Awal)
Saldo akhir buku kas Rp135.223.381 vs kas neraca LPJ Rp166.511.713 (selisih Rp31.288.332); piutang Lampiran 1 mencampur pokok & pokok+jasa (perkiraan lebih besar ~Rp36,8 juta); pendapatan pelunasan di LPJ kurang Rp1.729.048 dibanding buku kas.


---
## Tambahan Bagian 5B (operasional, potongan gaji, laporan)
**Jalankan `supabase/migrations/0006_operasional_laporan.sql`** (setelah 0005). `fn_tutup_buku` kini = migration **0007** (Bagian 6).
### SQL baru
- `payroll_batches` + kolom `batch_id` pada `capital_transactions` & `loan_payments`; `fn_potongan_loans`, `fn_potongan_rows` (sumber tunggal tagihan bulanan), `rpc_preview_potongan`, `rpc_potongan_gaji` (atomik; selisih vs jumlah diterima wajib dijelaskan), `rpc_batalkan_potongan`.
- `rpc_catat_bank_bulanan` (+ `fn_ensure_category`), `rpc_buku_kas(tahun, bulan)` (uraian lengkap + `saldo_ledger_akhir` untuk cek integritas), `kas_reconciliations`, `rpc_saldo_kas(tanggal)`, `rpc_catat_rekonsiliasi`.
### UI baru
`/potongan-gaji`, `/operasional` (bank bulanan, pengeluaran, pendapatan lain, kategori), `/dana-sosial` (buku kas + santunan), `/laporan` (hub) dengan `buku-kas`, `rekonsiliasi`, `neraca`, `arus-kas`, `umur-piutang`, `kartu-anggota`. Komponen: `print-button`, `mobile-bar` (bilah bawah Bendahara di HP). NAV: + Potongan gaji; Operasional, Dana sosial, Laporan `ready:true`. Action: `features/operasional`, `features/potongan`, `features/laporan`.
### Menyambung ke Bagian 6
`fn_tutup_buku(tahun)` harus: hitung laba (pendapatan - pengeluaran; jasa bon di luar SHU dibagi rata ke anggota aktif), alokasi SHU (47,5/10/40/2,5), dana jasa 70% modal + 30% partisipasi jasa (hanya anggota aktif; jasa anggota keluar tetap pendapatan), pembulatan ke bawah (pecahan masuk modal), dana pengurus dibulatkan (sisa -> dana sosial `sisa_honor_pengurus`), isi `social_fund_entries` (`alokasi_shu`), buat `shu_payouts` (tanggal_dibayar NULL = hutang SHU), snapshot `closing_*`, set `app.closing='1'`, tutup `fiscal_years`, buka tahun berikutnya (`kas_awal` = kas akhir; `member_opening_capital` sumber 'tutup_buku' = modal akhir). Neraca tutup buku: Aktiva = Pasiva dengan Hutang SHU.


---
## Tambahan Bagian 5C (penyesuaian)
**Jalankan `supabase/migrations/0007_penyesuaian.sql`** (setelah 0006). `fn_tutup_buku` = migration **0008**.
- **Dana sosial**: tetap satu kas; dana sosial = dana terikat di Pasiva. Masuk (alokasi SHU, sisa honor) tanpa gerakan kas; keluar hanya lewat santunan (`social_fund_entries.penggunaan`). `createExpense` menolak kategori bernama santunan/sosial. Tampil **kas bebas** = kas - dana sosial - hutang SHU (`rpc_ringkasan.neraca.kas_bebas`).
- **Saldo awal**: kolom baru `initial_setup.hutang_shu_awal`, `hutang_pengurus_awal`, `selisih_awal` (+`selisih_awal_catatan`). `rpc_lock_initial_setup` (Bendahara/Super Admin; boleh kunci ulang) mengecek Aktiva = Modal + Dana sosial + Hutang SHU + Hutang pengurus + Selisih; membuat `shu_payouts` hutang (tahun = tahun_mulai-1, tanggal_dibayar NULL). `rpc_unlock_initial_setup(alasan)` khusus Super Admin (alasan >= 10 karakter, diaudit, ditolak bila ada tahun ditutup / hutang SHU awal sudah dibayar). Super Admin juga boleh mengisi/mengoreksi data migrasi (RLS `*_w_sa`). Pasiva di `rpc_ringkasan` memuat `selisih_saldo_awal`.
- **Potongan gaji**: `rpc_preview_potongan` kini mengembalikan SEMUA anggota aktif + `wajib_status` (tagih/sudah/belum_bergabung) + `angsuran_status`; UI menampilkan alasan bila wajib tidak muncul.
- **MoneyInput** (`components/money-input.tsx`): pemisah ribuan saat mengetik; kirim angka polos lewat input tersembunyi. Dipakai di semua isian nominal. `ActionForm` punya `onSuccess` dan me-reset anak lewat key.
- **Catat cepat**: `components/quick-entry.tsx` (dialog; tombol "+ Catat" di kanan bawah untuk Bendahara) + `features/quick/actions.ts` (`quickEntry` meneruskan ke aksi existing: bon baru/bayar bon, simpanan wajib/pokok/sukarela/tambahan/pengambilan, angsuran, pinjaman baru, pengeluaran, pendapatan, santunan). Data dimuat di `(dashboard)/layout.tsx` hanya untuk Bendahara.


---
## Tambahan Bagian 6A (Tutup Buku + Pelunasan pinjaman)
**Jalankan `supabase/migrations/0008_tutup_buku.sql`** (setelah 0007).
- SQL: `fn_hitung_tutup_buku` (tabel sementara `tmp_tb`), `rpc_preview_tutup_buku`, `rpc_tutup_buku`, `rpc_bayar_shu`, `rpc_batalkan_bayar_shu`.
- Algoritma (diuji cocok dengan LPJ 2024): SHU = pendapatan - pengeluaran; cadangan/pengurus/sosial = round(SHU x %), dana jasa = sisa; dana jasa 70% (modal anggota aktif) / 30% (partisipasi jasa = jasa angsuran + pinalti anggota aktif); jasa bon dibagi rata; hak dibulatkan ke bawah kelipatan Pengaturan, pecahan masuk modal; dana pengurus dibulatkan ke bawah, sisa honor -> dana sosial; selisih pembulatan antar-anggota (beberapa rupiah) dibebankan ke anggota berhak terbesar. Neraca setelah alokasi wajib seimbang, kalau tidak tutup buku ditolak.
- Efek tutup buku: `social_fund_entries` (alokasi_shu, sisa_honor_pengurus), `shu_payouts` (hutang SHU, tanggal_dibayar NULL), `closing_snapshots` + `closing_member_snapshots` (permanen), `fiscal_years` ditutup + tahun berikutnya dibuka (kas_awal = kas akhir), `member_opening_capital` sumber 'tutup_buku' (modal akhir anggota aktif).
- UI: `/tutup-buku` (pemeriksaan, pratinjau, tombol tutup dengan konfirmasi ketik tahun, pembayaran SHU & honor), `/tutup-buku/[tahun]` (hasil dibekukan), `/pinjaman/pelunasan` (menu pelunasan langsung per anggota; memakai `PelunasanForm`). NAV: item "Pelunasan pinjaman"; `canAccess` memakai awalan terpanjang; sidebar menandai hanya item terpanjang.
- Sisa: 6B = PDF LPJ (`@react-pdf/renderer`, route `/api/lpj/[tahun]/pdf`), memakai `closing_snapshots` + `closing_member_snapshots` + `settings.koperasi/pengurus`.


---
## Tambahan Bagian 6B (PDF LPJ)
Tidak ada migration baru. **Jalankan `npm install`** (dependensi baru `@react-pdf/renderer`); `next.config.mjs` memakai `serverExternalPackages`.
- `src/pdf/lpj-document.tsx`: dokumen A4 — sampul; laporan pengurus (organisasi, keanggotaan, permodalan, keuangan, usaha, penutup, tanda tangan); perubahan modal; rugi laba; neraca; penghitungan bagi hasil sesuai ART; dana sosial; Lampiran 1 (piutang pinjaman & bon), 2 (jasa per bulan, landscape), 3 (simpanan wajib per bulan, landscape), 4 (modal anggota + anggota keluar), 5 (bagi hasil per anggota). Data 100% dari `closing_snapshots` + `closing_member_snapshots` (laporan beku), nama koperasi & pengurus dari `snapshot.settings`.
- `src/app/api/lpj/[tahun]/pdf/route.tsx`: GET; login wajib; Super Admin, Bendahara, Ketua boleh unduh; 404 bila tahun belum ditutup.
- Halaman beku dipindah ke `/laporan/tutup-buku/[tahun]` (semua staf) dengan tombol "Unduh PDF LPJ"; `/laporan` memuat daftar tahun tertutup + tautan PDF; `/tutup-buku` juga menautkan PDF.
