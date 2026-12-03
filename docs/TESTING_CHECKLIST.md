# Checklist Pengujian Sistem (QA / UAT) — Gotten Apparel

Dokumen ini berisi daftar skenario pengujian *End-to-End* untuk memverifikasi seluruh fitur aplikasi **Gotten Apparel** (halaman publik, autentikasi/RBAC, produksi, keuangan, biaya ROI mesin, inventaris, pelanggan, dan tempat sampah).

## Informasi Pengujian
- **Tanggal Uji:** `____-__-__`
- **Penguji:** `________________`
- **Environment:** `[ ] Lokal (npm run dev)` / `[ ] Production (VPS)`
- **Browser & Device:** `________________`

---

## 0. Persiapan Lingkungan Uji
- [ ] Jalankan aplikasi (`npm run dev` atau `npm run build && npm run start`).
- [ ] Siapkan 2 jendela browser terpisah (misal Chrome normal untuk **Superadmin** `admin`, mode Incognito untuk **Staff** `staff` / **Publik**).
- [ ] Pastikan akun `admin` (role `superadmin`) dan `staff` (role `staff`) aktif.

---

## 1. Halaman Publik & Pelacakan Pelanggan (`/`, `/lacak`, PDF)

- [ ] **PUB-01 — Landing Page & Katalog Jersey (`/`)**
  - **Langkah:** Buka `/` tanpa login. Periksa Hero, Navbar (6 menu), Model Showcase (8 model), dan Pricing.
  - **Hasil yang Diharapkan:** Semua gambar WebP tampil tajam. Model `Shirt Only` memiliki toggle **Grade A (Rp 100.000)** & **Grade C (Rp 80.000)**; `Basketball Jersey` & `Baseball Jersey` tampil normal.
- [ ] **PUB-02 — Download E-Katalog & Pricelist PDF tanpa Login**
  - **Langkah:** Klik dropdown **E-Katalog** di Navbar (2 opsi PDF) dan banner download **Pricelist Merch & Workwear** di seksi Custom Apparel.
  - **Hasil yang Diharapkan:** Kedua file `.pdf` langsung terbuka/terunduh (HTTP `200`), **tidak** ter-redirect ke `/login`.
- [ ] **PUB-03 — Lacak Pesanan Publik (`/lacak`)**
  - **Langkah:** Buka `/lacak`, masukkan ID Pesanan yang valid, lalu uji ID yang tidak ada. Cek juga link **Login** di Navbar/Footer.
  - **Hasil yang Diharapkan:** ID valid menampilkan status produksi & detail aman tanpa data keuangan sensitif; ID salah menampilkan pesan tidak ditemukan. Link **Login** mengarah ke `/login`.

---

## 2. Autentikasi & Hak Akses / RBAC (`/login`, `proxy.js`)

- [ ] **AUTH-01 — Proteksi Halaman & API Tanpa Login**
  - **Langkah:** Di mode Incognito (belum login), akses `/dashboard` dan coba panggil `POST /api/inventory` atau `POST /api/expenses`.
  - **Hasil yang Diharapkan:** `/dashboard` redirect ke `/login`. API mutasi mengembalikan status **`401`**.
- [ ] **AUTH-02 — Login & Logout**
  - **Langkah:** Coba login dengan password salah → lalu login benar sebagai `admin` → klik Logout.
  - **Hasil yang Diharapkan:** Password salah menampilkan pesan error. Login benar masuk ke `/dashboard`. Logout menghapus sesi dan kembali ke `/login`.
- [ ] **AUTH-03 — Matriks Izin Role `Staff`**
  - **Langkah:** Login sebagai `staff`. Buka semua menu: Pesanan, Work Order, Arus Kas, Biaya, Pelanggan, Inventaris, Tempat Sampah.
  - **Hasil yang Diharapkan:**
    - **Boleh:** Ubah dropdown *Status* Pesanan, Edit & Cetak Work Order, **CRUD penuh** di menu Inventaris.
    - **Terbatas (*Read-Only*):** Tidak ada tombol Tambah/Edit/Hapus di Pesanan (selain status), Arus Kas, Biaya (termasuk *Atur ROI* & *Tandai Sudah Setor*), Pelanggan, dan Tempat Sampah.
