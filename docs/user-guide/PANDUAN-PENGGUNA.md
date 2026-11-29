# Panduan Lengkap Penggunaan Aplikasi Mudita Mart (v2.6.0)

**Dokumen Panduan Operasional & Pelatihan Pengguna Akhir (User Manual)**
Versi Aplikasi: **Mudita Mart v2.6.0** | Platform: **Windows 10 / 11 (64-bit)** | Pengembang: **BimaDev untuk SMK Mudita**

Panduan ini disusun agar seluruh tim toko — mulai dari Pemilik/Admin, Kasir, Petugas Stok/Gudang, hingga Staf Keuangan/Pelaporan — dapat mempelajari dan mengoperasikan seluruh fitur **Mudita Mart** secara mandiri, cepat, dan aman tanpa salah langkah. Setiap bab dilengkapi label peran yang relevan, langkah bernomor, tangkapan layar asli aplikasi, serta kotak **TIPS**, **PENTING**, dan **PERHATIAN** untuk menghindari kesalahan umum di lapangan.

---

## Daftar Isi

1. **Bab 1 — Pengenalan Aplikasi, Peran Pengguna & Checklist Harian**
2. **Bab 2 — Instalasi Windows & Setup Awal Terminal (Server & Client LAN)**
3. **Bab 3 — Login, Navigasi Utama & Proteksi Logout Shift**
4. **Bab 4 — Panduan Kasir / POS (Transaksi, Diskon, Grosir, Struk & Shift)**
5. **Bab 5 — Manajemen Produk, Harga Grosir & Impor/Ekspor Excel**
6. **Bab 6 — Penyesuaian Stok, Riwayat, Stok Opname Massal & Persetujuan**
7. **Bab 7 — Laporan & Analitik Bisnis (5 Modul Laporan Lengkap)**
8. **Bab 8 — Manajemen Pengguna & Keamanan PIN Otorisasi**
9. **Bab 9 — Pengaturan Terminal, Printer Thermal, LAN & Backup/Restore Database**
10. **Bab 10 — Daftar Pintasan Keyboard Kasir (F1–F10) & FAQ Troubleshooting Lapangan**

---

## Bab 1 — Pengenalan Aplikasi, Peran Pengguna & Checklist Harian

**Peran terkait:** `[ADMIN]` `[KASIR]` `[STOK]` `[LAPORAN]`

**Mudita Mart** adalah aplikasi kasir (*Point of Sale*) desktop khusus ritel/minimarket yang berjalan lokal di jaringan toko (LAN) tanpa bergantung pada koneksi internet. Seluruh data produk, stok, transaksi, shift kasir, dan laporan disimpan terpusat di satu **Komputer Utama (Server Terminal)** menggunakan database SQLite berkecepatan tinggi, sementara hingga **5 komputer kasir pendamping (Client Terminal)** terhubung melalui jaringan LAN terenkripsi (HTTPS + *Pairing Code*).

### 1.1 Empat Peran Pengguna & Hak Akses

Aplikasi memisahkan hak akses ke dalam 4 peran agar operasional toko tertib dan aman dari kebocoran data harga modal (HPP) maupun pembatalan transaksi sepihak:

| Peran Pengguna | Menu yang Tersedia | Kewenangan Utama | Batasan Keamanan |
| :--- | :--- | :--- | :--- |
| **Admin (`ADMIN`)** | Kasir, Produk, Stok, Laporan, Pengguna, Pengaturan | Akses penuh seluruh sistem, ubah harga jual/modal, setujui penyesuaian stok, otorisasi *Void* dengan PIN, kelola akun, backup/restore database. | Wajib memiliki **PIN Otorisasi (4–6 digit)** dan tidak dapat menonaktifkan akun sendiri. |
| **Kasir (`CASHIER`)** | Kasir, Printer | Buka/tutup shift kasir, melayani penjualan, tahan/panggil transaksi, cetak ulang struk, catat mutasi kas laci, atur printer lokal meja kasirnya. | Tidak melihat harga modal (HPP), tidak bisa mengubah katalog/stok, dan *Void* transaksi wajib PIN Admin. |
| **Petugas Stok (`STOCK`)** | Produk, Stok, Laporan Stok, Printer | Tambah/edit katalog dasar, catat barang masuk/rusak/hilang/koreksi, jalankan Stok Opname Massal, lihat Laporan Stok. | Tidak mengubah harga jual/modal, tidak melayani kasir; selisih stok di atas ambang batas otomatis masuk antrean persetujuan Admin. |
| **Petugas Laporan (`REPORTER`)** | Laporan, Printer | Mengakses seluruh 5 modul laporan (Keuangan, Laba Kotor, Stok, Penjualan, Riwayat Shift) serta ekspor Excel/PDF/Thermal. | Hanya baca (*read-only*); tidak dapat melakukan transaksi kasir, ubah produk, atau ubah pengaturan sistem. |

TIPS: Untuk minimarket dengan 1–2 orang staf, Pemilik dapat menggunakan akun Admin untuk operasional kasir sekaligus pengelolaan toko. Namun, sangat disarankan membuat akun **Kasir** terpisah bagi karyawan agar setiap transaksi dan selisih kas laci tercatat atas nama kasir yang bertugas.

### 1.2 Checklist Operasional Harian Minimarket

Ikuti urutan rutin berikut setiap hari agar catatan kas dan stok selalu cocok 100%:

| Waktu | Petugas | Langkah Rutin Harian |
| :--- | :--- | :--- |
| **Pagi (Buka Toko)** | Admin / Kasir | 1. Nyalakan **Server Terminal** terlebih dahulu, lalu buka aplikasi Mudita Mart. 2. Nyalakan **Client Terminal** (jika ada) dan pastikan indikator **LAN terhubung** berwarna hijau. 3. Pastikan printer thermal menyala & kertas struk cukup. 4. Kasir login dan klik **Buka Shift** dengan menghitung uang modal awal (*float*) di laci. |
| **Jam Operasional** | Kasir & Stok | 1. Layani transaksi dengan scan barcode atau pencarian `F1`. 2. Catat setiap uang keluar/masuk operasional laci melalui **Mutasi Kas (`F7`)**. 3. Petugas Stok mencatat barang datang dari supplier melalui menu **Stok → + Masuk**. |
| **Ganti Shift / Sore** | Kasir | 1. Hitung seluruh uang kertas & koin fisik di laci (*Blind Close*). 2. Klik **Tutup Shift (Z)**, masukkan nominal fisik, cetak **Laporan Z**, lalu serahkan uang ke Admin/Brankas. 3. Baru keluar (*Logout*) agar kasir berikutnya dapat login. |
| **Malam (Tutup Toko)** | Admin | 1. Pastikan seluruh kasir sudah menutup shift. 2. Tinjau **Laporan Keuangan** dan **Antrean Persetujuan Stok** (jika ada). 3. Buka **Pengaturan → Buat Cadangan (Backup SQLite)** dan simpan ke flashdisk/folder cadangan harian. |

---

## Bab 2 — Instalasi Windows & Setup Awal Terminal (Server & Client LAN)

**Peran terkait:** `[ADMIN]`

Satu file installer **Mudita Mart** yang sama (`Mudita Mart_2.6.0_x64-setup.exe` atau `.msi`) dipasang di **semua** komputer toko. Saat pertama kali dibuka, aplikasi menampilkan layar **Konfigurasi Awal Terminal** untuk memilih apakah komputer tersebut menjadi **Komputer Utama (Server Terminal)** atau **Kasir Pendamping (Client Terminal)**.

### 2.1 Instalasi di Windows 10 / 11

