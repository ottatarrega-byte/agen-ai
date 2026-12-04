"""Build a QA fixture from a Sheets get_values dump of Transaksi!A2:L.

Usage: python3 -I make_fixture.py <get_values-json> <out-fixture.json>
The fixture holds real transactions, so keep it outside the repository (e.g. a scratchpad).
"""
import json, sys

tx = json.load(open(sys.argv[1]))['values']
cats = [["Sewa","Tetap","Keluar"],["Utilitas & Tagihan","Tetap","Keluar"],["Subscriptions","Tetap","Keluar"],["Asuransi","Tetap","Keluar"],["Cicilan","Tetap","Keluar"],["Makan & Minum","Variabel","Keluar"],["Groceries","Variabel","Keluar"],["Transport","Variabel","Keluar"],["Rumah Tangga","Variabel","Keluar"],["Kesehatan","Variabel","Keluar"],["Hiburan & Hobi","Variabel","Keluar"],["Belanja","Variabel","Keluar"],["Perawatan Diri","Variabel","Keluar"],["Perjalanan","Sekali","Keluar"],["Hadiah & Sosial","Sekali","Keluar"],["Top-up E-wallet","Variabel","Keluar"],["Biaya Produksi & Tools","Variabel","Keluar"],["Pendapatan (belum dipilah)","Variabel","Masuk"],["Bayar CC","Sekali","Netral"],["Transfer Antar Rekening Sendiri","Sekali","Netral"],["Transfer ke Orang","Sekali","Netral"],["Investasi","Sekali","Netral"],["Talangan & Reimburse","Sekali","Netral"],["Pendapatan Musik","Variabel","Masuk"],["Pendapatan Lain","Variabel","Masuk"],["Bukan Pendapatan","Sekali","Netral"]]
peng = [["PENGATURAN"],[],["Bulan aktif di Dashboard","November 2026"],["Porsi Otta untuk beban bersama","50%"],["Saldo BCA terakhir","50,000,000","Angka contoh"],["Cicilan rutin per bulan (manual)","-"],[],[],[],["DAFTAR KATEGORI"],["Kategori","Sifat default","Arah"]] + cats
dash = [["SPENDING TRACKER 2026"],[],[],["BULAN AKTIF","November 2026"],["RINGKASAN BULAN INI","","","PERINGATAN"],["Pengeluaran","1","","Baris provisional (email) bulan ini","21"],[],[],[],[],[],[],[],[],["ANGKA KUNCI"],["Biaya tetap per bulan (rata-rata)","5,000,000"],["Variabel per bulan (rata-rata Jan-Nov 2026)","6,000,000"],["Pengeluaran sekali per bulan (tidak masuk minimum)","1,000,000"],["Minimum monthly need (tetap + variabel)","11,000,000"],["Saldo BCA terakhir","50,000,000"],["Runway tanpa income baru (bulan)","7.2 bulan"]]
split = [["SPLIT DENGAN WANDA"],[],[],["Bulan","Total beban bersama","Porsi Otta","Porsi Wanda"],["TOTAL","1","1","1"]]
json.dump({'tx': tx, 'peng': peng, 'dash': dash, 'split': split}, open(sys.argv[2], 'w'))
print(len(tx), 'rows ->', sys.argv[2])