- [ ] **AUTH-04 — Proteksi API terhadap Role `Staff`**
  - **Langkah:** Saat login sebagai `staff`, coba kirim request `POST /api/expenses/roi-config` atau `DELETE /api/expenses` (via DevTools/console).
  - **Hasil yang Diharapkan:** Backend menolak dengan HTTP **`403 Forbidden`**.
- [ ] **AUTH-05 — Ganti Password via CLI**
  - **Langkah:** Jalankan `node scripts/change-password.mjs --list`.
  - **Hasil yang Diharapkan:** Menampilkan daftar user (`admin`, `staff`) beserta role masing-masing tanpa error.

---

## 3. Menu Pesanan (`Orders`) & Sinkronisasi Lintas Menu

- [ ] **ORD-01 — Buat Pesanan Baru (Dengan DP Sebagian)**
  - **Langkah:** Login `admin` → Pesanan → **+ Pesanan Baru**. Isi item total `Rp 2.000.000`, Potongan `Rp 100.000`, Ongkir `Rp 50.000` (Total `Rp 1.950.000`), DP `Rp 500.000`. Simpan.
  - **Hasil yang Diharapkan:** Sisa Tagihan tampil **`Rp 1.450.000`**. Otomatis terbuat: (1) 1 **Work Order (SPK)** baru, (2) 1 transaksi **DP** `Rp 500.000` di Arus Kas tab *DP / Cicilan*.
- [ ] **ORD-02 — Buat Pesanan Lunas di Awal (DP = 100%)**
  - **Langkah:** Buat pesanan baru Total `Rp 1.000.000`, isi DP `Rp 1.000.000`. Simpan.
  - **Hasil yang Diharapkan:** Status pembayaran **Lunas Penuh**, Sisa Tagihan `Lunas`. Di Arus Kas tercatat sebagai **`pelunasan`** (masuk tab *Pelunasan*, bukan *DP / Cicilan*).
- [ ] **ORD-03 — Ubah Status Cepat (Oleh `Staff`)**
  - **Langkah:** Login `staff` → buka menu Pesanan → ubah dropdown status pesanan dari `Baru` ke `Diproses` / `Selesai`, lalu refresh halaman.
  - **Hasil yang Diharapkan:** Status berhasil tersimpan permanen setelah refresh.
- [ ] **ORD-04 — Filter, Pencarian & Summary Bar**
  - **Langkah:** Uji kombinasi filter Status, Pembayaran (`Lunas`, `Diikhlaskan`, `Belum Lunas`, `Macet`), Tahun, Bulan, dan Search.
  - **Hasil yang Diharapkan:** Summary bar (**Total Qty • Total Nilai Pesanan • Sisa Tagihan**) selalu cocok dengan jumlah seluruh data yang lolos filter (bukan hanya halaman 1).
- [ ] **ORD-05 — Piutang Diikhlaskan (*Settlement*)**
  - **Langkah:** Buka Detail Pesanan belum lunas → catat nominal Piutang Diikhlaskan → buka kembali Edit Pesanan.
  - **Hasil yang Diharapkan:** Sisa Tagihan di Detail & Form Edit otomatis berkurang sebesar nominal yang diikhlaskan, status berubah ke **Lunas (Diikhlaskan)**, dan log tercatat.
- [ ] **ORD-06 — Soft-Delete ke Tempat Sampah**
  - **Langkah:** Hapus 1 pesanan dari daftar Pesanan melalui tombol aksi Hapus.
  - **Hasil yang Diharapkan:** Muncul custom dialog konfirmasi (bukan popup bawaan browser). Pesanan hilang dari Pesanan, Work Order, dan Arus Kas, lalu muncul di menu **Tempat Sampah**.