1. Jalankan file installer `Mudita Mart_2.6.0_x64-setup.exe` (atau file `.msi`) pada komputer Windows 10/11 64-bit.
2. Ikuti panduan pemasangan hingga selesai, lalu buka pintasan **Mudita Mart** di Desktop atau Start Menu.
3. Jika Windows Defender Firewall menampilkan pop-up permintaan izin akses jaringan saat pertama kali dijalankan pada komputer utama, centang **Private networks** lalu klik **Allow access** agar komputer kasir pendamping di jaringan LAN dapat terhubung ke port `3847`.

PENTING: Jika Anda melakukan pembaruan versi (upgrade) aplikasi di kemudian hari, perbarui **Server Terminal** dan seluruh **Client Terminal** secara bersamaan pada waktu toko tutup agar versi semua komputer selalu sama.

### 2.2 Memilih Fungsi Komputer (Setup Wizard)

Pada layar pembuka **Konfigurasi Awal Terminal**, terdapat 3 area penting:

![Layar Konfigurasi Awal Terminal dengan penomoran area](screenshots/01-setup-mode-annotated.png)

- **[1] Komputer utama toko (`Server Terminal`)**: Pilih ini **hanya pada 1 komputer pusat** yang menyimpan database SQLite toko. Komputer ini tetap bisa dipakai sebagai meja kasir (Kasir 1) sekaligus melayani permintaan data dari komputer kasir lain.
- **[2] Kasir pendamping (`Client Terminal`)**: Pilih ini untuk komputer meja kasir tambahan (Kasir 2, Kasir 3, dst.) atau komputer kantor Admin/Gudang yang terhubung lewat kabel LAN atau Wi-Fi lokal yang sama.
- **[3] Status Konfigurasi & Versi**: Menampilkan versi aplikasi aktif (`v2.6.0`) dan status `BELUM DIKONFIGURASI` (atau `PAIRING ULANG` saat menyambung ulang koneksi klien).

### 2.3 Langkah Setup Komputer Utama (Server Terminal)

Klik kartu **Pilih komputer utama**, lalu lengkapi formulir **Inisialisasi Server Terminal & Akun Admin Pertama**:

![Form Inisialisasi Server Terminal dan Akun Admin Pertama](screenshots/02-setup-server.png)

1. Pada kolom kiri (**1. Identitas Toko & Terminal**), isi **Nama Toko / Minimarket**, **Alamat Lengkap**, **Nomor Telepon** (informasi ini tercetak otomatis pada bagian atas struk belanja), dan **Nama Terminal** (contoh: `Kasir 1 (Server Utama)`).
2. Pada kolom kanan (**2. Akun Admin Pertama**), isi **Username Login** (contoh: `admin`), **Nama Lengkap**, **Kata Sandi** (minimal 6 karakter), dan **PIN Otorisasi Admin** (4–6 digit angka untuk menyetujui *Void* dan persetujuan stok).
3. Opsi **Muat Data Contoh**: Biarkan **tidak dicentang** untuk penggunaan toko sungguhan agar katalog bersih. Centang hanya jika Anda sedang mencoba latihan/demo aplikasi.
4. Klik tombol **Simpan & Aktifkan Server Terminal**. Aplikasi otomatis membuat database SQLite, sertifikat HTTPS LAN, serta **Pairing Code 6 karakter** untuk menyambungkan kasir pendamping.

PERHATIAN: Catat dan simpan **Kata Sandi** serta **PIN Admin** di tempat aman. Jangan pernah membagikan PIN Admin kepada kasir biasa karena PIN tersebut menjadi kunci otorisasi pembatalan transaksi (*Void*).

### 2.4 Langkah Setup Kasir Pendamping (Client Terminal)

Sebelum mengatur komputer kasir pendamping, pastikan **Server Terminal** sedang menyala dan buka menu **Pengaturan** di Server Terminal untuk melihat **Alamat IP LAN** (misalnya `192.168.1.10`), **Port LAN** (`3847`), dan **Pairing Code 6 karakter** (misalnya `MDT7K9`).

![Form Hubungkan Client Terminal ke Server LAN dengan hasil Uji Koneksi berhasil](screenshots/03-setup-client.png)

1. Pada komputer kasir pendamping, pilih kartu **Pilih kasir pendamping**.
2. Masukkan **Alamat IPv4 Server Terminal** (contoh: `192.168.1.10`) dan **Port LAN** (`3847`).
3. Masukkan **Pairing Code Toko (6 Karakter)** yang tampil di layar Pengaturan Server Terminal (contoh: `MDT7K9`).
4. Beri **Nama Terminal Kasir Ini** yang unik, misalnya `Kasir 2` atau `Kasir 3` (nama ini tercatat pada setiap struk dan laporan transaksi).
5. Klik tombol **Uji Koneksi LAN**. Jika berhasil, kotak hijau bertuliskan **Terhubung ke "Mudita Mart" — Pairing Code Terverifikasi** akan muncul dan sertifikat keamanan HTTPS server diverifikasi otomatis.
6. Klik **Simpan & Masuk ke Kasir** untuk menyelesaikan pemasangan.

TIPS: Disarankan mengatur **IP Statis (DHCP Reservation)** pada router Wi-Fi/LAN toko untuk komputer Server Terminal agar alamat IP-nya (`192.168.1.10`) tidak berubah-ubah saat router dimatikan.

---

## Bab 3 — Login, Navigasi Utama & Proteksi Logout Shift

**Peran terkait:** `[ADMIN]` `[KASIR]` `[STOK]` `[LAPORAN]`

### 3.1 Masuk ke Aplikasi (Layar Login)

Setiap petugas wajib masuk menggunakan akun pribadi masing-masing sebelum memulai pekerjaan:

![Layar Login Mudita Mart dengan indikator status Server LAN aktif](screenshots/04-login.png)

1. Perhatikan bagian kanan atas layar Login: pastikan lencana hijau **Server LAN Aktif (Port 3847)** atau **Terhubung ke 192.168.1.10:3847** menyala. Jika tertulis **Terputus dari Server** pada Client Terminal, periksa kabel LAN/Wi-Fi atau pastikan Server Terminal menyala (Anda juga dapat menekan tombol **Pasangkan ulang Client Terminal** jika IP atau Pairing Code Server berubah).
2. Ketik **Nama pengguna** (contoh: `kasir1` atau `admin`) dan **Kata sandi**.
3. Tekan tombol **Masuk** (atau tombol `Enter` pada keyboard). Aplikasi akan langsung mengarahkan Anda ke halaman utama sesuai peran Anda (Kasir → layar Kasir, Petugas Stok → Produk, Petugas Laporan → Laporan).

### 3.2 Memahami Bar Navigasi Atas (TopBar)

Di bagian paling atas layar aplikasi, terdapat bar hijau tua (**TopBar**) yang selalu terlihat di seluruh halaman:

- **Sisi Kiri**: Logo **Mudita Mart** serta nama & mode terminal aktif (`Kasir 1 (Server)` atau `Kasir 2 (Klien)`).
- **Sisi Tengah**: Menu navigasi sesuai peran akun (**Kasir**, **Produk**, **Stok**, **Laporan**, **Pengguna**, **Pengaturan / Printer**).
- **Sisi Kanan**: Status koneksi **LAN terhubung / LAN terputus**, status **Shift aktif / Shift belum dibuka**, jam digital toko, nama & peran pengguna yang sedang login, serta ikon **Keluar (Logout)** di pojok kanan atas.

### 3.3 Proteksi Logout Saat Shift Masih Aktif

