# PROJECT_CONTEXT.md — Koperasi LPJ (diperbarui: akhir Bagian 1)

## Status
Bagian 1 (Setup & Auth) selesai. Berikutnya: Bagian 2 (Anggota, Saldo Awal & Settings).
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