---

## 4. Menu Work Order / SPK (`WorkOrder`)

- [ ] **WO-01 — Edit SPK & Upload Desain (Superadmin & Staff)**
  - **Langkah:** Login `staff` → buka SPK → isi ukuran (`S`–`XXL`), upload 2 file gambar desain ACC, simpan.
  - **Hasil yang Diharapkan:** `grand_total` pcs terhitung otomatis, thumbnail desain tampil di kartu SPK, dan klik gambar membuka modal zoom.
- [ ] **WO-02 — Pembersihan File Desain Lama**
  - **Langkah:** Edit SPK yang sama, hapus 1 gambar desain, simpan. Periksa isi folder `public/uploads/designs/`.
  - **Hasil yang Diharapkan:** File gambar yang dihapus tidak lagi tersisa di disk.
- [ ] **WO-03 — Cetak SPK**
  - **Langkah:** Klik tombol **Cetak** pada kartu SPK.
  - **Hasil yang Diharapkan:** Modal pratinjau cetak SPK tampil rapi (ukuran, spesifikasi atasan/celana, gambar desain, catatan) dan siap print.
- [ ] **WO-04 — Filter Periode & Pagination Grid Kartu**
  - **Langkah:** Uji filter Tahun/Bulan/Tanggal + Search + ubah `Tampilkan: 25 / 50 / 100 / Semua`.
  - **Hasil yang Diharapkan:** Total Akumulasi `pcs` tetap menghitung seluruh WO terfilter; pagination atas & bawah grid berjalan normal.

---

## 5. Menu Keuangan & Arus Kas (`Finance`)

- [ ] **FIN-01 — Kategori HPP Baru (11 Opsi)**
  - **Langkah:** Klik **Catat HPP Project Baru** → buka dropdown **2. Kategori & Rincian HPP**.
  - **Hasil yang Diharapkan:** Tampil tepat 11 opsi ringkas sesuai urutan: `Kain`, `Print`, `Kaos`, `Sablon`, `Jahit`, `Kain Celana`, `Jahit Celana`, `Packing`, `Kirim`, `Persediaan`, `Lain-lain` (tanpa `Bordir`).
- [ ] **FIN-02 — Validasi Plafon Anggaran HPP**
  - **Langkah:** Pilih pesanan senilai `Rp 1.000.000`. Coba input HPP `Rp 1.200.000` → lalu input `Rp 400.000`.
  - **Hasil yang Diharapkan:** Nominal melebihi sisa plafon **ditolak**; `Rp 400.000` berhasil disimpan dan masuk tab *Manual* & *Laba/Rugi Pesanan*.
- [ ] **FIN-03 — Cicilan & Pelunasan dari Transaksi DP**
  - **Langkah:** Buka tab *DP / Cicilan* → Edit transaksi DP pesanan `ORD-01` → input pembayaran lanjutan sebesar sisa tagihan (`Rp 1.450.000`). Simpan.
  - **Hasil yang Diharapkan:** Nominal DP awal tetap terkunci (`Rp 500.000`). Terbuat transaksi `Pelunasan` baru `Rp 1.450.000`. Pesanan berpindah dari tab *DP / Cicilan* ke *Pelunasan* & status di Pesanan menjadi **Lunas**.
- [ ] **FIN-04 — Void / Hapus Transaksi Pelunasan**
  - **Langkah:** Hapus transaksi `Pelunasan` yang baru dibuat pada `FIN-03`.
  - **Hasil yang Diharapkan:** Transaksi hilang, dan kolom `pelunasan` di Pesanan otomatis berkurang kembali (kembali menjadi *Belum Lunas*).