Demi mencegah selisih kas akibat pergantian kasir tanpa setor uang laci, **Mudita Mart** melarang pengguna (baik Kasir maupun Admin) keluar dari akun apabila masih memiliki **Shift Kasir yang terbuka** di terminal tersebut.

![Modal Peringatan Proteksi Logout saat Shift Masih Aktif](screenshots/16-logout-blocked.png)

Jika Anda menekan ikon **Keluar** saat shift masih aktif, dialog peringatan **Shift Masih Aktif** akan muncul menampilkan terminal, waktu buka, dan modal awal shift. Klik **Tutup Shift Sekarang** untuk langsung menghitung uang laci dan menyelesaikan Laporan Z, lalu tekan **Selesai & Keluar Akun** agar pergantian shift berjalan rapi tanpa kehilangan data kas.

---

## Bab 4 — Panduan Kasir / POS (Transaksi, Diskon, Grosir, Struk & Shift)

**Peran terkait:** `[KASIR]` `[ADMIN]`

Layar Kasir dirancang **keyboard-first** dan mendukung penuh pemindai barcode USB (*USB HID Barcode Scanner*) sehingga kasir dapat melayani antrean panjang dengan cepat tanpa perlu sering menyentuh mouse.

### 4.1 Membuka Shift Kasir Baru (Wajib Sebelum Transaksi)

Saat Kasir pertama kali login dan belum ada shift aktif, layar otomatis menampilkan modal **Buka Shift Kasir Baru**:

![Modal Buka Shift Kasir Baru dengan input modal awal laci](screenshots/05-shift-open.png)

1. Hitung jumlah uang kembalian awal (*Modal Awal / Shift Float*) yang Anda terima di laci kasir.
2. Ketik nominalnya atau klik tombol cepat (**Rp 50.000**, **Rp 100.000**, **Rp 200.000**, atau **Rp 500.000**).
3. Isi **Catatan Pembukaan Shift** jika perlu (contoh: `Uang pecahan kecil lengkap 2rb dan 5rb`).
4. Klik **Buka Shift & Buka Register (Enter)**. Laci kasir kini siap melayani pelanggan, dan seluruh transaksi tunai serta mutasi kas akan terhubung ke shift ini.

### 4.2 Anatomi Layar Kasir / POS

Berikut tampilan utama layar Kasir saat sedang melayani pelanggan, lengkap dengan 6 zona kerja utama:

![Anatomi Layar Kasir POS dengan penomoran area 1 sampai 6](screenshots/06-pos-register-annotated.png)

- **[1] Bar Navigasi & Status Real-Time**: Memantau status `LAN terhubung`, status `Shift aktif`, jam toko, dan identitas kasir bertugas.
- **[2] Kolom Scan Barcode / Pencarian Cepat (`F1`)**: Fokus utama untuk menembakkan USB Barcode Scanner atau mengetik nama barang / kode SKU secara manual.
- **[3] Tabel Keranjang Belanja**: Menampilkan daftar belanja pelanggan lengkap dengan lencana **Harga Grosir otomatis** (hijau), **Diskon Promo** (oranye/kuning), petunjuk *upselling* grosir (misal *"Harga grosir mulai 12 botol seharga Rp 3.500"*), tombol ubah jumlah (`−` / `+` atau `F2`), harga coret, subtotal, dan tombol hapus (`Del`).
- **[4] Panel Ringkasan & Total Tagihan**: Menampilkan jumlah jenis & total unit barang, **Subtotal Kotor**, **Total Diskon/Hemat**, serta angka **Total Tagihan** berukuran besar dan kontras tinggi agar mudah dibaca kasir maupun pelanggan.
- **[5] Panel Shift & Tombol Aksi Cepat (`F4`–`F10`)**: Menampilkan Modal Awal shift, tombol **Tutup Shift (Z)**, **Tahan (`F4`)**, **Panggil (`F5`)** lengkap dengan jumlah transaksi ditahan, **Riwayat (`F6`)**, **Mutasi Kas (`F7`)**, **Cetak Ulang (`F10`)**, dan **Laporan X** (audit sementara tanpa menutup shift).
- **[6] Tombol Pembayaran Utama**: **Bayar Tunai (`F8`)** untuk input nominal uang pelanggan + hitung kembalian, atau **Uang Pas (`F9`)** untuk penyelesaian kilat saat pelanggan membayar dengan uang pas.

### 4.3 Memindai Barcode & Mencari Produk Cepat

1. **Menggunakan USB Barcode Scanner**: Arahkan scanner ke barcode barang dan tekan pelatuknya. Scanner USB bekerja secara global di layar Kasir — barang langsung masuk ke keranjang disertai bunyi *beep* konfirmasi. Memindai barang yang sama berulang kali otomatis menambah jumlah (`Qty`) pada baris yang sama.
2. **Mencari Barang Tanpa Barcode (`F1`)**: Tekan `F1` (atau klik kolom pencarian), lalu ketik sebagian nama barang, kode SKU, atau angka barcode (contoh: `mi`).

![Dropdown pencarian cepat produk dengan highlight hijau dan lencana stok](screenshots/07-pos-search-dropdown.png)

3. Gunakan tombol panah **Atas (`↑`)** dan **Bawah (`↓`)** untuk memilih barang — baris aktif ditandai latar hijau kontras tinggi beserta lencana **`↵ Enter`**. Tekan **`Enter`** untuk memasukkan barang ke keranjang.
4. **Mengubah Jumlah Barang (`F2`)**: Pilih baris barang dengan panah `↑`/`↓` (atau klik barisnya), tekan **`F2`**, ketik jumlah baru (misal `5`), lalu tekan `Enter`. Anda juga dapat mengklik tombol **`−`** atau **`+`** di baris tersebut.
5. **Menghapus Barang**: Pilih baris barang lalu tekan tombol **`Delete`** di keyboard, atau klik ikon tempat sampah di ujung kanan baris.

PENTING: **Aturan Harga Grosir & Diskon Otomatis** — Saat jumlah pembelian suatu barang mencapai batas minimum grosir (misal Indomie Goreng ≥ 5 pcs), sistem otomatis mengaktifkan **Harga Grosir** dan menonaktifkan diskon reguler pada item tersebut agar margin keuntungan toko tetap terjaga. Sistem juga **memblokir otomatis** jika stok barang habis (`0`) atau jumlah di keranjang melebihi sisa stok di server.

### 4.4 Melakukan Pembayaran Tunai (`F8`) & Uang Pas (`F9`)

1. Setelah seluruh belanjaan masuk keranjang, sebutkan **Total Tagihan** kepada pelanggan.
2. Tekan **`F8`** (atau klik **Bayar tunai**) untuk membuka modal pembayaran:

![Modal Pembayaran Tunai dengan tombol nominal cepat dan kembalian otomatis](screenshots/08-pos-payment.png)

3. Ketik nominal uang tunai yang diserahkan pelanggan (menerima nominal rupiah utuh, misal `88800` atau `100000`), atau klik tombol pecahan cepat yang tersedia (**Uang Pas**, **Rp 10.000**, **Rp 20.000**, **Rp 50.000**, **Rp 100.000**).
4. Periksa angka **Kembalian** yang tampil otomatis di layar.
5. Tekan **`Enter`** (atau klik **Proses Pembayaran**). Stok barang langsung terpotong secara atomik di server, laci kasir RJ11 terbuka otomatis (jika fitur diaktifkan), dan struk dikirim ke printer thermal.
6. **Jalur Kilat Uang Pas (`F9`)**: Jika pelanggan membayar dengan uang pas, tekan **`F9`** untuk memunculkan dialog konfirmasi singkat lalu tekan `Enter` untuk menyelesaikan transaksi lebih cepat.

