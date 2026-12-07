/* eslint-disable @typescript-eslint/no-explicit-any */
import { Circle, Defs, Document, LinearGradient, Page, Path, Rect, Stop, StyleSheet, Svg, Text, View, Image } from "@react-pdf/renderer";

const rp = (n: unknown) => {
  const v = Math.round(Number(n ?? 0));
  return v < 0 ? `(${Math.abs(v).toLocaleString("id-ID")})` : v.toLocaleString("id-ID");
};
const pct = (v: unknown) => `${Number(v ?? 0).toString().replace(".", ",")}%`;
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const NAVY = "#0b2545";
const NAVY_LIGHT = "#153d6e";
const GOLD = "#eab308";
const GOLD_DARK = "#ca8a04";

const st = StyleSheet.create({
  page: { paddingTop: 46, paddingBottom: 44, paddingHorizontal: 52, fontSize: 9.5, fontFamily: "Helvetica", color: "#111", lineHeight: 1.42 },
  pageTight: { paddingTop: 36, paddingBottom: 40, paddingHorizontal: 40, fontSize: 8.5, fontFamily: "Helvetica", color: "#111", lineHeight: 1.35 },
  pageLand: { paddingTop: 28, paddingBottom: 34, paddingHorizontal: 28, fontSize: 7.5, fontFamily: "Helvetica", color: "#111", lineHeight: 1.25 },
  coverPage: { padding: 0, fontFamily: "Helvetica", backgroundColor: NAVY, position: "relative" },
  coverBody: { position: "relative", flexGrow: 1, paddingTop: 155, paddingHorizontal: 58, justifyContent: "flex-start" },
  kopWrap: { flexDirection: "row", alignItems: "center", borderBottomWidth: 2, borderBottomColor: "#111", paddingBottom: 8, marginBottom: 14 },
  kopText: { flex: 1, textAlign: "center", paddingLeft: 10 },
  kopRuleThin: { borderBottomWidth: 0.7, borderBottomColor: "#111", marginTop: -12, marginBottom: 14 },
  centerTitle: { textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 10.5, lineHeight: 1.35, marginBottom: 12 },
  secTitle: { fontFamily: "Helvetica-Bold", fontSize: 10, marginTop: 9, marginBottom: 4 },
  subSecTitle: { fontFamily: "Helvetica-Bold", fontSize: 9.5, marginTop: 4, marginBottom: 3, paddingLeft: 16 },
  pIndent: { textAlign: "justify", marginBottom: 6, textIndent: 28 },
  pBodyIndent: { textAlign: "justify", marginBottom: 6, paddingLeft: 16 },
  lampLabel: { textAlign: "right", fontSize: 8.5, marginBottom: 3 },
  lampTitle: { textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 9.5, marginBottom: 10 },
  muted: { color: "#4b5563", fontSize: 7.5 },
  pageNo: { position: "absolute", bottom: 18, left: 0, right: 0, textAlign: "center", fontSize: 7.5, color: "#555" },
  // Grid table styles
  tbl: { borderTopWidth: 1, borderLeftWidth: 0.7, borderRightWidth: 0.7, borderColor: "#111" },
  tblRow: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#111", alignItems: "stretch" },
  tblHead: { flexDirection: "row", borderBottomWidth: 0.7, borderColor: "#111", backgroundColor: "#f8fafc", alignItems: "stretch" },
  tblNumHead: { flexDirection: "row", borderBottomWidth: 1, borderColor: "#111", backgroundColor: "#f8fafc", alignItems: "stretch" },
  tblFoot: { flexDirection: "row", borderTopWidth: 0.8, borderBottomWidth: 1.2, borderColor: "#111", backgroundColor: "#f8fafc", alignItems: "stretch" },
  tblCell: { borderRightWidth: 0.5, borderColor: "#111", paddingVertical: 2.2, paddingHorizontal: 3, justifyContent: "center" },
  tblCellLast: { paddingVertical: 2.2, paddingHorizontal: 3, justifyContent: "center" },
  // Key-value financial statements (Pages 6 & 8)
  kvRow: { flexDirection: "row", alignItems: "flex-start", marginBottom: 2 },
  kvTotal: { flexDirection: "row", alignItems: "center", borderTopWidth: 0.8, borderTopColor: "#111", paddingTop: 2.5, marginTop: 2, marginBottom: 4 },
});

type Align = "left" | "right" | "center";
type Col = { w: number; a?: Align; bold?: boolean };
const L = (w: number, bold?: boolean): Col => ({ w, a: "left", bold });
const R = (w: number, bold?: boolean): Col => ({ w, a: "right", bold });
const C = (w: number, bold?: boolean): Col => ({ w, a: "center", bold });