- [ ] **FIN-05 — Tab Laba/Rugi Pesanan (Cash-Basis)**
  - **Langkah:** Buka tab **Laba/Rugi Pesanan** → klik baris pesanan untuk *expand* detail.
  - **Hasil yang Diharapkan:** Laba Bersih = `Total Pemasukan nyata (DP + Pelunasan) - Total HPP`. Jika negatif tampil dengan format `-Rp ...`. Pagination `25 / 50 / 100 / Semua` berfungsi normal.
- [ ] **FIN-06 — Catat HPP `Jahit` & `Jahit Celana` (Eksternal + Internal → Auto ROI)**
  - **Langkah:** Buka **Catat HPP Project Baru** → pilih pesanan `100 pcs` → pilih kategori `Jahit` (lalu uji juga pilih `Jahit Celana`). Centang **`Jahit Eksternal`** (tambah 2 penjahit: `Bu Siti` 30 pcs `Rp 150.000` & `Pak Budi` 20 pcs `Rp 100.000`) dan **`Jahit Internal`** (Jenis Jahitan `Jersey`, Qty `50` → cek seluruh mesin terisi otomatis `50` & coba ubah salah satu mesin, Nominal HPP Internal `0`). Coba juga input Qty melebihi `100 pcs` lalu simpan.
  - **Hasil yang Diharapkan:** Muncul info pembanding Qty & peringatan kuning non-blocking bila melebihi Qty pesanan; kategori `Jahit Celana` otomatis memilih `Celana`; Nominal Internal `0` diperbolehkan; tersimpan **3 baris terpisah** di Arus Kas (`Bu Siti`, `Pak Budi`, `Internal`) dan otomatis membuat tagihan ROI `Belum Setor` di menu Biaya (**Haris `Rp 85.000`**, **Azam `Rp 32.500`**, total `Rp 117.500`).
- [ ] **FIN-07 — Sinkronisasi Edit & Hapus HPP Jahit Internal (Pengaman `Sudah Setor`)**
  - **Langkah:** Setelah tagihan Haris disetor di menu Biaya (Azam masih `Belum Setor`), Edit transaksi HPP Internal `50 pcs` menjadi `60 pcs`, cek menu Biaya; lalu Hapus transaksi HPP Internal tersebut dan cek ulang menu Biaya.
  - **Hasil yang Diharapkan:** Saat diedit (`50 → 60`), tagihan Azam yang `Belum Setor` otomatis naik (`Rp 32.500 → Rp 39.000`) sedangkan tagihan Haris yang `Sudah Setor` tetap terkunci (`Rp 85.000`, tidak terduplikasi). Saat dihapus, tagihan `Belum Setor` ikut terhapus sementara yang `Sudah Setor` tetap aman.
- [ ] **FIN-08 — Sinkronisasi Tempat Sampah terhadap Tagihan ROI**
  - **Langkah:** Buat HPP Jahit Internal (biarkan `Belum Setor`) lalu hapus pesanannya ke **Tempat Sampah** → cek menu Biaya → klik **Pulihkan** di Tempat Sampah → cek lagi menu Biaya → terakhir coba **Hapus Permanen**.
  - **Hasil yang Diharapkan:** Tagihan `Belum Setor` otomatis tersembunyi selama pesanan di Sampah, muncul kembali saat di-Restore, dan terhapus bersih saat di-Hapus Permanen (tanpa menghapus ROI yang sudah `Sudah Setor`).

---

## 6. Menu Biaya Operasional & Setoran ROI Investor Mesin (`Expenses` & `Atur ROI`)

- [ ] **EXP-01 — Starting Point, Alokasi & Validasi Overflow**
  - **Langkah:** Klik **Edit Saldo Awal** (misal Bank `Rp 2.000.000`, Cash `Rp 500.000`, Tanggal Mulai hari ini). Lalu klik **Alokasikan** dan coba isi nominal melebihi *Laba Belum Dialokasikan*.
  - **Hasil yang Diharapkan:** Saldo Awal tersimpan. Alokasi melebihi batas ditolak di frontend & backend; alokasi valid langsung menambah saldo Bank/Cash.