### 4.5 Pratinjau & Cetak Ulang Struk Belanja

Apabila opsi pratinjau layar aktif di Pengaturan Printer, modal **Pratinjau Struk** muncul segera setelah pembayaran tercatat:

![Modal Pratinjau Struk Thermal 58mm dengan rincian harga grosir dan kembalian](screenshots/09-pos-receipt-preview.png)

- Layar menampilkan **Kembalian** dalam huruf besar di bagian atas agar kasir tidak salah mengambil uang kembalian.
- Jika printer tiba-tiba mati/kertas habis saat checkout, transaksi tetap aman tercatat di database; layar menampilkan pesan gagal cetak dan langsung memfokuskan tombol **Cetak ulang struk (`F10`)** agar kasir dapat mencetak ulang begitu kertas diganti.
- Tekan **`Enter`** (tombol **Selesai**) atau **`Esc`** untuk menutup pratinjau dan langsung kembali ke layar kasir kosong untuk pelanggan berikutnya.

TIPS: Mencetak ulang struk (`F10`) secara sengaja **tidak memicu** sinyal buka laci kasir (*cash drawer*) demi mencegah celah pencurian uang laci, dan pada struk tercetak tanda `*** CETAKAN ULANG ***`.

### 4.6 Menahan & Memanggil Kembali Transaksi (`F4` & `F5`)

Ketika pelanggan tiba-tiba ingin mengambil barang tambahan di rak sementara antrean di belakangnya menunggu, jangan hapus keranjang belanja tersebut:

1. Tekan **`F4`** (tombol **Tahan**) lalu masukkan label pengingat singkat (contoh: `Ibu Rina — ambil telur dulu`) dan simpan. Keranjang kasir kembali kosong untuk melayani pelanggan berikutnya.
2. Ketika pelanggan tersebut kembali, tekan **`F5`** (tombol **Panggil**) untuk membuka daftar **Transaksi Ditahan**:

![Modal Daftar Transaksi Ditahan atau Held Bills](screenshots/10-pos-held-bills.png)

3. Klik tombol **Panggil ke Keranjang** pada antrean yang sesuai. Seluruh barang kembali masuk ke keranjang dan harga serta ketersediaan stok dicek ulang otomatis terhadap kondisi terbaru di server.

PENTING: Transaksi yang ditahan (*Held Bill*) **tidak mengunci/memotong stok** sebelum benar-benar dibayar, sehingga pelanggan lain tetap dapat membeli barang di rak tanpa hambatan.

### 4.7 Mencatat Mutasi Kas Laci (`F7` — Kas Masuk / Kas Keluar)

Setiap kali uang tunai dimasukkan ke laci di luar transaksi penjualan (misalnya Admin menambah uang pecahan kecil) atau diambil dari laci untuk biaya operasional toko (misalnya bayar galon air, beli plastik kresek, atau setor sebagian uang ke brankas), **wajib** dicatat melalui **`F7` (Mutasi Kas)**:

![Modal Mutasi Kas Laci untuk pencatatan Kas Masuk dan Kas Keluar](screenshots/11-pos-cash-movement.png)

1. Tekan **`F7`** atau klik tombol **Mutasi Kas**.
2. Pilih jenis mutasi: **Kas Masuk (+)** atau **Kas Keluar (−)**.
3. Masukkan **Nominal (Rp)** dan wajib tulis **Alasan / Keterangan** secara jelas.
4. Klik **Simpan Mutasi Kas**. Nominal ini otomatis diperhitungkan dalam angka **Ekspektasi Kas** saat tutup shift nanti sehingga kasir tidak dituduh mengalami selisih kas.

### 4.8 Riwayat Transaksi Hari Ini (`F6`), Cetak Ulang & Pembatalan (*Void*)

Untuk mencari struk transaksi yang baru saja terjadi pada hari ini, tekan **`F6`** (atau klik **Riwayat**) guna membuka laci **Riwayat Transaksi Hari Ini**:

![Laci Riwayat Transaksi Hari Ini dengan tombol Cetak Ulang dan Batalkan](screenshots/12-pos-today-sales.png)

Dari laci ini, kasir dapat melihat rincian item setiap struk, menekan **Cetak Ulang** untuk mencetak salinan struk, atau menekan tombol **Batalkan (Void)** jika transaksi perlu dibatalkan (misalnya salah input atau pelanggan batal membeli).

![Modal Pembatalan Transaksi Void yang memerlukan verifikasi PIN Admin](screenshots/13-pos-void-pin.png)

**Prosedur Pembatalan Transaksi (*Void*):**
1. Klik tombol **Batalkan / Void** pada struk yang dimaksud (dapat dilakukan dari Laci Riwayat `F6` maupun dari menu **Laporan → Penjualan & Struk**).
2. Panggil **Admin** untuk mengetikkan **PIN Otorisasi Admin (4–6 digit)** secara langsung.
3. Wajib isi **Alasan Pembatalan** (contoh: `Pelanggan salah pilih varian sabun`).
4. Klik **Konfirmasi Batalkan Transaksi**. Sistem secara atomik:
   - Mengubah status struk menjadi **`VOIDED`** (data struk tidak dihapus demi jejak audit).
   - **Mengembalikan stok** seluruh barang pada struk tersebut ke database secara otomatis.
   - Jika *Void* dilakukan setelah shift asal sudah ditutup, sistem otomatis mencatat mutasi **pengembalian uang tunai** pada shift yang sedang aktif sambil mempertahankan keutuhan Laporan Z lama.

### 4.9 Menutup Shift Kasir (Blind Close & Laporan Z)

Di akhir jam kerja atau saat pergantian kasir, tutup shift melalui tombol hitam **Tutup shift (Z)** di panel kanan layar Kasir:

![Modal Tutup Shift Kasir dengan prinsip Blind Close](screenshots/14-pos-shift-close.png)

1. Aplikasi menerapkan **Prinsip Blind Close**: sistem sengaja **menyembunyikan** nominal ekspektasi kas sementara waktu agar kasir menghitung uang kertas & koin fisik di laci secara jujur dan teliti.
2. Masukkan hasil hitungan fisik pada kolom **Total Uang Fisik di Laci Tunai** (contoh: `2470500`) dan tambahkan catatan penutupan jika perlu.
3. Klik **Tutup Shift & Cetak Laporan Z (Enter)**. Sistem langsung menyimpan hasil rekonsiliasi secara permanen, menghitung **Selisih Kas** (`Kas Fisik − Ekspektasi Kas`), dan menampilkan **Pratinjau Struk Laporan Z**:

![Modal Pratinjau Struk Laporan Z Tutup Shift lengkap dengan rekonsiliasi kas](screenshots/15-pos-z-report-preview.png)

4. Periksa rincian **Modal Awal**, **Penjualan Tunai**, **Kas Masuk (+)**, **Kas Keluar (−)**, **Ekspektasi Kas**, **Kas Fisik Laci**, dan **SELISIH KAS**. Klik **Cetak Struk** untuk mencetak bukti fisik setoran kasir, lalu klik **Tutup (Esc)**.

TIPS: Jika di tengah shift Admin ingin mengecek perolehan sementara tanpa menutup shift kasir, klik tombol **Laporan X** di panel kanan layar Kasir.

---

## Bab 5 — Manajemen Produk, Harga Grosir & Impor/Ekspor Excel

**Peran terkait:** `[ADMIN]` `[STOK]` *(Catatan: hanya `[ADMIN]` yang dapat mengubah Harga Modal, Harga Jual, Diskon, Harga Grosir, dan Impor Excel)*

