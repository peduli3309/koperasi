/* eslint-disable @typescript-eslint/no-explicit-any */
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

const rp = (n: unknown) => Number(n ?? 0).toLocaleString("id-ID");
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const st = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 44, paddingHorizontal: 40, fontSize: 9, fontFamily: "Helvetica", color: "#111" },
  pageL: { paddingTop: 30, paddingBottom: 38, paddingHorizontal: 28, fontSize: 8, fontFamily: "Helvetica", color: "#111" },
  cover: { flexGrow: 1, alignItems: "center", justifyContent: "center", textAlign: "center" },
  h1: { fontFamily: "Helvetica-Bold", fontSize: 16, textAlign: "center", marginBottom: 4 },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 11, marginTop: 14, marginBottom: 5, borderBottomWidth: 1, borderBottomColor: "#111", paddingBottom: 2 },
  h3: { fontFamily: "Helvetica-Bold", fontSize: 9, marginTop: 8, marginBottom: 3 },
  p: { marginBottom: 5, lineHeight: 1.4, textAlign: "justify" },
  muted: { color: "#555", fontSize: 8 },
  row: { flexDirection: "row", borderBottomWidth: 0.3, borderBottomColor: "#999", paddingVertical: 1.6 },
  head: { borderTopWidth: 1, borderBottomWidth: 1, borderTopColor: "#111", borderBottomColor: "#111" },
  foot: { borderTopWidth: 1, borderTopColor: "#111", borderBottomWidth: 1.5, borderBottomColor: "#111" },
  sig: { flexDirection: "row", marginTop: 26 },
  sigCol: { width: "25%", alignItems: "center" },
  pageNo: { position: "absolute", bottom: 20, left: 0, right: 0, textAlign: "center", fontSize: 8, color: "#555" },
  two: { flexDirection: "row", gap: 18 },
});