- [ ] **EXP-02 — Pindah Dana Bank ↔ Cash & Batalkan Riwayat**
  - **Langkah:** Klik **Pindah Dana** `Bank → Cash` sebesar `Rp 300.000`. Cek saldo, lalu buka **Riwayat Alokasi & Pindah Dana** dan batalkan entri tersebut.
  - **Hasil yang Diharapkan:** Bank berkurang `300.000`, Cash bertambah `300.000`. Saat dibatalkan, saldo Bank & Cash kembali persis seperti semula.
- [ ] **EXP-03 — Isolasi Biaya vs Arus Kas**
  - **Langkah:** Catat 1 biaya biasa (misal *Makan Siang* `Rp 50.000` dari Cash). Cek saldo di Card Laba Bersih & cek menu **Arus Kas**.
  - **Hasil yang Diharapkan:** Saldo Cash di Biaya berkurang `Rp 50.000`, sementara transaksi & total di menu **Arus Kas** **tidak ikut berubah**.
- [ ] **EXP-04 — Card "Setoran ROI Investor Mesin" & Setor Per Pesanan**
  - **Langkah:** Dari hasil `FIN-06`, buka menu **Biaya** dan periksa Card **Setoran ROI Investor Mesin** tepat di bawah Card Laba Bersih. Klik rincian tagihan salah satu investor, klik **Setor** pada 1 pesanan, lalu pilih sumber dana **Cash** atau **Kas Bank** → Konfirmasi.
  - **Hasil yang Diharapkan:** Card menampilkan ringkasan *Belum Setor* per investor lengkap dengan tag `#ORD-...` & nominalnya; sebelum disetor saldo Bank/Cash belum berkurang. Setelah klik **Setor**, status berubah ke `Sudah Setor` dan saldo sumber dana terpilih langsung berkurang.
- [ ] **EXP-05 — Setor Semua (Batch Settlement) per Investor**
  - **Langkah:** Buat 2 atau lebih HPP Jahit Internal berbeda sehingga 1 investor punya >1 tagihan `Belum Setor`. Pada Card investor tersebut, klik **Setor Semua** → pilih `Kas Bank` → Konfirmasi.
  - **Hasil yang Diharapkan:** Seluruh tagihan `Belum Setor` milik investor tersebut lunas sekaligus (`pendingCount` menjadi `0`), total `Sudah Disetor` bertambah, dan saldo `Kas Bank` berkurang tepat sebesar total tagihan.
- [ ] **EXP-06 — Kalkulator ROI Manual di `+ Tambah Biaya` (Cadangan)**
  - **Langkah:** Klik **+ Tambah Biaya** → pilih `Biaya ROI Mesin` → pilih `Jersey` → isi Qty manual per mesin → pilih **Belum Setor** → Simpan.
  - **Hasil yang Diharapkan:** Tersimpan terpisah per investor berlabel `Manual` di Card Setoran ROI Investor dan tabel Daftar Biaya; tidak memotong Bank/Cash sampai disetor.
- [ ] **EXP-07 — Atur ROI: Tambah Investor/Mesin & Auto-Hide Tarif `Rp 0`**
  - **Langkah:** Klik **Atur ROI** → Tambah Mesin: Investor `Budi` (atau pilih saran `Haris`), Mesin `Mesin Bordir`, tarif `Jersey: 700`, `Kaos Oblong: 600`, `Celana: 0`. Cek form Jahit Internal di Arus Kas maupun kalkulator manual dan ganti Jenis Jahitan `Jersey` ↔ `Celana`.
  - **Hasil yang Diharapkan:** Saat pilih `Jersey`, blok **Budi (Mesin Bordir Rp 700/pcs)** tampil. Saat pilih `Celana`, `Mesin Bordir` **otomatis disembunyikan**.
