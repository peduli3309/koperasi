// Sumber tunggal untuk role, navigasi, dan akses rute.
// Aturan sebenarnya tetap ditegakkan oleh RLS di database; ini hanya lapisan UI/rute.
export type Role = "super_admin" | "bendahara" | "ketua";

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  bendahara: "Bendahara",
  ketua: "Ketua",
};

export const ALL_ROLES: Role[] = ["super_admin", "bendahara", "ketua"];
const ADMIN_BENDAHARA: Role[] = ["super_admin", "bendahara"];

export type NavGroup = "Utama" | "Data" | "Transaksi" | "Laporan" | "Administrasi";

export type NavItem = {
  href: string;
  label: string;
  group: NavGroup;
  roles: Role[];
  /** false = halaman belum dibuat (diaktifkan di bagian roadmap berikutnya) */
  ready: boolean;
};

export const NAV: NavItem[] = [
  { href: "/dashboard",   label: "Ringkasan",    group: "Utama",        roles: ALL_ROLES,       ready: true  },
  { href: "/anggota",     label: "Anggota",      group: "Data",         roles: ALL_ROLES,       ready: true  },
  { href: "/saldo-awal",  label: "Saldo awal",   group: "Data",         roles: ADMIN_BENDAHARA, ready: true  },
  { href: "/potongan-gaji", label: "Potongan gaji", group: "Transaksi", roles: ALL_ROLES, ready: true  },
  { href: "/simpanan",    label: "Simpanan",     group: "Transaksi",    roles: ALL_ROLES,       ready: true  },
  { href: "/bon",         label: "Bon",          group: "Transaksi",    roles: ALL_ROLES,       ready: true  },
  { href: "/pinjaman",    label: "Pinjaman",     group: "Transaksi",    roles: ALL_ROLES,       ready: true  },
  { href: "/pinjaman/pelunasan", label: "Pelunasan pinjaman", group: "Transaksi", roles: ["bendahara"], ready: true },
  { href: "/operasional", label: "Operasional",  group: "Transaksi",    roles: ALL_ROLES,       ready: true  },
  { href: "/dana-sosial", label: "Dana sosial",  group: "Transaksi",    roles: ALL_ROLES,       ready: true  },
  { href: "/laporan",     label: "Laporan",      group: "Laporan",      roles: ALL_ROLES,       ready: true  },
  { href: "/tutup-buku",  label: "Tutup buku",   group: "Laporan",      roles: ADMIN_BENDAHARA, ready: true  },
  { href: "/pengaturan",  label: "Pengaturan",   group: "Administrasi", roles: ADMIN_BENDAHARA, ready: true  },
  { href: "/pengguna",    label: "Pengguna",     group: "Administrasi", roles: ["super_admin"],  ready: true  },
];

export const NAV_GROUPS: NavGroup[] = ["Utama", "Data", "Transaksi", "Laporan", "Administrasi"];

const matches = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(href + "/");

/** Rute yang butuh login: semua rute di NAV + endpoint PDF LPJ. */
export function isProtectedPath(pathname: string): boolean {
  return NAV.some((n) => matches(pathname, n.href)) || pathname.startsWith("/api/lpj");
}

export function canAccess(role: Role, pathname: string): boolean {
  const item = NAV.filter((n) => matches(pathname, n.href)).sort((a, b) => b.href.length - a.href.length)[0];
  return item ? item.roles.includes(role) : true;
}

/** Hanya Bendahara yang boleh menulis transaksi (sama dengan RLS). */
export const canWriteTransactions = (role: Role) => role === "bendahara";
