/**
 * ROBOT V2 — STRUK GRAB (v1.3, Desember 2026)
 *
 * Masalah: notifikasi kartu BCA cuma bilang "Grab* A-XXXX", jadi Robot V2 menebak
 * kategori dari nominal (<= 25rb Transport, sisanya Makan & Minum). Itu sering salah.
 *
 * Solusi: baca e-receipt Grab di Gmail (no-reply@grab.com):
 *   - struk perjalanan ("Picked up on", "Booking ID: A-...")  -> Transport
 *   - struk makanan   ("Selamat menikmati makanan", "Pesanan ID A-...") -> Makan & Minum,
 *     dan nama restorannya ditambahkan ke Keterangan: "Grab | Soto Betawi Babeh - Pondok Pinang"
 *   - GrabMart -> Groceries
 *
 * Struk sering datang SETELAH notifikasi BCA (perjalanan selesai dulu), jadi ada dua jalur:
 *   1. Saat baris baru ditulis: cocokkan lewat order ID (pasti).
 *   2. perkayaGrab_(): tiap run, baris "Grab" yang belum diperkaya dicocokkan ke struk yang
 *      datang belakangan lewat tanggal + nominal persis, hanya kalau kandidatnya tunggal.
 * Tanda Beban Bersama tidak pernah disentuh.
 *
 * Simpan sebagai file baru "GrabStruk" di proyek Apps Script yang sama dengan Robot V2.
 * Lalu lakukan 3 sambungan kecil di Code.gs (lihat README-GRAB.md).
 */

var GRAB_QUERY = 'from:no-reply@grab.com newer_than:10d';
var _GRAB = null;

/** Isi struk sebagai teks (plain + HTML yang tag-nya dibuang), sama gaya dengan parsePesan_. */
function grabTeks_(msg) {
  var html = msg.getBody().replace(/<\/(td|tr|div|p|span)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' ');
  return (msg.getPlainBody() + '\n' + html).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

var BULAN_GRAB_ = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12 };

/** Satu struk -> {id, kategori, detail, total, tgl, bayarSendiri} atau null. */
function parseStrukGrab_(t, tglCadangan) {
  var s = String(t);
  var id = (s.match(/(?:Pesanan ID|Booking ID)\s*:?\s*([A-Z]-[A-Z0-9]{8,})/i) || [])[1];
  var food = /menikmati makanan|Pesanan Dari|GrabFood/i.test(s);
  var mart = /GrabMart|Mart Order/i.test(s);
  var ride = /enjoyed your ride|Picked up on|Your Trip|Bike (Hemat|Standard|Plus)|GrabCar|GrabBike/i.test(s);
  var kategori = mart ? 'Groceries' : food ? 'Makan & Minum' : ride ? 'Transport' : '';
  if (!kategori) return null;

  var total = 0, m;
  if ((m = s.match(/Kamu membayar\s*\|?\s*Rp\s*([\d.,]+)/i))) total = angka_(m[1]);
  else if ((m = s.match(/TOTAL\s*\|?\s*Rp\s*([\d.,]+)/))) total = angka_(m[1]);
  else if ((m = s.match(/Total Paid\s*\|?\s*Rp\s*([\d.,]+)/i))) total = angka_(m[1]);

  var tgl = '';
  if ((m = s.match(/WAKTU\s+(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{2,4})/))) tgl = tglGrab_(m[1], m[2], m[3]);
  else if ((m = s.match(/Picked up on\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i))) tgl = tglGrab_(m[1], m[2], m[3]);
  if (!tgl) tgl = tglCadangan || '';

  // Detail selalu diisi, supaya baris yang sudah diperkaya tidak dicocokkan ulang di run berikutnya.
  var detail = '';
  if (food && (m = s.match(/Pesanan Dari\s*:?\s*([^\n|]+)/i))) {
    detail = m[1].split(/\s+Jl\.?\s|,\s|\s{2,}/)[0].replace(/\s+/g, ' ').trim().slice(0, 50);
  } else if (ride && (m = s.match(/\b((?:Grab)?(?:Bike|Car)(?: [A-Z][a-z]+)*)\b/))) {
    detail = m[1].trim();
  }
  if (!detail) detail = mart ? 'GrabMart' : food ? 'GrabFood' : 'Perjalanan';
  return {
    id: id ? id.toUpperCase() : null, kategori: kategori, detail: detail, total: total, tgl: tgl,
    bayarSendiri: /membayar pesanan mereka sendiri|everyone (pays|paid)/i.test(s)
  };
}
function tglGrab_(d, mon, y) {
  var b = BULAN_GRAB_[String(mon).slice(0, 3).toLowerCase()];
  if (!b) return '';
  var yy = String(y).length === 2 ? '20' + y : String(y);
  return yy + '-' + ('0' + b).slice(-2) + '-' + ('0' + d).slice(-2);
}

