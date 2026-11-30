# Spesifikasi Antarmuka, Pintasan Keyboard, & Ergonomi Kasir (UI-UX-SPEC) — POS-Kasir

Dokumen ini mendefinisikan struktur layar, perilaku *Barcode Scanner USB*, pemetaan pintasan keyboard (*shortcuts*), dan alur interaksi pengguna agar **Cashier** dan **Admin** dapat bekerja dengan cepat tanpa bergantung pada mouse.

---

## 1. Prinsip Desain Antarmuka Kasir Minimarket

1. **Keyboard-First & Scanner-Ready**: Di layar kasir (**POS Register**), seluruh aksi harian dapat dilakukan 100% melalui keyboard dan *Barcode Scanner*.
2. **Kontras Tinggi & Keterbacaan Jarak Meja Kasir**: Angka `Total Tagihan`, `Tunai Diterima`, dan `Kembalian` menggunakan ukuran font ekstra besar (`32px`–`48px`, `tabular-nums` / *monospace alignment*) agar mudah terlihat oleh kasir maupun pembeli.
   - Label, petunjuk input, dan aksi kasir nonaktif tetap terbaca dengan kontras minimal 4,5:1. Uji build pilot pada Chromium 109 untuk memastikan warna header, peredup dialog, dan teks tetap tampil pada layar 1024 × 680 dan 1366 × 768.
3. **Umpan Balik Instan (Visual & Audio)**:
   - Scan berhasil $\rightarrow$ *highlight* hijau singkat pada baris item yang bertambah.
   - Scan gagal (barcode tidak dikenal atau **Stok = 0**) $\rightarrow$ bunyi *error beep* (Web Audio API oscillator singkat) + banner peringatan merah jelas di bagian atas keranjang.
4. **Indikator Status LAN & Terminal Selalu Terlihat**: Bilah atas (*Top Bar*) selalu menampilkan:
   - Nama terminal, mode, dan status LAN dengan teks **LAN terhubung** atau **LAN terputus**. Detail alamat server tersedia pada keterangan status.
   - Nama **User** yang sedang aktif beserta badge perannya (`CASHIER` atau `ADMIN`).

---

## 2. Deteksi *USB Barcode Scanner* (HID Keyboard Wedge)

*Barcode Scanner USB* standar bekerja dengan mengetikkan karakter kode barang secara beruntun dengan sangat cepat ($\le 30\text{ ms}$ antar karakter) lalu diakhiri tombol `Enter`.

### Aturan Implementasi `useBarcodeScanner` Hook
1. **Tangkap Global di Layar POS**: Listener `keydown` tingkat `window` memantau jeda waktu (`performance.now()`) antar karakter yang dapat dicetak (*printable characters*).
2. Jika terdapat rangkaian $\ge 3$ karakter beruntun dengan jeda antar karakter $< 40\text{ ms}$ yang diakhiri `Enter` (bahkan ketika kursor tidak sedang berada di kotak pencarian), sistem mengenalinya sebagai input **Barcode Scanner** dan langsung memanggil `find_product_by_code(code)`.
3. Kotak input utama di kiri atas layar POS juga berfungsi ganda: kasir dapat langsung men-scan barcode di sana **atau** mengetik nama/SKU barang secara manual lalu memilih dari daftar *dropdown* hasil pencarian dengan tombol panah `↑` / `↓` dan `Enter`.

---

## 3. Peta Pintasan Keyboard (`Keyboard Shortcuts`) di Layar POS

Tampilkan pintasan pada aksi terkait. Gunakan legenda hanya untuk pintasan yang tidak memiliki tombol tetap, seperti navigasi baris. Pada jendela 1024 × 680, pertahankan identitas terminal, status LAN dan shift, profil, total transaksi, dan aksi pembayaran dalam jangkauan.

| Tombol | Aksi di Layar POS | Perilaku Detail |
| :--- | :--- | :--- |
| **`F1`** | Fokus Input Scan / Cari Barang | Memindahkan fokus kursor langsung ke kolom input Barcode / Pencarian Produk dan memilih seluruh teks di dalamnya. |
| **`F2`** | Ubah Kuantitas (`Qty`) | Membuka input ubah jumlah bulat pada baris **Line Item** yang sedang dipilih (atau item terakhir yang baru di-scan). Menekan `Enter` menyimpan jumlah baru (divalidasi $\le \text{stock}$). |
| **`↑` / `↓`** | Navigasi Baris Keranjang | Memindahkan baris **Line Item** yang aktif di tabel keranjang belanja. |
| **`Delete`** | Hapus Item dari Keranjang | Menghapus baris **Line Item** yang sedang dipilih dari keranjang. |
| **`F4`** | Tahan Pesanan (**Hold Bill**) | Menyimpan keranjang saat ini sebagai **Held Bill** ke **Server Terminal** (meminta catatan singkat opsional, tekan `Enter` untuk langsung simpan). |
| **`F5`** | Panggil Pesanan (**Recall Held Bill**) | Membuka modal daftar **Held Bill** aktif dari seluruh meja kasir lengkap dengan jumlah badge. |
| **`F6`** | Riwayat Transaksi Hari Ini & **Void** | Membuka panel/modal daftar transaksi **Sale** hari ini untuk keperluan **Reprint** atau **Void**. |
| **`F7`** | Mutasi kas | Membuka dialog mutasi kas, atau dialog buka shift ketika belum ada shift aktif. |
| **`F8`** | Bayar Tunai (Buka Modal Pembayaran) | Membuka modal input uang tunai diterima dan langsung memfokuskan kursor ke nominal uang tunai. |
| **`F9`** | Bayar Uang Pas (*Quick Exact Cash*) | Jika keranjang tidak kosong, membuka dialog dengan nominal uang pas. Di dalam dialog, F9 hanya mengisi nominal. Tekan Enter atau pilih Bayar & cetak struk untuk mencatat transaksi. Saat total berubah, pertahankan nominal sebelumnya sampai dikoreksi oleh kasir. |
| **`F10`** | Cetak Ulang Struk Terakhir (**Reprint**) | Mencetak ulang struk transaksi terakhir yang baru saja diselesaikan di terminal ini (dengan label `"CETAKAN ULANG"`). |
| **`Esc`** | Tutup Modal / Bersihkan Pencarian | Menutup modal yang sedang terbuka atau mengembalikan fokus ke input scan utama. |