const PageNo = () => (
  <Text
    style={st.pageNo}
    fixed
    render={({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) => `${pageNumber} / ${totalPages}`}
  />
);

/** Tabel bergaris penuh (kotak) lengkap dengan baris nomor kolom (1), (2), ... */
function GridTable({
  cols,
  head,
  colNums,
  rows,
  foot,
  fs = 7.5,
  headFs,
  py = 2,
}: {
  cols: Col[];
  head: string[];
  colNums?: string[];
  rows: (string | number)[][];
  foot?: (string | number)[];
  fs?: number;
  headFs?: number;
  py?: number;
}) {
  const renderRow = (cells: (string | number)[], style: any, boldRow: boolean, isHeader = false) => (
    <View style={style} wrap={false} fixed={isHeader}>
      {cells.map((v, i) => {
        const c = cols[i] ?? { w: 10, a: "left" };
        const isBold = boldRow || Boolean(c.bold);
        return (
          <View key={i} style={[i === cols.length - 1 ? st.tblCellLast : st.tblCell, { width: `${c.w}%`, paddingVertical: py }]}>
            <Text
              style={{
                fontSize: isHeader && headFs ? headFs : fs,
                textAlign: isHeader ? "center" : c.a ?? "left",
                fontFamily: isBold ? "Helvetica-Bold" : "Helvetica",
              }}
            >
              {v ?? ""}
            </Text>
          </View>
        );
      })}
    </View>
  );

  return (
    <View style={st.tbl}>
      {renderRow(head, st.tblHead, true, true)}
      {colNums && renderRow(colNums, st.tblNumHead, false, true)}
      {rows.map((r, idx) => (
        <View key={idx}>{renderRow(r, st.tblRow, false, false)}</View>
      ))}
      {foot && renderRow(foot, st.tblFoot, true, false)}
    </View>
  );
}

/** Baris 4-kolom untuk Laporan Perubahan Modal, Rugi Laba, & Bagi Hasil ART (halaman 6 & 8) */
function FinLine({
  label,
  mid = "",
  colon = ":",
  rpPrefix = "Rp.",
  val = "",
  indent = 0,
  bold = false,
  topRule = false,
  fs = 8.5,
}: {
  label: string;
  mid?: string;
  colon?: string;
  rpPrefix?: string;
  val?: string;
  indent?: number;
  bold?: boolean;
  topRule?: boolean;
  fs?: number;
}) {
  const font = bold ? "Helvetica-Bold" : "Helvetica";
  return (
    <View style={topRule ? st.kvTotal : st.kvRow} wrap={false}>
      <Text style={{ width: "54%", paddingLeft: indent, fontSize: fs, fontFamily: font }}>{label}</Text>
      <Text style={{ width: "18%", textAlign: "right", paddingRight: 6, fontSize: fs, fontFamily: font }}>{mid}</Text>
      <Text style={{ width: "3%", textAlign: "center", fontSize: fs, fontFamily: font }}>{val ? colon : ""}</Text>
      <Text style={{ width: "6%", fontSize: fs, fontFamily: font }}>{val ? rpPrefix : ""}</Text>
      <Text style={{ width: "19%", textAlign: "right", fontSize: fs, fontFamily: font }}>{val}</Text>
    </View>
  );
}

/** Lencana vektor koperasi (dipakai bila logo-koperasi.png tidak tersedia) */
function CooperativeBadge({ mono = false, size = 58 }: { mono?: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx="50" cy="50" r="46" fill={mono ? "#f3f4f6" : "#fff7ed"} stroke={mono ? "#374151" : GOLD} strokeWidth="4" />
      <Circle cx="50" cy="50" r="36" fill={mono ? "#e5e7eb" : "#ffffff"} stroke={mono ? "#4b5563" : "#b91c1c"} strokeWidth="2.5" />
      <Path d="M24 58 C24 38, 76 38, 76 58 Z" fill={mono ? "#4b5563" : "#15803d"} />
      <Rect x="46" y="55" width="8" height="20" fill={mono ? "#1f2937" : "#78350f"} />
      <Circle cx="50" cy="28" r="7" fill={mono ? "#1f2937" : GOLD} />
      <Path d="M20 75 Q50 88 80 75" fill="none" stroke={mono ? "#1f2937" : "#b91c1c"} strokeWidth="4" />
    </Svg>
  );
}

/** Latar sampul vektor bergelombang (Navy + Emas) agar cepat & konsisten tanpa aset eksternal */
function CoverDecor() {
  const dots: { x: number; y: number }[] = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) dots.push({ x: 330 + c * 15, y: 18 + r * 14 });
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) dots.push({ x: 18 + c * 15, y: 545 + r * 14 });
  return (
    <Svg fixed width="595" height="841" viewBox="0 0 595 842" preserveAspectRatio="none" style={{ position: "absolute", top: 0, left: 0 }}>
      <Defs>
        <LinearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor={NAVY} />
          <Stop offset="100%" stopColor="#071a33" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="595" height="842" fill="url(#bg)" />
      {/* Gelombang kanan atas */}
      <Path d="M410 0 C455 70, 520 110, 595 125 L595 0 Z" fill={GOLD} />
      <Path d="M440 0 C485 58, 540 92, 595 104 L595 0 Z" fill={GOLD_DARK} />
      {/* Aksen tengah kanan */}
      <Path d="M595 235 C495 265, 455 345, 520 420 L595 450 Z" fill={GOLD} />
      <Path d="M595 265 C515 295, 485 360, 545 430 L595 450 Z" fill={NAVY_LIGHT} />
      {/* Panel dekoratif kanan bawah + gelombang bawah */}
      <Path d="M245 780 C240 600, 345 480, 595 505 L595 842 L220 842 Z" fill={NAVY_LIGHT} />
      <Path d="M0 715 C165 775, 360 805, 595 745 L595 842 L0 842 Z" fill="#1d4ed8" opacity="0.55" />
      <Path d="M0 742 C155 795, 345 820, 595 775 L595 842 L0 842 Z" fill={GOLD} />
      <Path d="M350 842 C415 745, 470 675, 595 620 L595 842 Z" fill={GOLD} />
      <Path d="M395 842 C455 760, 505 705, 595 660 L595 842 Z" fill={GOLD_DARK} />
      {dots.map((d, idx) => (
        <Circle key={idx} cx={d.x} cy={d.y} r="1.8" fill="#ffffff" opacity="0.72" />
      ))}
    </Svg>
  );
}