/** Semua struk 10 hari terakhir. Email Grab tidak diberi label atau diubah. */
function strukGrab_() {
  if (_GRAB) return _GRAB;
  var list = [], byId = {};
  GmailApp.search(GRAB_QUERY, 0, 100).forEach(function (th) {
    th.getMessages().forEach(function (msg) {
      try {
        var r = parseStrukGrab_(grabTeks_(msg), Utilities.formatDate(msg.getDate(), 'Asia/Jakarta', 'yyyy-MM-dd'));
        if (!r) return;
        list.push(r);
        if (r.id) byId[r.id] = r;
      } catch (e) { Logger.log('struk grab: ' + e.message); }
    });
  });
  _GRAB = { list: list, byId: byId };
  return _GRAB;
}

/** "Grab* A-A5KL43KGWRJFAV" -> "A-A5KL43KGWRJFAV" */
function grabIdDari_(teks) {
  var m = String(teks).match(/Grab\*\s*([A-Z]-[A-Z0-9]{8,})/i);
  return m ? m[1].toUpperCase() : null;
}

/** Dipakai saat baris baru ditulis. Mengembalikan c (kategori) baru dan keterangan baru. */
function terapkanStrukGrab_(grabId, c, ket) {
  if (!grabId) return { c: c, ket: ket };
  var r = strukGrab_().byId[grabId];
  if (!r) return { c: c, ket: ket };
  return {
    c: { kategori: r.kategori, arah: 'Keluar', sifat: 'Variabel', konteks: c.konteks },
    ket: r.detail ? 'Grab | ' + r.detail : ket
  };
}

/**
 * Tiap run: baris email "Grab" (belum diperkaya) yang struknya baru datang.
 * Cocok kalau tanggal (boleh selisih 1 hari) dan nominal persis sama, dan kandidatnya tunggal di dua arah.
 */
function perkayaGrab_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(SHEET), k = kolom_(sh);
  var n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  var batas = Utilities.formatDate(new Date(Date.now() - 10 * 86400000), 'Asia/Jakarta', 'yyyy-MM-dd');
  var data = sh.getRange(2, 1, n, sh.getLastColumn()).getValues();
  var calon = [];
  for (var i = 0; i < data.length; i++) {
    var tg = data[i][k['Tanggal'] - 1];
    tg = tg instanceof Date ? Utilities.formatDate(tg, 'Asia/Jakarta', 'yyyy-MM-dd') : String(tg).slice(0, 10);
    if (tg < batas) continue;
    if (String(data[i][k['Keterangan'] - 1]).trim() !== 'Grab') continue;
    if (String(data[i][k['Sumber'] - 1]).indexOf('email') !== 0) continue;
    calon.push({ row: i + 2, tgl: tg, nominal: Math.round(Number(data[i][k['Nominal'] - 1]) || 0) });
  }
  if (!calon.length) return 0;
  var struk = strukGrab_().list.filter(function (r) { return r.total > 0 && r.tgl; });
  var selisihHari = function (a, b) { return Math.abs((new Date(a) - new Date(b)) / 86400000); };
  var pakai = {}, ubah = 0;
  calon.forEach(function (row) {
    var cocok = struk.filter(function (r) { return Math.round(r.total) === row.nominal && selisihHari(r.tgl, row.tgl) <= 1; });
    if (cocok.length !== 1) return;
    var r = cocok[0], kunciStruk = (r.id || '') + '|' + r.tgl + '|' + r.total;
    var balik = calon.filter(function (x) { return x.nominal === row.nominal && selisihHari(r.tgl, x.tgl) <= 1; });
    if (balik.length !== 1 || pakai[kunciStruk]) return;
    pakai[kunciStruk] = true;
    sh.getRange(row.row, k['Arah'], 1, 3).setValues([['Keluar', r.kategori, 'Variabel']]);
    if (r.detail) sh.getRange(row.row, k['Keterangan']).setValue('Grab | ' + r.detail);
    ubah++;
  });
  if (ubah) Logger.log('struk grab: ' + ubah + ' baris diperkaya');
  return ubah;
}

/** Jalankan manual sekali dari editor untuk cek: menulis hasil parse struk ke log, tidak mengubah sheet. */
function cekStrukGrab() {
  var g = strukGrab_();
  Logger.log(g.list.length + ' struk terbaca');
  g.list.slice(0, 15).forEach(function (r) { Logger.log(JSON.stringify(r)); });
}