Menu **Produk** adalah pusat pengelolaan seluruh master data barang dagangan minimarket Anda.

### 5.1 Tampilan Katalog Produk

![Halaman Katalog Produk dengan kartu metrik, filter, dan tombol impor ekspor Excel](screenshots/17-products-catalog.png)

Bagian atas menampilkan 4 kartu metrik ringkas (**Total Katalog**, **Stok Menipis**, **Stok Habis**, dan **Produk Diskon Aktif**). Anda dapat mengklik kartu tersebut sebagai filter cepat, mengetik nama/SKU/barcode di kolom pencarian, atau mencentang **Tampilkan produk nonaktif** untuk melihat produk yang pernah dinonaktifkan (*soft-delete*).

### 5.2 Menambah & Mengedit Produk (Anti-Typo Kategori & Satuan)

Klik tombol hijau **`+ Tambah Produk`** (atau ikon pensil **Edit** pada baris produk) untuk membuka form data produk:

![Modal Tambah dan Edit Data Produk dengan dropdown Kategori dan Satuan](screenshots/18-products-form.png)

1. **Alur Cepat Scan Barcode**: Saat membuka form **Tambah Produk Baru**, kursor otomatis aktif di kolom **Kode Barcode** — tembakkan USB Barcode Scanner pada kemasan produk, lalu tekan `Enter` agar kursor langsung melompat ke kolom **Nama Produk**.
2. **Kode SKU**: Terisi otomatis (`PRD-...`) atau ketik kode internal toko Anda (wajib unik).
3. **Dropdown Kategori & Satuan Anti-Typo**: Pilih kategori (misal `Makanan`, `Minuman`, `Sembako`, `Snack`, `Alat Tulis`, dll.) dan satuan (`pcs`, `botol`, `pouch`, `pack`, `karung`, `kotak`, `dus`, dll.) langsung dari daftar standar agar laporan per kategori tidak terpecah akibat salah ketik huruf besar/kecil. Khusus Admin, tersedia opsi **`+ Tambah baru...`** dengan normalisasi otomatis.
4. **Harga Modal (HPP), Harga Jual & Diskon**: Masukkan Harga Modal dan Harga Jual. Pilih tipe diskon jika sedang promo: **Tanpa Diskon (`NONE`)**, **Diskon Nominal (`NOMINAL` — Rp)**, atau **Diskon Persen (`PERCENT` — %)**. Kotak hijau di bagian bawah langsung menampilkan **Harga Jual Efektif** dan **Estimasi Margin Laba / pcs** secara real-time.
5. **Stok Awal vs Penyesuaian Stok**: Kolom stok awal hanya diisi saat membuat produk baru. Untuk mengubah stok produk yang sudah ada, selalu gunakan menu **Stok (Penyesuaian Stok)** agar setiap perubahan terekam di riwayat audit.

### 5.3 Mengatur Harga Grosir / Bertingkat (*Tiered Pricing*)

Untuk mendorong pelanggan membeli dalam jumlah banyak (misal beli ≥ 5 pcs atau ≥ 10 pcs lebih murah), klik tab **Harga Grosir / Bertingkat** di bagian atas modal Edit Produk:

![Tab Harga Grosir atau Bertingkat pada Modal Produk](screenshots/19-products-tiers.png)

1. Klik **`+ Tambah Baris Grosir`**.
2. Isi **Beli Min. Qty** (minimal `2`, misal `5` dan `10`) beserta **Harga Grosir / Pcs** (contoh: harga normal Rp 3.500 → beli ≥ 5 pcs jadi Rp 3.200; beli ≥ 10 pcs jadi Rp 3.000).
3. Sistem secara otomatis memvalidasi agar Harga Grosir **tidak lebih rendah dari Harga Modal (HPP)** dan **lebih murah dari Harga Jual Normal**, serta langsung menampilkan **Hemat / Pcs** dan **Estimasi Margin** di setiap tingkat.
4. Klik **Simpan Produk**. Di layar Kasir, harga grosir ini langsung aktif otomatis begitu jumlah belanja mencapai batas minimal.

### 5.4 Unduh Template, Ekspor & Impor Massal Excel (`.xlsx`)

Untuk memasukkan ratusan barang sekaligus atau memperbarui harga secara massal:

1. Klik tombol **Template Excel** di kanan atas halaman Produk untuk mengunduh file `.xlsx` 2-sheet resmi (Sheet 1: `Data Produk` dengan format teks anti-notasi ilmiah untuk barcode dan dropdown Kategori/Satuan; Sheet 2: `Petunjuk & Aturan`).
2. Isi daftar produk pada Sheet 1 (kolom: `Kode SKU`, `Barcode`, `Nama Produk`, `Kategori`, `Satuan`, `Harga Modal (HPP)`, `Harga Jual`, `Tipe Diskon`, `Nilai Diskon`, `Stok Awal`, `Status Aktif`, `Min. Beli Grosir`, `Harga Grosir / Satuan`).
3. Klik **Impor Excel** lalu pilih file `.xlsx` Anda.
4. Aplikasi akan menampilkan **Modal Pratinjau Impor Katalog Produk** yang memvalidasi seluruh baris sebelum disimpan — memisahkan berapa **Produk Baru**, **Produk Diperbarui** (berdasarkan SKU sama), dan **Baris Error** (jika ada). Jika semua baris valid, klik **Simpan & Impor ke Database**.
5. Gunakan tombol **Ekspor Excel** kapan saja untuk mengunduh seluruh katalog aktif sebagai arsip atau bahan pembaruan harga.

---

## Bab 6 — Penyesuaian Stok, Riwayat, Stok Opname Massal & Persetujuan

**Peran terkait:** `[ADMIN]` `[STOK]`

Halaman **Penyesuaian Stok** pada versi **v2.6.0** menggunakan tata letak 4 tab penuh lebar yang dirancang khusus untuk kecepatan kerja gudang dan dukungan tembakan **USB Barcode Scanner** langsung di layar.

### 6.1 Tab 1: Penyesuaian Stok (Katalog Stok Cepat)

![Halaman Penyesuaian Stok dengan penomoran area 1 sampai 3](screenshots/20-stock-catalog-annotated.png)

- **[1] Navigasi 4 Tab Stok**: Berpindah cepat antara **Penyesuaian Stok**, **Riwayat Perubahan**, **Stok Opname Massal**, dan **Menunggu Persetujuan** (lencana merah menunjukkan jumlah pengajuan yang menunggu PIN Admin).
- **[2] Pencarian, Chip Filter Cepat & Scanner Aktif**: Saring katalog dengan 1 klik pada chip **Semua**, **Stok Habis**, atau **Menipis (≤5)**, pilih **Kategori**, dan ubah urutan (**Nama A–Z**, **Stok tersedikit**, **Stok terbanyak**). Saat berada di tab ini, Anda dapat langsung **memindai barcode barang dengan USB Scanner** untuk seketika membuka laci penyesuaian barang tersebut!
- **[3] Tombol Aksi Cepat di Tiap Baris**: Klik **`+ Masuk`** untuk langsung menambah barang datang dari supplier, atau klik **`Ubah`** untuk mencatat barang rusak, hilang, atau menyamakan stok fisik rak.

### 6.2 Menggunakan Laci Penyesuaian Stok (*Stock Adjust Drawer*)

Setelah mengklik **`+ Masuk`**, **`Ubah`**, atau memindai barcode barang, laci penyesuaian muncul di sisi kanan layar:

![Laci Penyesuaian Stok dengan penomoran area 1 sampai 4](screenshots/21-stock-adjust-drawer-annotated.png)