type Col = { w: number; a?: "left" | "right" | "center" };
function Tbl({ cols, head, rows, foot, fs = 8 }: { cols: Col[]; head?: string[]; rows: (string | number)[][]; foot?: (string | number)[]; fs?: number }) {
  const cell = (c: Col, v: string | number, bold: boolean, i: number) => (
    <View key={i} style={{ width: `${c.w}%`, paddingHorizontal: 2 }}>
      <Text style={{ fontSize: fs, textAlign: c.a ?? "left", fontFamily: bold ? "Helvetica-Bold" : "Helvetica" }}>{v}</Text>
    </View>
  );
  return (
    <View>
      {head && <View style={[st.row, st.head]}>{head.map((h, i) => cell(cols[i], h, true, i))}</View>}
      {rows.map((r, ri) => <View key={ri} style={st.row} wrap={false}>{r.map((v, i) => cell(cols[i], v, false, i))}</View>)}
      {foot && <View style={[st.row, st.foot]}>{foot.map((v, i) => cell(cols[i], v, true, i))}</View>}
    </View>
  );
}
const PageNo = () => <Text style={st.pageNo} fixed render={({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) => `${pageNumber} / ${totalPages}`} />;
const R = (w: number): Col => ({ w, a: "right" });
const L = (w: number): Col => ({ w });

export function LpjDocument({ snap, members }: { snap: any; members: any[] }) {
  const tahun = snap.tahun, S = snap.settings ?? {}, K = S.koperasi ?? {};
  const rl = snap.rugi_laba ?? {}, pend = rl.pendapatan ?? {}, sh = snap.shu ?? {}, alok = sh.alokasi ?? {}, dj = sh.dana_jasa ?? {}, pg = sh.pengurus ?? {};
  const pm = snap.perubahan_modal ?? {}, n = snap.neraca ?? {}, ds: any[] = snap.dana_sosial ?? [], bons: any[] = snap.piutang_bon ?? [];
  const aktif = members.filter((m) => !m.is_keluar), keluar = members.filter((m) => m.is_keluar);
  const nBaru = pm.anggota_baru?.length ?? 0, nKeluar = pm.anggota_keluar?.length ?? 0;
  const akhir = aktif.length, awal = akhir - nBaru + nKeluar;
  const peng = (j: string) => (S.pengurus ?? []).find((p: any) => p.jabatan === j);
  const nm = (j: string) => peng(j)?.nama ?? "........................";
  const tglTtd = `${K.kota_ttd ? K.kota_ttd + ", " : ""}31 Desember ${tahun}`;
  const loansOf = (m: any): any[] => m.piutang ?? [];
  const totalPiutang = aktif.reduce((a, m) => a + loansOf(m).reduce((b, l) => b + Number(l.sisa_pokok), 0), 0);
  const totalBon = bons.reduce((a, b) => a + Number(b.sisa), 0);
  const pct = (v: unknown) => `${Number(v ?? 0).toString().replace(".", ",")}%`;

  const Signatures = ({ roles }: { roles: [string, string][] }) => (
    <View style={st.sig} wrap={false}>
      {roles.map(([label, key]) => (
        <View key={key} style={{ ...st.sigCol, width: `${100 / roles.length}%` }}>
          <Text>{label}</Text><Text style={{ marginTop: 34 }}>( {nm(key)} )</Text>
        </View>
      ))}
    </View>
  );

  return (
    <Document title={`LPJ ${K.nama ?? "Koperasi"} ${tahun}`} author={K.nama ?? "Koperasi"}>
      {/* Sampul */}
      <Page size="A4" style={st.page}>
        <View style={st.cover}>
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 13 }}>LAPORAN PERTANGGUNGJAWABAN</Text>
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 13, marginBottom: 18 }}>PENGURUS</Text>
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 20, marginBottom: 6 }}>{K.nama ?? ""}</Text>
          {Boolean(K.instansi) && <Text style={{ fontSize: 12, marginBottom: 18 }}>{K.instansi}</Text>}
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 14, marginBottom: 26 }}>TUTUP BUKU TAHUN {tahun}</Text>
          {Boolean(K.badan_hukum) && <Text style={st.muted}>Badan Hukum No. {K.badan_hukum}</Text>}
          {Boolean(K.alamat) && <Text style={st.muted}>{K.alamat}{K.telepon ? ` · Telp. ${K.telepon}` : ""}</Text>}
        </View>
      </Page>

      {/* Laporan pengurus */}
      <Page size="A4" style={st.page}>
        <Text style={st.h1}>LAPORAN PERTANGGUNGJAWABAN PENGURUS</Text>
        <Text style={{ textAlign: "center", marginBottom: 12 }}>{K.nama} · Tutup Buku Tahun {tahun}</Text>
        <Text style={st.p}>Pengurus bertanggung jawab atas pengelolaan usaha koperasi sesuai Anggaran Dasar dan Anggaran Rumah Tangga. Berikut laporan pertanggungjawaban tutup buku tahun {tahun}.</Text>

        <Text style={st.h2}>I. Bidang Organisasi</Text>
        <Tbl cols={[L(34), L(66)]} rows={[["Pengawas", `: ${nm("pengawas")}`], ["Ketua", `: ${nm("ketua")}`], ["Sekretaris", `: ${nm("sekretaris")}`], ["Bendahara", `: ${nm("bendahara")}`]]} fs={9} />
        <Text style={st.h3}>Keanggotaan</Text>
        <Tbl cols={[L(34), L(66)]} rows={[[`Anggota awal tahun ${tahun}`, `: ${awal} orang`], ["Anggota baru", `: ${nBaru} orang`], ["Anggota keluar", `: ${nKeluar} orang`], [`Anggota akhir tahun ${tahun}`, `: ${akhir} orang`]]} fs={9} />

        <Text style={st.h2}>II. Bidang Permodalan</Text>
        <Text style={st.p}>Permodalan bersumber dari kemampuan sendiri, yaitu simpanan pokok, simpanan wajib, simpanan sukarela, tambahan modal, dan sebagian SHU yang disertakan sebagai modal. Modal awal tahun Rp{rp(pm.modal_awal)}, modal akhir tahun Rp{rp(pm.modal_akhir)}.</Text>

        <Text style={st.h2}>III. Bidang Perbendaharaan dan Keuangan</Text>
        <Text style={st.p}>Pengelolaan keuangan dilakukan secara efisien, efektif, dan mudah dipahami. Kas dan bank akhir tahun Rp{rp(n.kas)}. Laporan keuangan disusun dari pencatatan transaksi harian dan telah diperiksa keseimbangan Aktiva dan Pasiva sebelum tutup buku.</Text>

        <Text style={st.h2}>IV. Bidang Usaha</Text>
        <Text style={st.p}>Usaha koperasi berupa simpan pinjam. Pada akhir tahun terdapat piutang pinjaman Rp{rp(n.piutang_pinjaman)} dan piutang bon Rp{rp(n.piutang_bon)}. Pendapatan tahun {tahun} sebesar Rp{rp(rl.total_pendapatan)}, pengeluaran Rp{rp(rl.total_pengeluaran)}, sehingga sisa hasil usaha Rp{rp(rl.shu_bersih)}.</Text>

        <Text style={st.h2}>V. Penutup</Text>
        <Text style={st.p}>Demikian laporan pertanggungjawaban pengurus tahun {tahun}. Kami mohon tanggapan dan pengesahan dari seluruh anggota, serta kritik dan saran demi perbaikan ke depan.</Text>
        <Text style={{ marginTop: 10, textAlign: "right" }}>{tglTtd}</Text>
        <Text style={{ textAlign: "right", fontFamily: "Helvetica-Bold" }}>PENGURUS {K.nama}</Text>
        <Signatures roles={[["Pengawas", "pengawas"], ["Ketua", "ketua"], ["Sekretaris", "sekretaris"], ["Bendahara", "bendahara"]]} />
        <PageNo />
      </Page>

      {/* Laporan keuangan */}
      <Page size="A4" style={st.page}>
        <Text style={st.h2}>Laporan Perubahan Modal (per 31 Desember {tahun})</Text>
        <Tbl cols={[L(75), R(25)]} rows={[
          ["Modal awal tahun", rp(pm.modal_awal)],
          ["Modal masuk:", ""],
          ["   Sisa hasil usaha disertakan", rp(pm.shu_disertakan)],
          ["   Pecahan bagi hasil disertakan", rp(pm.pecahan)],
          ["   Simpanan pokok anggota baru", rp(pm.simpanan_pokok)],
          ...(pm.anggota_baru ?? []).map((a: any) => [`       ${a.nama}`, rp(a.nominal)] as (string | number)[]),
          ["   Simpanan wajib", rp(pm.simpanan_wajib)],
          ["   Simpanan sukarela", rp(pm.simpanan_sukarela)],
          ["   Tambahan modal anggota", rp(pm.tambahan_modal)],
          ["Modal keluar:", ""],
          ["   Pengambilan modal", rp(pm.pengambilan_modal)],
          ["   Modal anggota keluar", rp(pm.modal_dikembalikan)],
          ...(pm.anggota_keluar ?? []).map((a: any) => [`       ${a.nama}`, rp(a.nominal)] as (string | number)[]),
        ]} foot={["Modal akhir", rp(pm.modal_akhir)]} fs={9} />

        <Text style={st.h2}>Laporan Rugi Laba (1 Januari s.d. 31 Desember {tahun})</Text>
        <Tbl cols={[L(75), R(25)]} rows={[
          ["Pendapatan:", ""],
          ["   Bagi hasil pinjaman", rp(pend.bagi_hasil_pinjaman)],
          ["   Bagi hasil pelunasan pinjaman", rp(pend.bagi_hasil_pelunasan)],
          ["   Bagi hasil rekening bank", rp(pend.bagi_hasil_bank)],
          ...(Number(pend.pendapatan_lain) > 0 ? [["   Pendapatan lain", rp(pend.pendapatan_lain)] as (string | number)[]] : []),
          ["Jumlah pendapatan", rp(rl.total_pendapatan)],
          ["Pengeluaran:", ""],
          ...(rl.pengeluaran ?? []).map((p: any) => [`   ${p.kategori}`, rp(p.total)] as (string | number)[]),
          ["Jumlah pengeluaran", rp(rl.total_pengeluaran)],
        ]} foot={["Laba bersih / bagi hasil (SHU)", rp(rl.shu_bersih)]} fs={9} />
        <Text style={{ ...st.muted, marginTop: 4 }}>Jasa bon Rp{rp(rl.jasa_bon_di_luar_shu)} berada di luar SHU dan dibagi rata kepada anggota aktif.</Text>
        <PageNo />
      </Page>

      <Page size="A4" style={st.page}>
        <Text style={st.h2}>Neraca (per 31 Desember {tahun})</Text>
        <View style={st.two}>
          <View style={{ width: "50%" }}>
            <Tbl cols={[L(64), R(36)]} head={["AKTIVA", "Jumlah (Rp)"]} rows={[["Kas dan bank", rp(n.kas)], ["Piutang bon", rp(n.piutang_bon)], ["Piutang pinjaman", rp(n.piutang_pinjaman)]]} foot={["Jumlah aktiva", rp(n.total_aktiva)]} fs={9} />
          </View>
          <View style={{ width: "50%" }}>
            <Tbl cols={[L(64), R(36)]} head={["PASIVA", "Jumlah (Rp)"]} rows={[
              ["Modal anggota", rp(n.modal_anggota)], ["Dana sosial", rp(n.dana_sosial)], ["Hutang SHU & honor belum dibayar", rp(n.hutang_shu)],
              ...(Number(n.selisih_saldo_awal) !== 0 ? [["Selisih saldo awal", rp(n.selisih_saldo_awal)] as (string | number)[]] : []),
            ]} foot={["Jumlah pasiva", rp(n.total_pasiva)]} fs={9} />
          </View>
        </View>
        <Text style={{ ...st.muted, marginTop: 4 }}>Piutang pinjaman adalah sisa pokok. Kas bersifat satu (tunai dan bank); dana sosial dan hutang SHU berada di dalam kas.</Text>
        <Signatures roles={[["Bendahara", "bendahara"], ["Ketua", "ketua"]]} />

        <Text style={st.h2}>Penghitungan Bagi Hasil sesuai ART (per 31 Desember {tahun})</Text>
        <Tbl cols={[L(75), R(25)]} rows={[
          ["Bagi hasil (SHU)", rp(sh.shu_bersih)],
          [`Dana cadangan (disertakan untuk modal) ${pct(S.shu_pct_cadangan)}`, rp(alok.cadangan)],
          [`Dana pengurus ${pct(S.shu_pct_pengurus)}`, rp(alok.pengurus)],
          [`Dana jasa anggota ${pct(S.shu_pct_jasa_anggota)}`, rp(alok.jasa_anggota)],
          [`Dana sosial ${pct(S.shu_pct_sosial)}`, rp(alok.sosial)],
          [`Jasa anggota atas dasar simpanan pokok dan wajib ${pct(S.jasa_pct_modal)}`, rp(dj.modal)],
          [`Jasa anggota atas dasar partisipasi usaha (jasa) ${pct(S.jasa_pct_partisipasi)}`, rp(dj.partisipasi)],
          ["Jasa bon (dibagi rata)", rp(dj.bon)],
          ["Dana pengurus dibayarkan", rp(pg.dibayar)],
          ["Sisa honor pengurus (masuk dana sosial)", rp(pg.sisa_honor)],
          [`Dibagikan tunai kepada anggota (kelipatan Rp${rp(sh.pembulatan_kelipatan)})`, rp(sh.total_diterima)],
          ["Pecahan disertakan ke modal anggota", rp(sh.total_pecahan)],
        ]} fs={9} />
        <PageNo />
      </Page>

      <Page size="A4" style={st.page}>
        <Text style={st.h2}>Pertanggungjawaban Dana Sosial</Text>
        <Tbl cols={[L(13), L(47), R(13), R(13), R(14)]} head={["Tanggal", "Uraian", "Masuk", "Keluar", "Saldo"]} fs={8}
          rows={ds.map((e) => [String(e.tanggal).slice(0, 10), `${({ saldo_awal: "Saldo awal", alokasi_shu: "Dana sosial dari SHU", sisa_honor_pengurus: "Sisa honor pengurus", penggunaan: "Santunan", penyesuaian: "Penyesuaian" } as any)[e.jenis] ?? e.jenis}${e.nama_penerima ? ` - ${e.nama_penerima}` : ""}${e.keterangan ? ` (${e.keterangan})` : ""}`, Number(e.masuk) ? rp(e.masuk) : "", Number(e.keluar) ? rp(e.keluar) : "", rp(e.saldo)])} />
        <PageNo />
      </Page>

      {/* Lampiran 1 */}
      <Page size="A4" style={st.page}>
        <Text style={st.h2}>Lampiran 1 · Piutang per 31 Desember {tahun}</Text>
        <Tbl cols={[L(6), L(40), R(12), R(20), R(22)]} head={["No", "Nama", "Sisa bulan", "Angsuran pokok / bln", "Sisa pokok (piutang)"]} fs={8}
          rows={aktif.flatMap((m, i) => loansOf(m).map((l) => [i + 1, m.nama, l.sisa_bulan, rp(l.angsuran_pokok), rp(l.sisa_pokok)]))}
          foot={["", "Jumlah piutang pinjaman", "", "", rp(totalPiutang)]} />
        {bons.length > 0 && (<>
          <Text style={st.h3}>Rekapitulasi piutang bon per 31 Desember {tahun}</Text>
          <Tbl cols={[L(6), L(46), L(26), R(22)]} head={["No", "Nama", "Jatuh tempo", "Sisa bon"]} rows={bons.map((b, i) => [i + 1, b.nama, String(b.jatuh_tempo).slice(0, 10), rp(b.sisa)])} foot={["", "Jumlah piutang bon", "", rp(totalBon)]} />
        </>)}
        <PageNo />
      </Page>

      {/* Lampiran 2 */}
      <Page size="A4" orientation="landscape" style={st.pageL}>
        <Text style={st.h2}>Lampiran 2 · Jasa dari anggota tahun {tahun}</Text>
        {(() => {
          const cols = [L(3), L(16), ...BULAN.map(() => R(5.1)), R(7), R(5), R(8.8)];
          const line = (m: any, i: number) => { const j = m.jasa_bulanan ?? {}; const b = (j.bulanan ?? []) as number[];
            const tot = b.reduce((a, v) => a + Number(v), 0) + Number(j.pelunasan ?? 0) + Number(j.bon ?? 0);
            return [i + 1, m.nama, ...b.map((v) => (Number(v) ? rp(v) : "0")), Number(j.pelunasan) ? rp(j.pelunasan) : "0", Number(j.bon) ? rp(j.bon) : "0", rp(tot)] as (string | number)[]; };
          const all = [...aktif, ...keluar];
          const colSum = (k: number) => all.reduce((a, m) => a + Number((m.jasa_bulanan?.bulanan ?? [])[k] ?? 0), 0);
          const sumP = all.reduce((a, m) => a + Number(m.jasa_bulanan?.pelunasan ?? 0), 0), sumB = all.reduce((a, m) => a + Number(m.jasa_bulanan?.bon ?? 0), 0);
          const grand = Array.from({ length: 12 }, (_, k) => colSum(k)).reduce((a, v) => a + v, 0) + sumP + sumB;
          return <Tbl cols={cols} fs={6.5} head={["No", "Nama", ...BULAN, "Pelunasan", "Bon", "Jumlah"]}
            rows={[...aktif.map(line), ...keluar.map((m, i) => line(m, aktif.length + i))]}
            foot={["", "Jumlah", ...Array.from({ length: 12 }, (_, k) => rp(colSum(k))), rp(sumP), rp(sumB), rp(grand)]} />;
        })()}
        <Text style={{ ...st.muted, marginTop: 3 }}>Jasa anggota yang telah keluar tetap menjadi pendapatan koperasi namun tidak ikut dibagi.</Text>
        <PageNo />
      </Page>

      {/* Lampiran 3 */}
      <Page size="A4" orientation="landscape" style={st.pageL}>
        <Text style={st.h2}>Lampiran 3 · Simpanan wajib anggota tahun {tahun}</Text>
        {(() => {
          const cols = [L(3), L(20), ...BULAN.map(() => R(5.8)), R(7.4)];
          const all = [...aktif, ...keluar];
          const line = (m: any, i: number) => [i + 1, m.nama, ...((m.wajib_bulanan?.bulanan ?? []) as number[]).map((v) => (Number(v) ? rp(v) : "0")), rp(m.wajib_bulanan?.total)] as (string | number)[];
          const colSum = (k: number) => all.reduce((a, m) => a + Number((m.wajib_bulanan?.bulanan ?? [])[k] ?? 0), 0);
          return <Tbl cols={cols} fs={6.5} head={["No", "Nama", ...BULAN, "Total"]} rows={[...aktif.map(line), ...keluar.map((m, i) => line(m, aktif.length + i))]}
            foot={["", "Jumlah", ...Array.from({ length: 12 }, (_, k) => rp(colSum(k))), rp(all.reduce((a, m) => a + Number(m.wajib_bulanan?.total ?? 0), 0))]} />;
        })()}
        <PageNo />
      </Page>

      {/* Lampiran 4 */}
      <Page size="A4" orientation="landscape" style={st.pageL}>
        <Text style={st.h2}>Lampiran 4 · Modal anggota per 31 Desember {tahun}</Text>
        {(() => {
          const cols = [L(3), L(19), R(10.5), R(8), R(9), R(8.5), R(10.5), R(10), R(7), R(14.5)];
          const hd = ["No", "Nama", "Modal awal", "Simp. wajib", "Pokok / sukarela / tambahan", "Pengambilan", "Jumlah modal", "SHU disertakan", "Pecahan", "Modal akhir"];
          const line = (m: any, i: number) => { const d = m.modal ?? {}; return [i + 1, m.nama, rp(d.modal_awal), rp(d.simpanan_wajib),
            rp(Number(d.simpanan_pokok) + Number(d.simpanan_sukarela) + Number(d.tambahan_modal)), rp(d.pengambilan_modal),
            rp(d.modal_sebelum_shu), rp(d.shu_disertakan), rp(d.pecahan), rp(m.modal_akhir)] as (string | number)[]; };
          const sum = (k: string, f: (m: any) => number) => rp(aktif.reduce((a, m) => a + f(m), 0));
          return (<>
            <Tbl cols={cols} fs={6.8} head={hd} rows={aktif.map(line)}
              foot={["", "Jumlah", sum("a", (m) => Number(m.modal?.modal_awal)), sum("b", (m) => Number(m.modal?.simpanan_wajib)),
                sum("c", (m) => Number(m.modal?.simpanan_pokok) + Number(m.modal?.simpanan_sukarela) + Number(m.modal?.tambahan_modal)), sum("d", (m) => Number(m.modal?.pengambilan_modal)),
                sum("e", (m) => Number(m.modal?.modal_sebelum_shu)), sum("f", (m) => Number(m.modal?.shu_disertakan)), sum("g", (m) => Number(m.modal?.pecahan)), sum("h", (m) => Number(m.modal_akhir))]} />
            {keluar.length > 0 && (<>
              <Text style={st.h3}>Anggota keluar tahun {tahun}</Text>
              <Tbl cols={[L(3), L(30), R(17), R(15), R(15), R(20)]} fs={7} head={["No", "Nama", "Modal awal", "Simpanan wajib", "Pokok/sukarela/tambahan", "Modal dikembalikan"]}
                rows={keluar.map((m, i) => [i + 1, m.nama, rp(m.modal?.modal_awal), rp(m.modal?.simpanan_wajib), rp(Number(m.modal?.simpanan_pokok) + Number(m.modal?.simpanan_sukarela) + Number(m.modal?.tambahan_modal)), rp(m.modal?.modal_dikembalikan)])} />
            </>)}
          </>);
        })()}
        <PageNo />
      </Page>

      {/* Lampiran 5 */}
      <Page size="A4" style={st.page}>
        <Text style={st.h2}>Lampiran 5 · Bagi hasil yang dibagikan kepada anggota tahun {tahun}</Text>
        <Tbl cols={[L(5), L(27), R(12.5), R(12.5), R(8), R(12), R(10), R(13)]} fs={7.5}
          head={["No", "Nama", "Atas modal", "Atas jasa pinjaman", "Jasa bon", "Jumlah hak", "Pecahan", "Diterima tunai"]}
          rows={aktif.map((m, i) => [i + 1, m.nama, rp(m.shu?.bagi_hasil_modal), rp(m.shu?.bagi_hasil_jasa), rp(m.shu?.bagi_hasil_bon), rp(m.shu?.hak_total), rp(m.shu?.pecahan), rp(m.shu?.diterima)])}
          foot={["", "Jumlah", ...(["bagi_hasil_modal", "bagi_hasil_jasa", "bagi_hasil_bon", "hak_total", "pecahan", "diterima"] as const).map((k) => rp(aktif.reduce((a, m) => a + Number(m.shu?.[k] ?? 0), 0)))]} />
        <Text style={{ ...st.muted, marginTop: 4 }}>Hak dibulatkan ke bawah kelipatan Rp{rp(sh.pembulatan_kelipatan)}; pecahan ditambahkan ke modal anggota.</Text>
        <PageNo />
      </Page>
    </Document>
  );
}