---

## 4. Struktur Tata Letak per Layar (Wireframes)

### 4.1. Layar Setup Awal (*First-Run Wizard*)
Ditampilkan hanya ketika `terminal_mode == "UNCONFIGURED"`:
- **Langkah 1**: Dua kartu pilihan besar:
  1. **Komputer utama toko (`Server Terminal`)** — *"Pilih ini untuk 1 komputer utama toko yang menyimpan database dan juga dipakai sebagai kasir."*
  2. **Kasir pendamping (`Client Terminal`)** — *"Pilih ini untuk 3–5 komputer kasir lain yang terhubung ke Komputer Server via LAN."*
- **Langkah 2A (Jika Server)**: Form `Nama Toko`, `Alamat`, `Telepon`, `Nama Terminal`, serta pembuatan akun **Admin Pertama** (`Username`, `Nama Lengkap`, `Password`, `PIN 6 Digit`).
- **Langkah 2B (Jika Client)**: Form `IP Server` (contoh `192.168.1.10`), `Port` (`3847`), `Pairing Code` (6 karakter), `Nama Terminal` (contoh `Kasir 2`), tombol **Uji Koneksi**, dan tombol **Simpan & Masuk**.

### 4.2. Layar Kasir Utama (`PosRegisterPage`)
Pada ukuran jendela operasional, keranjang dan pembayaran berada dalam dua kolom dengan area gulir internal. Jika ruang menyempit ketika tampilan diperbesar, kedua kolom dapat ditumpuk dan digulir.

- Bilah atas memuat identitas terminal, navigasi sesuai peran, status LAN, shift, dan akun.
- Keranjang menempatkan **Pindai atau cari barang (F1)** di atas tabel. Nama dan SKU tampil di tiap baris. Barcode dan stok tersedia pada baris terpilih.
- Ringkasan menempatkan subtotal, diskon, dan total di atas aksi shift dan transaksi. **Bayar tunai (F8)** dan **Uang pas (F9)** berada di bagian bawah panel.
- Legenda bawah menjelaskan navigasi dengan panah dan penghapusan dengan Del.

### 4.3. Modal Pembayaran Tunai (`PaymentModal`)
Saat `F8` atau `F9` ditekan:
- Menampilkan `TOTAL TAGIHAN` besar di atas.
- Input `Nominal Tunai Diterima` (otomatis terfokus).
- Tombol pecahan cepat: `[Uang Pas]`, `[Rp 20.000]`, `[Rp 50.000]`, `[Rp 100.000]`.
- Menampilkan `KEMBALIAN` secara *live* (hijau jika $\ge 0$, merah `"Kurang Rp ..."` jika uang belum cukup).
- Menekan `Enter` saat nominal cukup langsung mengeksekusi transaksi atomik, mencetak struk, membuka laci uang, dan menampilkan **Layar Sukses & Nominal Kembalian Besar** (tekan `Enter` atau `Esc` untuk kembali ke kolom pindai).

Input tunai menerima rupiah utuh, termasuk nominal yang bukan kelipatan Rp100. Dialog menahan fokus keyboard dan mengembalikannya ke langkah yang relevan saat ditutup. Jika total Server Terminal berubah, dialog pembayaran menunjukkan total sebelumnya dan total baru. Pertahankan nominal tunai yang sudah diterima dan minta konfirmasi ulang. F9 pada dialog ini hanya mengisi nominal uang pas. Jika status pembayaran belum diketahui, tampilkan ID dan fokuskan tombol pemeriksaan ulang. Jika pembayaran tercatat tetapi cetak gagal, tampilkan nomor struk dan fokuskan Cetak Ulang.