- **[1] Pilih 4 Kartu Aksi Visual**:
  - **Barang Masuk (`+`)**: Menambah stok dari supplier/gudang.
  - **Barang Rusak (`−`)**: Mengurangi stok akibat kemasan bocor, pecah, atau kedaluwarsa.
  - **Barang Hilang (`−`)**: Mengurangi stok akibat barang hilang atau selisih kurang.
  - **Set Stok Fisik (`=`)**: Menyamakan langsung stok sistem dengan hasil hitungan fisik asli di rak (termasuk angka `0` jika rak benar-benar kosong).
- **[2] Stepper Jumlah & Tombol Cepat**: Input otomatis terfokus; gunakan tombol **`−` / `+`**, ketik angka langsung, atau klik tombol pintas **`+1`**, **`+6`**, **`+12`**, **`+24`** (atau `1`, `2`, `5` untuk pengurangan).
- **[3] Chip Catatan Cepat**: Untuk *Barang Masuk*, catatan bersifat opsional (langsung tekan `Enter` untuk simpan cepat). Untuk *Barang Rusak*, *Hilang*, dan *Set Stok Fisik*, catatan **wajib diisi** — cukup klik 1 kali chip alasan cepat yang tersedia (seperti `Kemasan rusak`, `Kedaluwarsa`, `Hasil cek fisik rak`) atau ketik catatan khusus.
- **[4] Pratinjau Perubahan & Nilai HPP**: Menunjukkan perubahan stok secara jelas (contoh: `4 +13 → 17`) serta estimasi nilai modal (HPP) sebelum Anda menekan tombol **Simpan**.

PENTING: Jika Anda login sebagai **Petugas Stok (`STOCK`)** dan perubahan stok melebihi ambang batas toko (standar: nilai selisih HPP ≥ Rp 100.000 **atau** persentase perubahan ≥ 10%), laci akan menampilkan peringatan otomatis dan pengajuan akan dikirim ke tab **Menunggu Persetujuan** hingga disetujui Admin dengan PIN.

### 6.3 Tab 2: Riwayat Perubahan Stok

![Tab Riwayat Perubahan Stok dengan pencarian, filter jenis, dan tombol Ubah lagi](screenshots/22-stock-history.png)

Tab **Riwayat Perubahan** mencatat seluruh kronologi mutasi stok secara permanen (waktu, nama barang, jenis perubahan, stok sebelum → delta → stok sesudah, nama petugas, terminal, dan catatan). Gunakan kotak pencarian atau filter jenis (**Semua**, **Masuk**, **Rusak**, **Hilang**, **Koreksi**) untuk melacak selisih, atau klik tombol **Ubah lagi** di ujung kanan baris untuk langsung membuka laci penyesuaian barang tersebut.

### 6.4 Tab 3: Stok Opname Massal (Hitung Fisik Gudang / Rak)

Untuk audit stok berkala (mingguan/bulanan) terhadap banyak barang sekaligus, gunakan tab **Stok Opname Massal**:

![Tab Stok Opname Massal dengan sesi hitung fisik aktif dan kalkulasi selisih HPP](screenshots/23-stock-opname.png)

1. Jika belum ada sesi aktif, klik **Mulai Sesi Opname Baru**, beri nama sesi (contoh: `Opname Akhir Bulan — November 2026`), dan tulis catatan jika perlu.
2. Pilih mode pemindaian:
   - **`Tambah (+)`**: Setiap scan barcode atau input akan **menambahkan** jumlah ke hitungan fisik saat ini (cocok saat memindai satu per satu di rak).
   - **`Set Jumlah Pasti`**: Mengganti langsung angka hitungan fisik sesuai angka yang diketik.
3. Scan barcode atau ketik nama/SKU barang di kolom tengah, lalu tekan `Enter` (atau ubah langsung angka pada kolom **Hitungan fisik** lalu tekan `Enter` / klik di luar kolom).
4. Pantau kartu ringkasan di bagian atas (**Barang dihitung**, **Selisih lebih**, **Selisih kurang**, dan **Total selisih HPP**) serta gunakan chip filter **Semua**, **Ada Selisih**, dan **Cocok** untuk fokus memeriksa barang yang berselisih.
5. Gunakan tombol **Unduh Excel** untuk menyimpan lembar kerja audit opname.
6. Setelah seluruh hitungan diverifikasi, klik tombol hijau **Terapkan Hasil Opname** lalu masukkan **PIN Admin (4–6 digit)** untuk menyinkronkan seluruh selisih stok ke database secara serentak.

### 6.5 Tab 4: Menunggu Persetujuan Admin

![Tab Menunggu Persetujuan Admin berisi antrean perubahan stok besar](screenshots/24-stock-approvals.png)

Setiap pengajuan penyesuaian stok dari **Petugas Stok** yang melampaui ambang batas nominal HPP atau persentase akan tampil pada tab **Menunggu Persetujuan** lengkap dengan nilai HPP, persentase selisih, alasan, dan nama pengaju:
- **Bagi Admin**: Periksa kebenaran fisik barang, lalu klik **Setujui** (stok langsung diperbarui) atau **Tolak** (wajib isi alasan penolakan) dengan memasukkan **PIN Admin (4–6 digit)**.
- **Bagi Petugas Stok**: Dapat memantau status pengajuannya secara transparan pada tab ini.

---

## Bab 7 — Laporan & Analitik Bisnis (5 Modul Laporan Lengkap)

**Peran terkait:** `[ADMIN]` `[LAPORAN]` *(serta `[STOK]` khusus untuk modul Inventaris & Nilai Stok)*

Menu **Laporan** menyediakan 5 kartu modul analitik di bagian atas layar, lengkap dengan preset rentang tanggal cepat (**Hari Ini**, **Kemarin**, **7 Hari**, **Bulan Ini**), filter kasir/terminal, tombol **Ekspor Excel (`.xlsx`)**, **Cetak A4 / PDF**, serta **Cetak Struk Thermal**.

### 7.1 Modul 1 — Penjualan & Struk

![Laporan Penjualan dan Riwayat Struk Transaksi beserta Produk Terlaris dan Stok Menipis](screenshots/25-reports-sales.png)

Menampilkan ringkasan **Omzet Bersih**, **Total Diskon**, **Total Harga Pokok (HPP)**, **Laba Kotor**, dan **Jumlah Transaksi (Sukses & Void)**. Di bagian bawah tersedia tabel **Produk Terlaris Periode Ini**, daftar **Peringatan Stok Menipis / Habis (≤ 5)**, serta tabel lengkap riwayat struk di mana Admin dapat membuka detail item, mencetak ulang struk, atau melakukan *Void*.

### 7.2 Modul 2 — Arus Kas & Keuangan Komprehensif

![Laporan Arus Kas dan Keuangan Komprehensif beserta rincian harian](screenshots/26-reports-financial.png)

Dirancang untuk pencocokan uang tunai harian pemilik toko. Menampilkan **Arus Kas Bersih (Net Cash Flow)**, **Penjualan Bersih**, **Kas Penjualan Setelah Void**, total **Kas Masuk/Keluar Operasional**, serta **Selisih Shift**. Tabel harian di bagian bawah memecah pergerakan uang per tanggal sehingga anomali kas atau lonjakan *Void* dapat segera terdeteksi.

### 7.3 Modul 3 — Laba Kotor (Profit & Analisis Margin)

![Laporan Laba Kotor dan Analisis Margin per Kategori dan Produk](screenshots/27-reports-profit.png)