- [ ] **EXP-08 — Atur ROI: Tambah Jenis Jahitan Baru**
  - **Langkah:** Di modal **Atur ROI** tab **Jenis Jahitan**, tambah `Kemeja PDH` beserta tarif per mesin. Cek dropdown Jenis Jahitan di form HPP Internal & kalkulator ROI.
  - **Hasil yang Diharapkan:** `Kemeja PDH` langsung muncul di dropdown Jenis Jahitan dengan tarif sesuai input.
- [ ] **EXP-09 — Kenaikan Tarif & Keamanan Snapshot Historis**
  - **Langkah:** Di **Atur ROI**, ubah tarif `Jersey + Mesin Jahit` dari `500` menjadi `600`, simpan. Cek tabel Daftar Biaya & klik **Edit** pada transaksi ROI lama (`EXP-06`).
  - **Hasil yang Diharapkan:** Nominal transaksi lama tetap memakai tarif saat input. Saat modal Edit dibuka, muncul penanda **"Menggunakan tarif historis saat input"** (tarif tetap `500`), dan hanya berubah ke `600` jika admin mengklik *"Gunakan tarif terbaru"*.
- [ ] **EXP-10 — Nonaktifkan, Tampilkan Nonaktif & Hapus Permanen**
  - **Langkah:** Di **Atur ROI**, klik **Nonaktifkan** pada `Mesin Bordir` → centang **`Tampilkan yang nonaktif (1)`** → klik ikon **Hapus Permanen** (merah) → konfirmasi.
  - **Hasil yang Diharapkan:** Badge kuning jumlah nonaktif muncul; setelah dihapus permanen, mesin & tarifnya hilang dari konfigurasi, sementara riwayat biaya ROI lama tetap utuh.

---

## 7. Menu Inventaris Konveksi (`Inventory`)

- [ ] **INV-01 — Data Awal & Tampilan Read-Only**
  - **Langkah:** Buka menu **Inventaris**. Periksa tab **Kain** & tab **Toko**.
  - **Hasil yang Diharapkan:** Tab **Kain** berisi **`74` item** (`CC Orange Bata 24s` = `0` disorot kuning, semua `Kg`); Tab **Toko** berisi **`23` item** (2 baris `Jersey Stemsend` terpisah, semua `Kg`, badge biru `Toko`). Tidak ada dropdown yang bisa diubah langsung di kolom tabel.
- [ ] **INV-02 — Tata Letak Filter Bar & Pagination Atas**
  - **Langkah:** Periksa bar pencarian + filter Satuan (+ Lokasi di tab Toko) serta bar `Tampilkan: 25 / 50 / 100 / Semua` di atas tabel.
  - **Hasil yang Diharapkan:** Filter bar rapi dalam **1 baris sejajar (`38px`)**. Ganti `25` → `50` → `100` → `Semua` langsung mengubah jumlah baris yang tampil.
- [ ] **INV-03 — CRUD Penuh oleh `Staff` & Input Desimal**
  - **Langkah:** Login sebagai **`staff`** → klik **+ Tambah Barang** (Kain, Banyak `2,5`, Satuan `Meter`, Keterangan `Rak B`) → Edit barang tersebut (ubah ke `3.75`) → Hapus barang uji.
  - **Hasil yang Diharapkan:** `Staff` dapat **Tambah, Edit, dan Hapus** tanpa ditolak. Koma (`2,5`) & titik (`3.75`) keduanya tersimpan benar dan tampil rapi ala Indonesia (`2,5` / `3,75`).
- [ ] **INV-04 — Ubah Lokasi Toko ↔ Gudang & Filter**
  - **Langkah:** Edit 1 item di tab **Toko** → ubah Keterangan ke **`Gudang`**, Satuan ke **`Pcs`**, Simpan. Lalu filter Lokasi: `Gudang`.
  - **Hasil yang Diharapkan:** Badge berubah menjadi kuning **`Gudang`**, satuan **`Pcs`**, ringkasan total menampilkan pemisahan `Kg | Pcs`, dan filter `Gudang` hanya menampilkan item tersebut.