### 4.4. Modal Otorisasi `Void` dengan PIN Admin (`VoidPinModal`)
Saat **Cashier** (atau **Admin**) memilih tombol **Batalkan transaksi** pada salah satu transaksi di **Riwayat Transaksi Hari Ini**:
- Menampilkan ringkasan struk yang akan dibatalkan (`No. Struk`, `Jam`, `Total Rp`, daftar barang).
- Input wajib: **Alasan Pembatalan** (pilihan cepat: *"Salah Input Barang/Jumlah"*, *"Pembeli Batal Beli"*, atau ketik alasan lain).
- Input wajib: **PIN Admin (4–6 digit)** bertipe `password` (`******`).
- Tombol **Konfirmasi pembatalan** mencatat pembatalan dan mengembalikan stok sesuai aturan transaksi.

### 4.5. Navigasi & Hak Akses Layar Berdasarkan 4 Peran
Bilah navigasi (`TopBar`) secara otomatis menyesuaikan tab yang tampil berdasarkan peran pengguna yang login:
- **`ADMIN`**: Akses penuh ke seluruh tab (🛒 Kasir POS, 📦 Katalog Produk, 📋 Penyesuaian Stok, 📊 Laporan, 👥 Pengguna, ⚙️ Pengaturan).
- **`CASHIER`**: 🛒 Kasir (POS), Riwayat Transaksi Hari Ini, dan ⚙️ Pengaturan (khusus tab Printer Lokal).
- **`STOCK` (Petugas Stok)**: 📦 Katalog Produk (harga jual/diskon dikunci), 📋 Penyesuaian Stok & Opname (beserta tab Persetujuan Tertunda), 📊 Laporan Stok Inventaris, dan ⚙️ Pengaturan (tab Printer Lokal). Dilarang mengakses tab Kasir (POS).
- **`REPORTER` (Petugas Laporan)**: 📊 Laporan Lengkap (Penjualan, Shift, Keuangan/Arus Kas, Laba Kotor, dan Inventaris Stok) dan ⚙️ Pengaturan (tab Printer Lokal). Dilarang mengakses tab Kasir (POS) maupun modifikasi data.

Rincian Halaman:
1. **🛒 Kasir (POS)**: Layar kasir utama (hanya untuk `ADMIN` dan `CASHIER`).
2. **📦 Produk (`ProductsPage`)**:
   - Tabel pencarian & filter kategori, indikator warna merah pada baris dengan `Stok = 0` dan kuning untuk `Stok <= 5`.
   - Tombol **+ Tambah Produk**, **Import Excel**, dan **Export Excel**.
   - Form **Tambah Produk** langsung memfokuskan Kode Barcode. Scanner USB HID mengisi kolom tersebut, lalu Enter memindahkan fokus ke Nama Produk. Pengguna juga dapat mengetik kode secara manual.
   - Untuk peran `STOCK`, input harga jual (`selling_price`), diskon, dan harga grosir otomatis dinonaktifkan (read-only).
3. **📋 Stok Masuk / Koreksi (`StockAdjustmentPage`)**:
   - Form tambah mutasi stok (`RESTOCK`, `DAMAGE`, `LOSS`, `CORRECTION`), Stock Opname massal, dan riwayat mutasi.
   - Tab / Banner **Antrean Persetujuan Stok**: menampilkan pengajuan tertunda (`PENDING`) yang melewati ambang batas nominal/persen, dengan tombol Setujui (meminta PIN Admin) dan Tolak.
4. **📊 Laporan (`ReportsPage`)**:
   - Tab navigasi internal: **Penjualan**, **Shift Kasir**, **Keuangan / Arus Kas**, **Laba Kotor**, dan **Inventaris Stok**.
   - Tombol aksi: **Ekspor Excel (.xlsx)**, **Simpan ke Folder**, dan **Cetak Laporan** (A4/PDF dan Ringkasan Thermal).
5. **👥 Pengguna (`UsersPage`)**:
   - Daftar akun dengan filter 4 peran: `ADMIN`, `CASHIER`, `STOCK`, `REPORTER`.
   - Modal tambah/edit pengguna dengan dropdown peran, badge warna indikator, dan validasi PIN (hanya wajib dan dapat diisi jika peran = `ADMIN`).
6. **⚙️ Pengaturan (`SettingsPage`)**:
   - **Tab Printer Lokal (Tersedia untuk Seluruh Peran)**: Pilih Printer Windows, Lebar Kertas (`58mm` / `80mm`), toggle Buka Laci Otomatis, toggle Pratinjau Struk di Layar, tombol **Test Print**, dan **Test Buka Laci**. Daftar printer menampilkan status sebagai teks. Detail printer terpilih memakai ikon aplikasi.
   - **Tab Toko & Jaringan LAN (Khusus Admin)**: Ubah Identitas Toko, Ambang Batas Persetujuan Stok (Nominal Rupiah & Persentase), serta Pengaturan LAN / Pairing Code.
   - **Tab Database & Backup (Khusus Admin di Server Terminal)**: **Buat cadangan** membuka dialog pilih folder dan menyimpan file `.db` dengan nama otomatis. **Pilih file cadangan** membuka dialog pilih file `.db`, lalu menampilkan pratinjau dan tombol konfirmasi pemulihan.