Menghitung keuntungan secara akurat berdasarkan **snapshot harga modal (HPP) saat transaksi terjadi** — artinya jika di masa depan harga beli supplier naik dan Anda memperbarui harga modal produk, angka laba historis bulan lalu **tetap akurat dan tidak ikut berubah**. Modul ini memetakan **Margin Laba (%) per Kategori** dan per produk untuk membantu menentukan strategi stok & promosi.

### 7.4 Modul 4 — Inventaris & Nilai Stok

![Laporan Inventaris dan Valuasi Nilai Stok Modal vs Retail](screenshots/28-reports-stock.png)

Memberikan gambaran menyeluruh aset barang dagangan toko Anda: **Total Nilai Modal (HPP)** yang tertanam di rak/gudang, **Total Valuasi Harga Retail**, **Potensi Laba Inventaris**, serta rekap mutasi barang (Restok, Terjual, Rusak, Hilang, Koreksi). Tersedia filter kategori dan pencarian untuk mengecek aset per kelompok barang.

### 7.5 Modul 5 — Rekap Shift & Laci Kas (Laporan X & Z)

![Laporan Riwayat Shift Kasir dan Rekap Kas Laci](screenshots/29-reports-shifts.png)

Menyimpan arsip seluruh shift kasir yang sedang berjalan maupun sudah ditutup pada setiap terminal. Admin atau Staf Keuangan dapat melihat **Modal Awal**, **Penjualan Tunai**, **Kas Masuk/Keluar**, **Ekspektasi Kas**, **Kas Fisik**, dan **Selisih Kas** tiap kasir, serta menekan tombol cetak untuk melihat atau mencetak ulang **Laporan Z** historis persis seperti saat penutupan shift.

---

## Bab 8 — Manajemen Pengguna & Keamanan PIN Otorisasi

**Peran terkait:** `[ADMIN]`

Menu **Pengguna** digunakan Admin untuk mendaftarkan akun staf baru, mengubah peran, mereset kata sandi yang lupa, mengganti PIN Admin, maupun menonaktifkan akun karyawan yang sudah tidak bekerja.

![Halaman Pengguna dan Peran dengan daftar 4 peran dan status PIN Admin](screenshots/30-users.png)

### 8.1 Menambah atau Mengubah Akun Pengguna

Klik tombol **`Tambah Pengguna Baru`** (atau tombol **Edit Akun** pada baris karyawan):

![Modal Tambah dan Edit Akun Pengguna dengan pilihan 4 peran](screenshots/31-users-modal.png)

1. Masukkan **Nama Lengkap** (nama ini tercetak pada struk dan laporan) dan **Username Login** (minimal 3 karakter, tanpa spasi, huruf kecil otomatis).
2. Pilih **Peran Pengguna**: `Admin`, `Kasir`, `Petugas Stok`, atau `Petugas Laporan`.
3. Masukkan **Kata Sandi** minimal 6 karakter (saat mengedit akun lama, kosongkan kolom kata sandi jika tidak ingin menggantinya).
4. Jika peran yang dipilih adalah **`Admin`**, wajib isi **PIN Pembatalan Transaksi (4–6 digit angka)**. Semua kata sandi dan PIN disimpan menggunakan enkripsi modern **Argon2id**.
5. Atur status **Akun Aktif / Nonaktif** lalu klik **Simpan Akun**.

PERHATIAN: Jangan pernah menghapus atau meminjamkan akun karyawan yang sudah keluar kepada karyawan baru. Cukup ubah status akun lama menjadi **Nonaktif** dan buat akun baru agar seluruh riwayat struk dan audit shift tetap mencatat pelaku sebenarnya.

---

## Bab 9 — Pengaturan Terminal, Printer Thermal, LAN & Backup/Restore Database

**Peran terkait:** `[ADMIN]` *(Menu lengkap)* | `[KASIR]` `[STOK]` `[LAPORAN]` *(Khusus panel Printer lokal masing-masing PC)*

Halaman **Pengaturan** memisahkan konfigurasi perangkat keras lokal (berlaku khusus untuk PC tempat Anda duduk) dan konfigurasi toko/database pusat (khusus Admin).

### 9.1 Kesiapan Terminal & Konfigurasi Printer Thermal / Laci Kasir

![Halaman Pengaturan Terminal bagian atas dengan penomoran area 1 sampai 3](screenshots/32-settings-printer-annotated.png)

- **[1] Panel Kesiapan Terminal**: Pantauan cepat kondisi terminal meliputi **Versi Aplikasi**, status **Server LAN**, tanggal **Cadangan Terakhir**, dan hasil **Uji Printer Tersimpan**.
- **[2] Printer Struk dan Laci Kasir (Lokal per PC)**:
  1. Klik **Segarkan Daftar** untuk membaca seluruh printer yang terpasang di Windows beserta port (`USB001`, dll.) dan status real-time (`Siap / Online`). Tersedia juga mode **`SIMULASI (Pratinjau Layar)`** untuk latihan tanpa printer fisik.
  2. Pilih **Ukuran Lebar Kertas Thermal**: **`58mm (32 Karakter / Baris)`** atau **`80mm (48 Karakter / Baris)`** sesuai spesifikasi printer kasir Anda.
  3. **Offset Margin Kiri (`0` hingga `+6`)**: Jika hasil cetak kertas fisik Anda agak miring atau terpotong terlalu mepet ke tepi kiri, naikkan offset ke `+1` atau `+2` spasi lalu uji cetak kembali.
  4. Centang **Otomatis kirim sinyal buka laci kasir (RJ11 Pulse `0x1B 0x70`) saat bayar** jika laci kasir terhubung melalui kabel RJ11 di bagian belakang printer thermal.
  5. Centang **Tampilkan pratinjau struk di layar setelah transaksi selesai** jika kasir ingin melihat ringkasan struk & kembalian di layar sebelum melayani pelanggan berikutnya.
  6. Klik **Uji cetak struk** dan **Uji buka laci** untuk memastikan perangkat keras bekerja sempurna, lalu klik **Simpan pengaturan printer**. (Jika ada perubahan yang belum disimpan, aplikasi menampilkan indikator peringatan dan tombol **Batalkan perubahan**).
- **[3] Identitas Minimarket & Ambang Persetujuan Stok (Admin)**:
  - Ubah **Nama Minimarket**, **Alamat Toko**, **Nomor Telepon**, dan **Pesan Kaki Struk (Footer)** yang tercetak di setiap struk.
  - Atur **Ambang Nominal Selisih HPP (Rp)** (standar `Rp 100.000`) dan **Ambang Persentase Perubahan (%)** (standar `10%`) yang memicu kewajiban persetujuan PIN Admin bagi Petugas Stok. Klik **Simpan Identitas Toko**.

### 9.2 Konektivitas LAN HTTPS & Pemeliharaan Database (Backup & Restore)

Gulir layar Pengaturan ke bagian bawah untuk melihat panel jaringan LAN dan pemeliharaan database (khusus Admin di Server Terminal):

![Halaman Pengaturan Terminal bagian bawah untuk LAN Pairing Code dan Backup Restore SQLite](screenshots/33-settings-lan-backup-annotated.png)

- **[1] Panel Konektivitas LAN & Pairing Code**:
  - Menampilkan **Mode Terminal**, **Port LAN (`3847`)**, **IP LAN Terdeteksi** (misal `192.168.1.10`), dan **Pairing Code LAN** 6 karakter (misal `MDT7K9`) yang dibutuhkan saat memasang Client Terminal baru.
  - Gunakan tombol **Acak Ulang Kode** apabila kode lama bocor atau Anda ingin memperketat keamanan jaringan (Client Terminal yang sudah terpasang tetap dapat dipasangkan ulang dengan kode baru).