export function LpjDocument({ snap, members, logoDataUrl }: { snap: any; members: any[]; logoDataUrl?: string | null }) {
  const tahun = snap.tahun;
  const S = snap.settings ?? {};
  const K = S.koperasi ?? {};
  const rl = snap.rugi_laba ?? {};
  const pend = rl.pendapatan ?? {};
  const sh = snap.shu ?? {};
  const alok = sh.alokasi ?? {};
  const dj = sh.dana_jasa ?? {};
  const pg = sh.pengurus ?? {};
  const pm = snap.perubahan_modal ?? {};
  const n = snap.neraca ?? {};
  const ds: any[] = snap.dana_sosial ?? [];
  const bons: any[] = snap.piutang_bon ?? [];

  const aktif = members.filter((m) => !m.is_keluar);
  const keluar = members.filter((m) => m.is_keluar);
  const nBaru = pm.anggota_baru?.length ?? 0;
  const nKeluar = pm.anggota_keluar?.length ?? 0;
  const akhir = aktif.length;
  const awal = akhir - nBaru + nKeluar;

  const peng = (j: string) => (S.pengurus ?? []).find((p: any) => p.jabatan === j);
  const nm = (j: string) => peng(j)?.nama ?? "........................";
  const namaKop = K.nama ?? 'KPRI "PEDULI"';
  const instansi = K.instansi ?? "";
  const kota = K.kota_ttd ?? "Boyolali";
  const tglTtd = `${kota}, 31 Desember ${tahun}`;

  const loansOf = (m: any): any[] => m.piutang ?? [];
  const totalPiutang = aktif.reduce((a, m) => a + loansOf(m).reduce((b, l) => b + Number(l.sisa_pokok ?? 0), 0), 0);
  const totalBon = bons.reduce((a, b) => a + Number(b.sisa ?? 0), 0);

  const modalMasukTotal =
    Number(pm.shu_disertakan ?? 0) +
    Number(pm.pecahan ?? 0) +
    Number(pm.simpanan_pokok ?? 0) +
    Number(pm.simpanan_wajib ?? 0) +
    Number(pm.simpanan_sukarela ?? 0) +
    Number(pm.tambahan_modal ?? 0);
  const modalKeluarTotal = Number(pm.pengambilan_modal ?? 0) + Number(pm.modal_dikembalikan ?? 0);

  // Pasiva itemized rows (selalu seimbang dengan total_pasiva di neraca)
  const pasivaRows: [string, string, string][] = [
    ["1", "Modal Anggota", rp(n.modal_anggota)],
    ["2", "Dana Sosial (Terikat)", rp(n.dana_sosial)],
    ["3", "Hutang SHU & Honor Pengurus", rp(n.hutang_shu)],
    ...(Number(n.selisih_saldo_awal ?? 0) !== 0 ? [["4", "Selisih Saldo Awal", rp(n.selisih_saldo_awal)] as [string, string, string]] : []),
  ];
  const aktivaRows: [string, string, string][] = [
    ["1", "KAS", ""],
    ["", "- Kas Tunai & Bank", rp(n.kas)],
    ["", "- Piutang Bon", rp(n.piutang_bon)],
    ["2", "PIUTANG", ""],
    ["", "- Piutang Pinjaman (Sisa Pokok)", rp(n.piutang_pinjaman)],
  ];
  const neracaRowCount = Math.max(aktivaRows.length, pasivaRows.length);

  // Lampiran 1 rows (semua anggota aktif; anggota dengan >1 pinjaman tampil per pinjaman)
  const lamp1Rows: (string | number)[][] = aktif.flatMap((m, i) => {
    const ls = loansOf(m);
    if (ls.length === 0) return [[i + 1, m.nama, 0, 0, 0]];
    return ls.map((l, li) => [li === 0 ? i + 1 : "", li === 0 ? m.nama : `${m.nama} (pinjaman ${li + 1})`, Number(l.sisa_bulan ?? 0), rp(l.angsuran_pokok), rp(l.sisa_pokok)]);
  });

  // Lampiran 2 helpers
  const allMembers = [...aktif, ...keluar];
  const jasaLine = (m: any, i: number | string) => {
    const j = m.jasa_bulanan ?? {};
    const b = (j.bulanan ?? []) as number[];
    const tot = b.reduce((a, v) => a + Number(v ?? 0), 0) + Number(j.pelunasan ?? 0) + Number(j.bon ?? 0);
    return [i, m.nama, ...Array.from({ length: 12 }, (_, k) => (Number(b[k]) ? rp(b[k]) : "0")), Number(j.pelunasan) ? rp(j.pelunasan) : "0", Number(j.bon) ? rp(j.bon) : "0", rp(tot)] as (string | number)[];
  };
  const sumJasa = (list: any[], k: number) => list.reduce((a, m) => a + Number((m.jasa_bulanan?.bulanan ?? [])[k] ?? 0), 0);
  const sumJasaPel = (list: any[]) => list.reduce((a, m) => a + Number(m.jasa_bulanan?.pelunasan ?? 0), 0);
  const sumJasaBon = (list: any[]) => list.reduce((a, m) => a + Number(m.jasa_bulanan?.bon ?? 0), 0);
  const sumJasaAll = (list: any[]) => Array.from({ length: 12 }, (_, k) => sumJasa(list, k)).reduce((a, v) => a + v, 0) + sumJasaPel(list) + sumJasaBon(list);

  // Lampiran 3 helpers
  const wajibLine = (m: any, i: number | string) => {
    const b = (m.wajib_bulanan?.bulanan ?? []) as number[];
    return [i, m.nama, ...Array.from({ length: 12 }, (_, k) => (Number(b[k]) ? rp(b[k]) : "0")), rp(m.wajib_bulanan?.total ?? 0)] as (string | number)[];
  };
  const sumWajib = (list: any[], k: number) => list.reduce((a, m) => a + Number((m.wajib_bulanan?.bulanan ?? [])[k] ?? 0), 0);
  const sumWajibTot = (list: any[]) => list.reduce((a, m) => a + Number(m.wajib_bulanan?.total ?? 0), 0);

  // Lampiran 4 helpers
  const modalLine = (m: any, i: number | string) => {
    const d = m.modal ?? {};
    const tambahDanPokok = Number(d.simpanan_pokok ?? 0) + Number(d.tambahan_modal ?? 0);
    return [
      i,
      m.nama,
      rp(d.modal_awal),
      rp(d.simpanan_wajib),
      rp(d.simpanan_sukarela),
      rp(tambahDanPokok),
      rp(d.pengambilan_modal),
      rp(d.modal_sebelum_shu),
      rp(d.shu_disertakan),
      rp(d.pecahan),
      rp(m.modal_akhir),
    ] as (string | number)[];
  };
  const sumModal = (list: any[], fn: (m: any) => number) => rp(list.reduce((a, m) => a + fn(m), 0));

  const pengLetters = "abcdefghijklmnopqrstuvwxyz";
  const pengeluaranList: any[] = rl.pengeluaran ?? [];

  return (
    <Document title={`LPJ ${namaKop} ${tahun}`} author={namaKop}>
      {/* HALAMAN 1: SAMPUL */}
      <Page size="A4" style={st.coverPage}>
        <CoverDecor />
        <View style={{ position: "absolute", top: 44, left: 56 }}>
          {logoDataUrl ? <Image src={logoDataUrl} style={{ width: 64, height: 64, objectFit: "contain" }} /> : <CooperativeBadge size={64} />}
        </View>
        <View style={st.coverBody}>
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 21, color: GOLD, lineHeight: 1.25 }}>LAPORAN PERTANGGUNGJAWABAN</Text>
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 21, color: GOLD, marginBottom: 22 }}>PENGURUS</Text>
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 30, color: "#ffffff", marginBottom: 14 }}>{namaKop}</Text>
          {Boolean(instansi) && <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 16, color: GOLD, marginBottom: 30 }}>{instansi.toUpperCase()}</Text>}
          <Text style={{ fontFamily: "Helvetica", fontSize: 26, color: "#ffffff" }}>{tahun}</Text>
        </View>
      </Page>

      {/* HALAMAN 2: KOP SURAT + PEMBUKAAN + BIDANG ORGANISASI */}
      <Page size="A4" style={st.page}>
        <View style={st.kopWrap}>
          <View style={{ width: 62, alignItems: "center" }}>
            {logoDataUrl ? <Image src={logoDataUrl} style={{ width: 54, height: 54, objectFit: "contain" }} /> : <CooperativeBadge mono size={54} />}
          </View>
          <View style={st.kopText}>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 12.5 }}>{`${namaKop} ${instansi}`.trim().toUpperCase()}</Text>
            {Boolean(K.badan_hukum) && <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 10, marginTop: 1 }}>Badan Hukum No. {K.badan_hukum}</Text>}
            {Boolean(K.alamat) && <Text style={{ fontSize: 9, marginTop: 2 }}>{K.alamat}{K.telepon ? ` Telp. ${K.telepon}` : ""}</Text>}
          </View>
        </View>
        <View style={st.kopRuleThin} />

        <Text style={st.centerTitle}>
          {`LAPORAN PERTANGGUNGJAWABAN PENGURUS ${namaKop.toUpperCase()}`}
          {instansi ? `\n${instansi.toUpperCase()}` : ""}
          {`\nTUTUP BUKU TAHUN ${tahun}`}
        </Text>

        <Text style={{ marginBottom: 6 }}>Assalamu&apos;alaikum Wr. Wb.</Text>
        <Text style={st.pIndent}>
          Puji syukur kami panjatkan ke hadirat Tuhan Yang Maha Esa atas rahmat dan hidayah-Nya sehingga pada kesempatan yang berbahagia ini kita dapat mengikuti Rapat Anggota Tahunan (RAT) {namaKop} {instansi} tutup buku tahun {tahun} dalam keadaan sehat dan sejahtera.
        </Text>
        <Text style={st.pIndent}>
          Sesuai dengan Undang-Undang Republik Indonesia No. 25 Tahun 1992 tentang Perkoperasian serta Anggaran Dasar dan Anggaran Rumah Tangga {namaKop}, pengurus menyampaikan laporan pertanggungjawaban atas seluruh kegiatan pengelolaan usaha koperasi selama tahun buku {tahun}.
        </Text>
        <Text style={st.pIndent}>
          Pengurus memohon maaf yang sebesar-besarnya kepada seluruh anggota apabila dalam memberikan pelayanan masih terdapat kekurangan dan belum sepenuhnya memenuhi harapan bersama.
        </Text>
        <Text style={{ marginBottom: 8 }}>
          Selanjutnya kami laporkan pertanggungjawaban Pengurus pada tutup buku tahun {tahun} secara garis besar sebagai berikut:
        </Text>

        <Text style={st.secTitle}>I.   Bidang Organisasi</Text>
        <Text style={st.subSecTitle}>1.   Kepengurusan</Text>
        <View style={{ paddingLeft: 34, marginBottom: 6 }}>
          {[
            ["Pengawas", nm("pengawas")],
            ["Ketua", nm("ketua")],
            ["Sekretaris", nm("sekretaris")],
            ["Bendahara", nm("bendahara")],
          ].map(([j, v]) => (
            <View key={j} style={{ flexDirection: "row", marginBottom: 2 }}>
              <Text style={{ width: 120 }}>{j}</Text>
              <Text style={{ width: 12 }}>:</Text>
              <Text>{v}</Text>
            </View>
          ))}
        </View>

        <Text style={st.subSecTitle}>2.   Keanggotaan</Text>
        <View style={{ paddingLeft: 34 }}>
          {[
            [`Jumlah anggota awal tahun ${tahun}`, `${awal} Orang`],
            [`Jumlah anggota baru tahun ${tahun}`, `${nBaru} Orang`],
            [`Jumlah anggota keluar tahun ${tahun}`, `${nKeluar} Orang`],
            [`Jumlah anggota akhir tahun ${tahun}`, `${akhir} Orang`],
          ].map(([lbl, v]) => (
            <View key={lbl} style={{ flexDirection: "row", marginBottom: 2 }}>
              <Text style={{ width: 200 }}>{lbl}</Text>
              <Text style={{ width: 12 }}>:</Text>
              <Text>{v}</Text>
            </View>
          ))}
        </View>
        <PageNo />
      </Page>

      {/* HALAMAN 3: BIDANG II - V */}
      <Page size="A4" style={st.page}>
        <Text style={st.secTitle}>II.   Bidang Permodalan</Text>
        <Text style={st.pBodyIndent}>
          Permodalan {namaKop} bersumber dari kemampuan sendiri, yaitu simpanan pokok, simpanan wajib, simpanan sukarela, tambahan modal anggota, serta sebagian Sisa Hasil Usaha (SHU) yang disertakan sebagai modal. Modal awal tahun sebesar Rp{rp(pm.modal_awal)}, modal masuk sebesar Rp{rp(modalMasukTotal)}, modal keluar sebesar Rp{rp(modalKeluarTotal)}, sehingga modal akhir tahun {tahun} menjadi Rp{rp(pm.modal_akhir)}.
        </Text>

        <Text style={st.secTitle}>III.   Bidang Perbendaharaan dan Keuangan</Text>
        <Text style={st.pBodyIndent}>
          Pengelolaan keuangan dilakukan menggunakan prinsip efisien, efektif, transparan, dan mudah dipahami. Seluruh transaksi harian dibukukan secara sistematis dengan posisi kas dan bank akhir tahun sebesar Rp{rp(n.kas)} (termasuk dana terikat dana sosial Rp{rp(n.dana_sosial)} dan hutang SHU/honor Rp{rp(n.hutang_shu)}).
        </Text>

        <Text style={st.secTitle}>IV.   Bidang Usaha</Text>
        <Text style={st.pBodyIndent}>Usaha koperasi berupa layanan simpan pinjam dan bon jangka pendek untuk anggota.</Text>
        <Text style={st.pBodyIndent}>
          Secara garis besar kinerja usaha tahun {tahun}: total piutang pinjaman pada akhir tahun sebesar Rp{rp(n.piutang_pinjaman)} dan piutang bon sebesar Rp{rp(n.piutang_bon)}. Total pendapatan usaha sebesar Rp{rp(rl.total_pendapatan)} dan pengeluaran sebesar Rp{rp(rl.total_pengeluaran)}, sehingga diperoleh Sisa Hasil Usaha (SHU) bersih sebesar Rp{rp(rl.shu_bersih)} (di luar jasa bon Rp{rp(rl.jasa_bon_di_luar_shu)} yang dibagi rata ke anggota aktif).
        </Text>

        <Text style={st.secTitle}>V.   Penutup</Text>
        <Text style={st.pBodyIndent}>
          Demikian laporan pertanggungjawaban pengurus untuk tutup buku tahun {tahun}. Selanjutnya laporan ini kami sampaikan untuk mendapat tanggapan, pencermatan, musyawarah, serta pengesahan dari seluruh anggota yang hadir demi kemajuan bersama.
        </Text>
        <Text style={st.pBodyIndent}>
          Apabila terdapat kekurangan dalam penyajian laporan ini, segenap pengurus memohon maaf yang sebesar-besarnya serta mengharapkan kritik dan saran yang membangun demi perbaikan di masa mendatang.
        </Text>
        <Text style={{ paddingLeft: 16, marginTop: 8 }}>Wassalamu&apos;alaikum Wr. Wb.</Text>
        <PageNo />
      </Page>

      {/* HALAMAN 4: LEMBAR TANDA TANGAN PENGURUS */}
      <Page size="A4" style={st.page}>
        <Text style={{ textAlign: "right", marginTop: 10, marginBottom: 24 }}>{tglTtd}</Text>
        <Text style={{ textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 10.5, paddingLeft: 120 }}>{`PENGURUS ${namaKop.toUpperCase()}`}</Text>
        {Boolean(instansi) && <Text style={{ textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 10.5, paddingLeft: 120, marginBottom: 38 }}>{instansi.toUpperCase()}</Text>}

        <View style={{ paddingLeft: 64 }}>
          {[
            ["1.", "Pengawas", nm("pengawas")],
            ["2.", "Ketua", nm("ketua")],
            ["3.", "Sekretaris", nm("sekretaris")],
            ["4.", "Bendahara", nm("bendahara")],
          ].map(([no, jab, nama]) => (
            <View key={jab} style={{ flexDirection: "row", alignItems: "flex-end", marginBottom: 42 }}>
              <Text style={{ width: 22 }}>{no}</Text>
              <Text style={{ width: 88 }}>{jab}</Text>
              <Text style={{ width: 12 }}>:</Text>
              <Text style={{ width: 155 }}>{nama}</Text>
              <Text style={{ width: 140, textAlign: "center" }}>( ................................. )</Text>
            </View>
          ))}
        </View>
        <PageNo />
      </Page>

      {/* HALAMAN 5: SUSUNAN ACARA RAT */}
      <Page size="A4" style={st.page}>
        <Text style={{ textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 11.5, marginTop: 18 }}>
          {`SUSUNAN ACARA RAT ${namaKop.toUpperCase()}`}
        </Text>
        {Boolean(instansi) && <Text style={{ textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 11, marginTop: 2 }}>{instansi.toUpperCase()}</Text>}
        <Text style={{ textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 11, marginTop: 2, marginBottom: 14 }}>{`TUTUP BUKU TAHUN ${tahun}`}</Text>
        <View style={{ borderBottomWidth: 2.5, borderBottomColor: "#111", marginBottom: 18 }} />

        <Text style={st.secTitle}>I.   Pembukaan</Text>
        <View style={{ paddingLeft: 28, marginBottom: 8 }}>
          <Text style={{ marginBottom: 4 }}>1.  Pembukaan RAT Tutup Buku {tahun}</Text>
          <Text style={{ marginBottom: 4 }}>2.  Pembacaan Do&apos;a</Text>
          <Text style={{ marginBottom: 4 }}>3.  Sambutan Pembina / Kepala {instansi || "Instansi"}</Text>
        </View>

        <Text style={st.secTitle}>II.   Rapat Anggota Tahunan</Text>
        <View style={{ paddingLeft: 28, marginBottom: 8 }}>
          <Text style={{ marginBottom: 4 }}>1.  Pengesahan Tata Tertib</Text>
          <Text style={{ marginBottom: 4 }}>2.  Laporan Pertanggungjawaban Pengurus Tutup Buku Tahun {tahun}</Text>
          <Text style={{ marginBottom: 4 }}>3.  Pembahasan Umum Program Kerja dan Rencana Kerja</Text>
          <Text style={{ marginBottom: 4 }}>4.  Pengesahan Laporan dan Program Kerja Pengurus</Text>
          <Text style={{ marginBottom: 4 }}>5.  Pembagian Sisa Hasil Usaha (SHU) Tahun {tahun}</Text>
          <Text style={{ marginBottom: 4 }}>6.  Pembacaan Keputusan Rapat &amp; Penutup</Text>
        </View>

        <Text style={st.secTitle}>III.   Istirahat / Ramah Tamah</Text>
        <PageNo />
      </Page>

      {/* HALAMAN 6: IV. PERUBAHAN MODAL & V. RUGI LABA */}
      <Page size="A4" style={st.pageTight}>
        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9.5 }}>{`IV.   Laporan Perubahan Modal ${namaKop} ${instansi}`.trim()}</Text>
        <Text style={{ fontSize: 8.5, paddingLeft: 22, marginBottom: 6 }}>( Per 31 Desember {tahun} )</Text>
        <View style={{ paddingLeft: 18, marginBottom: 14 }}>
          <FinLine label={`A. Modal awal tahun ${tahun}`} bold val={rp(pm.modal_awal)} />
          <FinLine label={`B. Modal Masuk Tahun ${tahun}`} bold val={rp(modalMasukTotal)} />
          <FinLine label={`a. Sisa hasil usaha ${tahun}`} indent={12} mid={rp(rl.shu_bersih)} colon="" />
          <FinLine label={`▪ disertakan ${pct(S.shu_pct_cadangan)}`} indent={22} val={rp(pm.shu_disertakan)} />
          <FinLine label="▪ Bagi Hasil disertakan (pecahan)" indent={22} val={rp(pm.pecahan)} />
          <FinLine label="b. Simpanan pokok (Anggota Baru)" indent={12} val={rp(pm.simpanan_pokok)} />
          {(pm.anggota_baru ?? []).map((a: any, idx: number) => (
            <FinLine key={idx} label={`▪ ${a.nama}`} indent={22} mid={rp(a.nominal)} colon="" rpPrefix="" />
          ))}
          <FinLine label={`c. Simpanan Wajib ${tahun}`} indent={12} val={rp(pm.simpanan_wajib)} />
          <FinLine label="d. Simpanan Sukarela" indent={12} val={rp(pm.simpanan_sukarela)} />
          <FinLine label="e. Tambahan modal anggota" indent={12} val={rp(pm.tambahan_modal)} />

          <FinLine label={`C. Modal Keluar Tahun ${tahun}`} bold val={rp(modalKeluarTotal)} />
          {Number(pm.pengambilan_modal ?? 0) > 0 && <FinLine label="▪ Pengambilan modal anggota" indent={14} mid={rp(pm.pengambilan_modal)} colon="" />}
          {(pm.anggota_keluar ?? []).map((a: any, idx: number) => (
            <FinLine key={idx} label={`${idx + 1}. ${a.nama}`} indent={14} mid={rp(a.nominal)} colon="" />
          ))}
          <FinLine label="Jumlah Modal Akhir ( A + B - C )" bold topRule val={rp(pm.modal_akhir)} />
        </View>

        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9.5 }}>{`V.   Laporan Rugi Laba ${namaKop} ${instansi}`.trim()}</Text>
        <Text style={{ fontSize: 8.5, paddingLeft: 22, marginBottom: 6 }}>( Periode 1 Januari {tahun} s/d 31 Desember {tahun} )</Text>
        <View style={{ paddingLeft: 18 }}>
          <FinLine label="1. Pendapatan" bold />
          <FinLine label="a. Bagi Hasil Pinjaman" indent={14} val={rp(pend.bagi_hasil_pinjaman)} />
          <FinLine label="b. Bagi Hasil Pelunasan Pinjaman" indent={14} val={rp(pend.bagi_hasil_pelunasan)} />
          <FinLine label="c. Bagi Hasil dari Rekening Bank" indent={14} val={rp(pend.bagi_hasil_bank)} />
          {Number(pend.pendapatan_lain ?? 0) > 0 && <FinLine label="d. Pendapatan Lain" indent={14} val={rp(pend.pendapatan_lain)} />}
          <FinLine label="Jumlah Pendapatan" indent={14} bold topRule val={rp(rl.total_pendapatan)} />

          <FinLine label="2. Pengeluaran" bold />
          {pengeluaranList.length === 0 ? (
            <FinLine label="a. Tidak ada pengeluaran" indent={14} val="0" />
          ) : (
            pengeluaranList.map((p: any, idx: number) => (
              <FinLine key={idx} label={`${pengLetters[idx] ?? idx + 1}. ${p.kategori}`} indent={14} val={rp(p.total)} />
            ))
          )}
          <FinLine label="Jumlah Pengeluaran" indent={14} bold topRule val={rp(rl.total_pengeluaran)} />

          <FinLine
            label={`Laba bersih / Bagi Hasil tahun ${tahun} (Rp ${rp(rl.total_pendapatan)} - Rp ${rp(rl.total_pengeluaran)})`}
            bold
            topRule
            val={rp(rl.shu_bersih)}
          />
          <Text style={{ ...st.muted, marginTop: 4 }}>
            Catatan: Jasa bon sebesar Rp{rp(rl.jasa_bon_di_luar_shu)} berada di luar SHU dan dibagi rata kepada anggota aktif.
          </Text>
        </View>
        <PageNo />
      </Page>

      {/* HALAMAN 7: VI. NERACA (FORMAT T-ACCOUNT KOTAK PENUH) */}
      <Page size="A4" style={st.pageTight}>
        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 10 }}>{`VI.   Neraca ${namaKop} ${instansi}`.trim()}</Text>
        <Text style={{ fontSize: 9, paddingLeft: 24, marginBottom: 10 }}>( Per 31 Desember {tahun} )</Text>

        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4, paddingHorizontal: 2 }}>
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9 }}>AKTIVA</Text>
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9 }}>PASIVA</Text>
        </View>

        <GridTable
          cols={[C(6), L(28), R(16), C(6), L(28), R(16)]}
          head={["No", "Uraian", "Jumlah (Rp )", "No", "Uraian", "Jumlah (Rp )"]}
          colNums={["(1)", "(2)", "(3)", "(4)", "(5)", "(6)"]}
          fs={8.2}
          py={3.5}
          rows={Array.from({ length: neracaRowCount }, (_, i) => {
            const a = aktivaRows[i] ?? ["", "", ""];
            const p = pasivaRows[i] ?? ["", "", ""];
            return [a[0], a[1], a[2], p[0], p[1], p[2]];
          })}
          foot={["", "Jumlah Aktiva", rp(n.total_aktiva), "", "Jumlah Pasiva", rp(n.total_pasiva)]}
        />

        <Text style={{ ...st.muted, marginTop: 6 }}>
          Keterangan: Piutang pinjaman adalah sisa pokok. Kas bersifat satu (tunai dan bank); dana sosial terikat dan hutang SHU/honor berada di dalam kas. Modal awal tahun Rp{rp(pm.modal_awal)}, modal masuk Rp{rp(modalMasukTotal)}, modal keluar Rp{rp(modalKeluarTotal)}, sehingga modal akhir Rp{rp(pm.modal_akhir)}.
        </Text>

        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 42, paddingHorizontal: 36 }} wrap={false}>
          <View style={{ width: "40%", alignItems: "center" }}>
            <Text style={{ marginBottom: 46 }}>Ketua,</Text>
            <Text>( {nm("ketua")} )</Text>
          </View>
          <View style={{ width: "44%", alignItems: "center" }}>
            <Text>{tglTtd}</Text>
            <Text style={{ marginBottom: 34 }}>Bendahara,</Text>
            <Text>( {nm("bendahara")} )</Text>
          </View>
        </View>
        <PageNo />
      </Page>

      {/* HALAMAN 8: VII. PENGHITUNGAN BAGI HASIL SESUAI ART */}
      <Page size="A4" style={st.pageTight}>
        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 10 }}>{`VII.  Penghitungan Bagi Hasil sesuai ART`}</Text>
        <Text style={{ fontSize: 9, paddingLeft: 24, marginBottom: 14 }}>( Per 31 Desember {tahun} )</Text>

        <View style={{ paddingLeft: 12 }}>
          <FinLine label="Bagi Hasil (SHU Bersih)" bold val={rp(sh.shu_bersih)} fs={9} />
          <FinLine label="Dana Cadangan (Disertakan untuk modal)" indent={18} mid={`${pct(S.shu_pct_cadangan)} :  Rp`} colon="" rpPrefix="" val={rp(alok.cadangan)} fs={8.8} />
          <FinLine label="Dana Pengurus" indent={18} mid={`${pct(S.shu_pct_pengurus)} :  Rp`} colon="" rpPrefix="" val={rp(alok.pengurus)} fs={8.8} />
          <FinLine label="Dana Jasa Anggota" indent={18} mid={`${pct(S.shu_pct_jasa_anggota)} :  Rp`} colon="" rpPrefix="" val={rp(alok.jasa_anggota)} fs={8.8} />
          <FinLine label="Dana Sosial" indent={18} mid={`${pct(S.shu_pct_sosial)} :  Rp`} colon="" rpPrefix="" val={rp(alok.sosial)} fs={8.8} />

          <View style={{ height: 14 }} />
          <FinLine label="Dana Jasa Anggota" bold val={rp(alok.jasa_anggota)} fs={9} />
          <FinLine label="Dibagikan" indent={18} mid="100% :  Rp" colon="" rpPrefix="" val={rp(alok.jasa_anggota)} fs={8.8} />

          <View style={{ height: 14 }} />
          <FinLine label="Dana Jasa Anggota Dibagikan" bold val={rp(alok.jasa_anggota)} fs={9} />
          <FinLine label="Atas Dasar Simpanan Pokok dan Wajib" indent={18} mid={`${pct(S.jasa_pct_modal)} :  Rp`} colon="" rpPrefix="" val={rp(dj.modal)} fs={8.8} />
          <FinLine label="Atas Dasar Besaran Partisipasi Usaha (Jasa)" indent={18} mid={`${pct(S.jasa_pct_partisipasi)} :  Rp`} colon="" rpPrefix="" val={rp(dj.partisipasi)} fs={8.8} />

          <View style={{ height: 14 }} />
          <FinLine label="Bunga / Jasa Bon (Dibagi rata untuk anggota aktif)" bold rpPrefix="Rp" colon="" val={rp(dj.bon)} fs={9} />

          <View style={{ height: 16 }} />
          <FinLine label="Rincian Realisasi Pembagian & Pembulatan" bold fs={9} />
          <FinLine label="Dana Pengurus Dibayarkan" indent={18} val={rp(pg.dibayar)} fs={8.8} />
          <FinLine label="Sisa Honor Pengurus (masuk Dana Sosial)" indent={18} val={rp(pg.sisa_honor)} fs={8.8} />
          <FinLine label={`Dibagikan Tunai ke Anggota (kelipatan Rp${rp(sh.pembulatan_kelipatan)})`} indent={18} val={rp(sh.total_diterima)} fs={8.8} />
          <FinLine label="Pecahan Pembulatan (disertakan ke modal anggota)" indent={18} val={rp(sh.total_pecahan)} fs={8.8} />
        </View>
        <PageNo />
      </Page>

      {/* HALAMAN 9: LAMPIRAN 1 - PIUTANG PINJAMAN */}
      <Page size="A4" style={st.pageTight}>
        <Text style={st.lampLabel}>Lampiran 1</Text>
        <Text style={st.lampTitle}>PIUTANG PER 31 DESEMBER {tahun}</Text>
        <GridTable
          cols={[C(7), L(39), R(14), R(20), R(20, true)]}
          head={["No.", "N a m a", "Sisa jumlah bulan", "Angsuran Pokok / bln", "Jumlah Sisa Pokok (Rp)"]}
          colNums={["(1)", "(2)", "(3)", "(4)", "(5)"]}
          fs={7.3}
          py={1.8}
          rows={lamp1Rows}
          foot={["", "Jumlah", "", "", rp(totalPiutang)]}
        />
        <PageNo />
      </Page>

      {/* HALAMAN 10: LAMPIRAN 2 - JASA DARI ANGGOTA (LANDSCAPE) */}
      <Page size="A4" orientation="landscape" style={st.pageLand}>
        <Text style={st.lampLabel}>Lampiran 2</Text>
        <Text style={st.lampTitle}>JASA DARI ANGGOTA TA {tahun}</Text>
        <GridTable
          cols={[C(3), L(15.6), ...BULAN.map(() => R(5.05)), R(6.8), R(5.5), R(8.5, true)]}
          head={["No", "N a m a", ...BULAN, "Pelunasan Pinjaman", "Jasa Bon", "Jumlah"]}
          colNums={["(1)", "(1)", ...Array.from({ length: 15 }, (_, k) => `(${k + 2})`)]}
          fs={6.2}
          headFs={6}
          py={1.4}
          rows={aktif.map((m, i) => jasaLine(m, i + 1))}
          foot={["", "Jumlah", ...Array.from({ length: 12 }, (_, k) => rp(sumJasa(aktif, k))), rp(sumJasaPel(aktif)), rp(sumJasaBon(aktif)), rp(sumJasaAll(aktif))]}
        />
        {keluar.length > 0 && (
          <View style={{ marginTop: 10 }} wrap={false}>
            <GridTable
              cols={[C(3), L(15.6), ...BULAN.map(() => R(5.05)), R(6.8), R(5.5), R(8.5, true)]}
              head={["", "Anggota Keluar", ...BULAN, "Pelunasan", "Jasa Bon", "Jumlah"]}
              fs={6.2}
              headFs={5.8}
              py={1.4}
              rows={keluar.map((m, i) => jasaLine(m, i + 1))}
              foot={["", "Jumlah Total", ...Array.from({ length: 12 }, (_, k) => rp(sumJasa(allMembers, k))), rp(sumJasaPel(allMembers)), rp(sumJasaBon(allMembers)), rp(sumJasaAll(allMembers))]}
            />
          </View>
        )}
        <Text style={{ ...st.muted, marginTop: 3 }}>Jasa anggota yang telah keluar tetap menjadi pendapatan koperasi namun tidak ikut dibagi dalam perhitungan SHU.</Text>
        <PageNo />
      </Page>

      {/* HALAMAN 11: LAMPIRAN 3 - SIMPANAN WAJIB (LANDSCAPE) */}
      <Page size="A4" orientation="landscape" style={st.pageLand}>
        <Text style={st.lampLabel}>Lampiran 3</Text>
        <Text style={st.lampTitle}>SIMPANAN WAJIB ANGGOTA TAHUN {tahun}</Text>
        <GridTable
          cols={[C(3), L(18.5), ...BULAN.map(() => R(5.85)), R(8.3, true)]}
          head={["No", "N a m a", ...BULAN, "Jumlah"]}
          colNums={["(1)", "(1)", ...Array.from({ length: 13 }, (_, k) => `(${k + 2})`)]}
          fs={6.4}
          headFs={6.2}
          py={1.5}
          rows={aktif.map((m, i) => wajibLine(m, i + 1))}
          foot={["", "Total", ...Array.from({ length: 12 }, (_, k) => rp(sumWajib(aktif, k))), rp(sumWajibTot(aktif))]}
        />
        {keluar.length > 0 && (
          <View style={{ marginTop: 10 }} wrap={false}>
            <GridTable
              cols={[C(3), L(18.5), ...BULAN.map(() => R(5.85)), R(8.3, true)]}
              head={["", "Anggota Keluar", ...BULAN, "Jumlah"]}
              fs={6.4}
              headFs={6}
              py={1.5}
              rows={keluar.map((m, i) => wajibLine(m, i + 1))}
              foot={["", "Jumlah", ...Array.from({ length: 12 }, (_, k) => rp(sumWajib(allMembers, k))), rp(sumWajibTot(allMembers))]}
            />
          </View>
        )}
        <PageNo />
      </Page>

      {/* HALAMAN 12: LAMPIRAN 4 - MODAL ANGGOTA (LANDSCAPE) */}
      <Page size="A4" orientation="landscape" style={st.pageLand}>
        <Text style={st.lampLabel}>Lampiran 4</Text>
        <Text style={st.lampTitle}>{`Modal Anggota ${namaKop}\nper 31 Desember ${tahun}`}</Text>
        <GridTable
          cols={[C(3), L(16.5), R(9.5), R(8), R(7.5), R(8), R(8), R(10), R(9.5), R(9.5), R(10.5, true)]}
          head={["No", "N a m a", "Modal Awal", "Simp. Wajib", "Simp. Sukarela", "Pokok & Tambah", "Pengambilan", "Jumlah", "Bagi Hasil Disertakan", "Pecahan Disertakan", "Modal Akhir"]}
          colNums={["(1)", "(1)", "(2)", "(3)", "(4)", "(5)", "(6)", "(7)", "(8)", "(9)", "(10)"]}
          fs={6.3}
          headFs={6}
          py={1.4}
          rows={aktif.map((m, i) => modalLine(m, i + 1))}
          foot={[
            "",
            "Jumlah",
            sumModal(aktif, (m) => Number(m.modal?.modal_awal ?? 0)),
            sumModal(aktif, (m) => Number(m.modal?.simpanan_wajib ?? 0)),
            sumModal(aktif, (m) => Number(m.modal?.simpanan_sukarela ?? 0)),
            sumModal(aktif, (m) => Number(m.modal?.simpanan_pokok ?? 0) + Number(m.modal?.tambahan_modal ?? 0)),
            sumModal(aktif, (m) => Number(m.modal?.pengambilan_modal ?? 0)),
            sumModal(aktif, (m) => Number(m.modal?.modal_sebelum_shu ?? 0)),
            sumModal(aktif, (m) => Number(m.modal?.shu_disertakan ?? 0)),
            sumModal(aktif, (m) => Number(m.modal?.pecahan ?? 0)),
            sumModal(aktif, (m) => Number(m.modal_akhir ?? 0)),
          ]}
        />
        {keluar.length > 0 && (
          <View style={{ marginTop: 10 }} wrap={false}>
            <GridTable
              cols={[C(3), L(24), R(13), R(11), R(11), R(12), R(12), R(14, true)]}
              head={["No", "Nama Anggota Keluar", "Modal Awal", "Simp. Wajib", "Simp. Sukarela", "Pokok & Tambah", "Pengambilan", "Modal Dikembalikan"]}
              fs={6.5}
              headFs={6.2}
              py={1.5}
              rows={keluar.map((m, i) => {
                const d = m.modal ?? {};
                return [
                  i + 1,
                  m.nama,
                  rp(d.modal_awal),
                  rp(d.simpanan_wajib),
                  rp(d.simpanan_sukarela),
                  rp(Number(d.simpanan_pokok ?? 0) + Number(d.tambahan_modal ?? 0)),
                  rp(d.pengambilan_modal),
                  rp(d.modal_dikembalikan),
                ];
              })}
              foot={[
                "",
                "Jumlah",
                sumModal(allMembers, (m) => Number(m.modal?.modal_awal ?? 0)),
                sumModal(allMembers, (m) => Number(m.modal?.simpanan_wajib ?? 0)),
                sumModal(allMembers, (m) => Number(m.modal?.simpanan_sukarela ?? 0)),
                sumModal(allMembers, (m) => Number(m.modal?.simpanan_pokok ?? 0) + Number(m.modal?.tambahan_modal ?? 0)),
                sumModal(allMembers, (m) => Number(m.modal?.pengambilan_modal ?? 0)),
                sumModal(keluar, (m) => Number(m.modal?.modal_dikembalikan ?? 0)),
              ]}
            />
          </View>
        )}
        <PageNo />
      </Page>

      {/* HALAMAN 13: LAMPIRAN 5 - BAGI HASIL DIBAGIKAN KE ANGGOTA */}
      <Page size="A4" style={st.pageTight}>
        <Text style={st.lampLabel}>Lampiran 5</Text>
        <Text style={st.lampTitle}>{`Bagi Hasil Yang Dibagikan Kepada Anggota\nTahun ${tahun}`}</Text>
        <GridTable
          cols={[C(5), L(25), R(11.5), R(11.5), R(10), R(12), R(12), R(13, true)]}
          head={["No", "N a m a", "Bagi Hasil Modal", "Bagi Hasil Jasa Pinjaman", "Bagi Hasil Jasa Bon", "Bagi Hasil Anggota", "Yang Disertakan (Pecahan)", "Bagi Hasil Yang Diterima"]}
          colNums={["(1)", "(1)", "(2)", "(3)", "(4)", "(5)", "(6)", "(7)"]}
          fs={7.2}
          headFs={6.8}
          py={1.7}
          rows={aktif.map((m, i) => [
            i + 1,
            m.nama,
            rp(m.shu?.bagi_hasil_modal),
            rp(m.shu?.bagi_hasil_jasa),
            rp(m.shu?.bagi_hasil_bon),
            rp(m.shu?.hak_total),
            rp(m.shu?.pecahan),
            rp(m.shu?.diterima),
          ])}
          foot={[
            "",
            "Jumlah",
            ...(["bagi_hasil_modal", "bagi_hasil_jasa", "bagi_hasil_bon", "hak_total", "pecahan", "diterima"] as const).map((k) =>
              rp(aktif.reduce((a, m) => a + Number(m.shu?.[k] ?? 0), 0)),
            ),
          ]}
        />
        <Text style={{ ...st.muted, marginTop: 4 }}>
          Hak anggota dibulatkan ke bawah kelipatan Rp{rp(sh.pembulatan_kelipatan)}; pecahan pembulatan ditambahkan ke modal masing-masing anggota.
        </Text>
        <PageNo />
      </Page>

      {/* HALAMAN 14: REKAPITULASI PIUTANG BON */}
      <Page size="A4" style={st.pageTight}>
        <Text style={st.lampTitle}>{`Rekapitulasi Piutang Bon Per 31 Desember ${tahun}\n${namaKop} ${instansi}`.trim()}</Text>
        <GridTable
          cols={[C(8), L(40), R(26, true), L(26)]}
          head={["No.", "Nama", "Jumlah Bon yang Belum Dibayarkan", "Jatuh Tempo / Keterangan"]}
          fs={8.2}
          py={3}
          rows={
            bons.length === 0
              ? [["—", "Tidak ada piutang bon pada akhir tahun", "0", ""]]
              : bons.map((b, i) => [i + 1, b.nama, rp(b.sisa), b.jatuh_tempo ? `Jatuh tempo ${String(b.jatuh_tempo).slice(0, 10)}` : ""])
          }
          foot={["", "Total", rp(totalBon), ""]}
        />
        <PageNo />
      </Page>

      {/* HALAMAN 15: PERTANGGUNGJAWABAN DANA SOSIAL */}
      <Page size="A4" style={st.pageTight}>
        <Text style={st.lampTitle}>{`Pertanggungjawaban Dana Sosial ${namaKop} ${tahun}`}</Text>
        <GridTable
          cols={[C(6), L(31), R(13), R(13), R(14), L(23)]}
          head={["No.", "Rincian", "Masuk", "Keluar", "Saldo", "Keterangan"]}
          colNums={["(1)", "(2)", "(3)", "(4)", "(5)", "(6)"]}
          fs={7.5}
          py={2.2}
          rows={
            ds.length === 0
              ? [["—", "Belum ada mutasi dana sosial", "", "", "0", ""]]
              : ds.map((e, i) => {
                  const jenisLabel =
                    ({
                      saldo_awal: "Saldo awal",
                      alokasi_shu: `Dana sosial ${String(e.tanggal ?? "").slice(0, 4)}`,
                      sisa_honor_pengurus: `Sisa honor pengurus ${String(e.tanggal ?? "").slice(0, 4)}`,
                      penggunaan: "Penggunaan dana sosial",
                      penyesuaian: "Penyesuaian",
                    } as Record<string, string>)[e.jenis] ?? e.jenis;
                  const rincian = `${jenisLabel}${e.tanggal ? ` (${String(e.tanggal).slice(0, 10)})` : ""}`;
                  const ket = [e.nama_penerima, e.keterangan].filter(Boolean).join(" — ");
                  return [i + 1, rincian, Number(e.masuk) ? rp(e.masuk) : "", Number(e.keluar) ? rp(e.keluar) : "", rp(e.saldo), ket];
                })
          }
        />
        <PageNo />
      </Page>
    </Document>
  );
}
