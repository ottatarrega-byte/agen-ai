# Robot V2: kategori Grab dari e-receipt

Robot V2 sekarang membaca struk Grab di Gmail. Hasilnya:
- Perjalanan jadi **Transport**, makanan jadi **Makan & Minum**, GrabMart jadi **Groceries**.
- Keterangan diperkaya, misalnya `Grab | Soto Betawi Babeh Matsanih - Pondok Pinang` atau `Grab | Bike Hemat`.
- Tanda Beban Bersama tidak disentuh.

Pasang di sheet **Spending Tracker 2026 V2**: buka Extensions > Apps Script. Sekitar 10 menit.

## 1. File baru

Klik **+**, pilih **Script**, beri nama `GrabStruk`, lalu tempel seluruh isi `GrabStruk.gs`.

## 2. Empat sambungan kecil di `Code.gs`

Pakai Ctrl+F untuk mencari teks lama, lalu ganti persis.

**a. `kunci_`**: anti-dobel tetap mengenali baris yang keterangannya sudah diperkaya.

Cari:
```javascript
  return tgl + '|' + nominal + '|' + String(ket).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18);
```
Ganti dengan:
```javascript
  return tgl + '|' + nominal + '|' + String(ket).split(' | ')[0].toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18);
```

**b. `ketBersih_`**: keterangan yang sudah diperkaya tidak dipolos-kan lagi.

Cari:
```javascript
  if (/^grab\b/i.test(s)) return 'Grab';
```
Ganti dengan:
```javascript
  if (/^grab\b/i.test(s) && s.indexOf(' | ') < 0) return 'Grab';
```

**c. `parsePesan_`**: simpan order ID Grab sebelum keterangannya dipolos-kan.

Cari:
```javascript
        ket = ketBersih_(ket) + catatanKurs;
        return { tgl: tgl, jam: jamDari_(isi, msg), nominal: nominal, ket: ket, subj: subj, sumber: isKartu ? 'email-kartu' : 'email-bank' };
```
Ganti dengan:
```javascript
        var grabId = grabIdDari_(ket);
        ket = ketBersih_(ket) + catatanKurs;
        return { tgl: tgl, jam: jamDari_(isi, msg), nominal: nominal, ket: ket, subj: subj, sumber: isKartu ? 'email-kartu' : 'email-bank', grabId: grabId };
```

**d. `catatTransaksiBCA`**: ada dua tempat di fungsi ini.

Cari (baris yang dulu ditambahkan untuk `paksaArah_`):
```javascript
        c = paksaArah_(c);
```
Ganti dengan:
```javascript
        var g = terapkanStrukGrab_(p.grabId, c, p.ket); c = g.c; p.ket = g.ket;
        c = paksaArah_(c);
```

Lalu cari:
```javascript
  Logger.log('baris baru: ' + baru.length);
  gambarGarisBulan_();
```
Ganti dengan:
```javascript
  Logger.log('baris baru: ' + baru.length);
  try { perkayaGrab_(); } catch (e) { Logger.log('perkayaGrab_: ' + e.message); }
  gambarGarisBulan_();
```

Simpan (Ctrl+S).

## 3. Cek sekali

1. Di dropdown fungsi, pilih `cekStrukGrab`, lalu klik **Run**. Google akan minta izin baca Gmail lagi kalau perlu.
2. Buka **Execution log**. Harus muncul "N struk terbaca" dan beberapa baris JSON berisi `kategori`, `total`, dan `detail`.
3. Jalankan menu **Tracker > Sinkron sekarang**. Baris Grab dari email dalam 10 hari terakhir yang struknya ada akan diperbaiki kategorinya.

## Cara kerjanya

- Notifikasi kartu BCA memuat order ID (`Grab* A-A5KL43KGWRJFAV`) yang sama dengan Booking ID atau Pesanan ID di struk.
- Kalau struknya sudah ada saat baris ditulis, kategori langsung benar.
- Struk sering baru datang 15 sampai 30 menit setelah notifikasi. Karena itu, tiap run hourly, baris `Grab` dari email yang belum diperkaya dicocokkan ke struk lewat tanggal (boleh selisih 1 hari) dan nominal persis. Baris hanya diubah kalau pasangannya tunggal di kedua arah.
- Baris dari statement dan baris yang sudah diperkaya tidak pernah disentuh lagi.
- GoPay tidak ikut, karena tidak ada struk GoPay di Gmail.