- **[2] Pemeliharaan Database SQLite (Backup & Restore Online)**:
  - **Buat Cadangan Database (`Backup SQLite`)**: Klik **Buat cadangan**, lalu pilih folder tujuan (disarankan ke **Flashdisk** atau folder cloud sinkronisasi terpisah di luar drive sistem). Aplikasi menggunakan perintah `VACUUM INTO` sehingga aman dijalankan meski kasir masih aktif, serta memberi nama file otomatis (`muditamart-backup-YYYY-MM-DD...db`).
  - **Pulihkan Database (`Restore`)**:
    1. Hentikan seluruh transaksi di semua kasir dan pastikan **semua shift kasir sudah ditutup**.
    2. Klik **Pilih file cadangan** (`.db`). Aplikasi menampilkan **Pratinjau Cadangan** berisi tanggal modifikasi, ukuran file, dan nomor struk terakhir pada file cadangan dibandingkan database aktif.
    3. Setelah yakin benar, konfirmasi pemulihan. Sistem otomatis membuat salinan pengaman (`muditamart-before-restore.db`) terlebih dahulu sebelum mengganti database aktif, lalu mengeluarkan sesi login agar semua terminal memuat data terbaru secara bersih.
  - **Matikan Server & Keluar Aplikasi**: Pada Server Terminal, menutup jendela aplikasi (`×`) secara normal hanya menyembunyikan aplikasi ke **Windows System Tray** (ikon pojok kanan bawah taskbar) agar Client Terminal lain tetap dapat bertransaksi. Gunakan tombol merah **Matikan Server & Keluar Aplikasi** jika Anda benar-benar ingin menghentikan layanan server toko di malam hari.

---

## Bab 10 — Daftar Pintasan Keyboard Kasir (F1–F10) & FAQ Troubleshooting Lapangan

**Peran terkait:** `[ADMIN]` `[KASIR]` `[STOK]` `[LAPORAN]`

### 10.1 Tabel Cepat Pintasan Keyboard Layar Kasir

Cetak tabel ini dan tempelkan di dekat monitor kasir selama masa pelatihan staf baru:

| Tombol Keyboard | Fungsi di Layar Kasir |
| :--- | :--- |
| **`F1`** | Fokus cepat ke kolom **Pindai Barcode / Cari Barang** |
| **`F2`** | Ubah **Jumlah (`Qty`)** barang pada baris keranjang yang sedang dipilih |
| **`F4`** | **Tahan Transaksi** (*Hold Bill*) keranjang aktif sementara waktu |
| **`F5`** | Buka daftar **Transaksi Ditahan** (*Recall Held Bills*) |
| **`F6`** | Buka laci **Riwayat Transaksi Hari Ini** (cek struk, cetak ulang, *Void*) |
| **`F7`** | Buka modal **Mutasi Kas Laci** (Kas Masuk / Kas Keluar operasional) |
| **`F8`** | Buka modal **Pembayaran Tunai** (input uang diterima & hitung kembalian) |
| **`F9`** | **Pembayaran Uang Pas** cepat (melalui dialog konfirmasi 1 klik) |
| **`F10`** | **Cetak Ulang Struk** transaksi terakhir yang baru saja selesai |
| **`↑` / `↓`** | Pindah pilihan baris di keranjang belanja atau dropdown pencarian barang |
| **`Enter`** | Pilih barang dari hasil pencarian / Konfirmasi jumlah / Selesaikan pembayaran |
| **`Delete`** | Hapus baris barang yang sedang terpilih dari keranjang |
| **`Esc`** | Tutup modal/laci yang terbuka atau batalkan pencarian |

### 10.2 FAQ & Pemecahan Masalah Lapangan (Troubleshooting)

| Kendala di Lapangan | Penyebab Umum | Solusi Praktis |
| :--- | :--- | :--- |
| **Client Terminal menampilkan "LAN terputus"** | Komputer Server Terminal mati/tidur (*Sleep*), kabel LAN lepas, Wi-Fi berbeda jaringan, atau IP Server berubah. | 1. Pastikan komputer Server menyala dan aplikasi Mudita Mart berjalan (cek ikon di *System Tray* Windows). 2. Cocokkan IP di **Pengaturan Server**; jika IP berubah, klik **Pasangkan ulang Client Terminal** di layar Login klien. |
| **Printer thermal tidak mencetak atau hasil terpotong di kiri** | Printer belum dipilih/disimpan, kabel USB pindah port, kertas terpasang terbalik, atau lebar kertas salah. | 1. Buka **Pengaturan → Printer**, klik **Segarkan Daftar**, pastikan status **Siap / Online**. 2. Cocokkan pilihan **58mm** atau **80mm** dan naikkan **Offset Margin Kiri** (`+1` / `+2`) jika mepet kiri. 3. Klik **Simpan pengaturan printer** lalu **Uji cetak struk**. |
| **Laci kasir (Cash Drawer) tidak terbuka otomatis saat bayar** | Kabel RJ11 belum tertancap ke port belakang printer thermal, kunci fisik laci dalam posisi terkunci, atau opsi auto-open belum dicentang. | 1. Pastikan kabel RJ11 laci terhubung ke printer (bukan ke port LAN PC). 2. Putar anak kunci laci ke posisi vertikal/netral. 3. Centang opsi **Otomatis kirim sinyal buka laci kasir** di Pengaturan Printer lalu klik **Uji buka laci**. |
| **USB Barcode Scanner mengetik angka tapi barang tidak langsung masuk keranjang** | Scanner belum dikonfigurasi mengirimkan akhiran tombol `Enter` (*CR/LF suffix*), atau barcode barang belum didaftarkan di katalog Produk. | 1. Uji scan di Notepad Windows: pastikan kursor otomatis turun baris setelah scan (jika tidak, pindai barcode *Add CR Suffix* di buku manual scanner Anda). 2. Cek apakah barcode sudah terisi pada menu **Produk**. |
| **Kasir tidak bisa keluar akun (Logout ditolak)** | Shift kasir masih berstatus **Aktif (Terbuka)** pada terminal tersebut. | Klik **Tutup Shift Sekarang** pada dialog peringatan, hitung uang fisik di laci (*Blind Close*), cetak Laporan Z, lalu klik **Selesai & Keluar Akun**. |
| **Muncul peringatan "Total belanja berubah" saat mau bayar** | Admin baru saja mengubah harga jual atau promo suatu barang di katalog sementara barang tersebut sudah ada di keranjang kasir. | Tinjau total baru yang ditampilkan dialog konfirmasi, informasikan kepada pelanggan, lalu konfirmasi ulang pembayaran agar struk memakai harga terbaru yang sah. |
| **Koneksi terputus tepat saat menekan tombol Bayar** | Gangguan jaringan LAN sesaat saat mengirim transaksi dari Client ke Server. | Jangan pindai ulang barang dari awal! Setelah LAN tersambung kembali, klik tombol **Periksa ulang pembayaran** yang muncul di layar — sistem mengecek ID pembayaran yang sama agar transaksi **tidak tercatat ganda**. |
| **Restore database ditolak sistem** | Masih ada shift kasir yang berstatus terbuka pada salah satu terminal. | Tutup semua shift aktif di seluruh terminal terlebih dahulu, lalu ulangi proses **Pilih file cadangan → Pulihkan Database**. |

---

*Panduan Penggunaan Mudita Mart v2.6.0 — Disusun secara otomatis berdasarkan spesifikasi dan antarmuka aktual aplikasi Mudita Mart. Simpan dokumen ini bersama arsip cadangan toko untuk pelatihan staf baru.*