---

## 8. Menu Pelanggan (`Customers`) & Tempat Sampah (`Trash`)

- [ ] **CUST-01 — Podium Top 3, Leaderboard & Pagination**
  - **Langkah:** Buka **Pelanggan**. Uji urutkan (`Total Belanja` / `Total Jersey` / `Frekuensi`), filter Tahun/Bulan, Search, dan Pagination `25 / 50 / 100 / Semua`.
  - **Hasil yang Diharapkan:** Podium Top 3 tampil di atas; tabel peringkat di bawahnya terpaginasi rapi; tombol **Riwayat** membuka modal histori pesanan; tombol **WA** membuka link `wa.me/62...`.
- [ ] **TRASH-01 — Keseragaman Tampilan Tempat Sampah**
  - **Langkah:** Buka **Tempat Sampah** dalam kondisi kosong **dan** kondisi ada data.
  - **Hasil yang Diharapkan:** Card memakai frame `content-card full-width`, search bar melebar penuh + tombol Reset, bar `Tampilkan: 25 / 50 / 100 / Semua` & header tabel tetap tampil konsisten baik saat kosong maupun terisi.
- [ ] **TRASH-02 — Pulihkan (`Restore`) vs Hapus Permanen (`Destroy`)**
  - **Langkah:** (a) Klik **Pulihkan** pada 1 pesanan di Sampah. (b) Hapus pesanan uji lain yang punya gambar desain → di Sampah klik **Hapus Permanen**.
  - **Hasil yang Diharapkan:** (a) Pesanan, SPK, dan transaksinya kembali aktif. (b) Pesanan terhapus permanen dari DB **dan** file gambar desainnya ikut terhapus dari `public/uploads/designs/`.

---

## 9. Pengujian Lintas Sistem (*Cross-Cutting*)

- [ ] **SYS-01 — Konsistensi Pagination di Semua 8 Daftar**
  - **Langkah:** Cek opsi `25 / 50 / 100 / Semua` & auto-reset ke Halaman 1 saat filter/search diubah di: Pesanan, Work Order, Arus Kas (Transaksi & Laba/Rugi), Biaya, Pelanggan, Inventaris, dan Tempat Sampah.
  - **Hasil yang Diharapkan:** Semua 8 daftar memakai tampilan pagination yang seragam dan selalu reset ke Halaman 1 saat filter diubah.
- [ ] **SYS-02 — Custom Dialog & Tema Gelap/Terang**
  - **Langkah:** Uji aksi hapus/konfirmasi di berbagai menu & toggle Dark/Light Mode.
  - **Hasil yang Diharapkan:** Tidak ada popup `window.confirm()` / `window.alert()` bawaan browser; seluruh teks, tabel, badge, dan modal terbaca jelas di mode gelap maupun terang.
- [ ] **SYS-03 — Responsivitas Layar Kecil**
  - **Langkah:** Buka DevTools (viewport `390px` mobile & `768px` tablet).
  - **Hasil yang Diharapkan:** Sidebar collapse menjadi drawer, tabel bisa di-scroll horizontal tanpa merusak layout halaman, modal tidak terpotong layar.
- [ ] **SYS-04 — Persistensi Data SQLite**
  - **Langkah:** Hentikan server lalu jalankan ulang (`npm run dev` / `pm2 restart`). Refresh dashboard.
  - **Hasil yang Diharapkan:** Semua data Pesanan, SPK, Arus Kas, Biaya, Konfigurasi ROI, dan Inventaris tetap utuh dan tidak ter-seed ulang/duplikat.

---

## Catatan Temuan / Bug (Diisi Saat Pengujian)

| No | ID Skenario | Deskripsi Temuan | Prioritas | Status |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |

**Kesimpulan Akhir:** `[ ] Lolos Uji (Siap Deploy)` / `[ ] Perlu Perbaikan`
