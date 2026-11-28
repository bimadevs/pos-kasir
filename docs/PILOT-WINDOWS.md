# Pilot Mudita Mart di Windows

Gunakan Windows 10/11 x64, satu Server Terminal, dan 3–5 Client Terminal. Pakai salinan database uji, produk uji, dan printer, scanner, serta laci yang akan dipakai toko. Catat versi build, PC, hasil yang diamati, dan nama penguji.

| Skenario | Bukti lulus |
| --- | --- |
| Instalasi dan upgrade | NSIS dan MSI dapat dipasang. Jalankan juga versi portable. Perbarui semua terminal sebelum penjualan. Dari v1.x, uji pemasangan ulang sertifikat LAN dan Pairing Code. |
| Transaksi dan stok terakhir | Pindai barcode sama dan berbeda secara cepat. Cocokkan jumlah fisik dengan baris keranjang. Pada beberapa terminal, beli stok terakhir secara bersamaan. Satu Sale berhasil, stok akhir nol, dan percobaan lain ditolak. |
| Perubahan harga | Pindai barang, ubah harga atau diskon di katalog, lalu bayar. Pastikan kasir melihat total lama dan baru, menyetujui ulang, dan struk memakai angka yang disetujui. Uji harga naik, turun, dan total nol. |
| Respons checkout terputus | Putus LAN sewaktu pembayaran sedang ditunggu. Periksa di Server Terminal apakah penjualan sudah tercatat. Sambungkan LAN, lalu tekan Periksa ulang pembayaran. Cocokkan ID, struk, stok, dan kas. Ulangi setelah Client Terminal ditutup dan dibuka. Setiap ID menghasilkan paling banyak satu Sale. |
| Printer dan laci | Uji kertas 58 dan 80 mm sesuai perangkat, potongan kertas, dan laci RJ11. Putuskan printer saat checkout. Sale tetap tercatat. Periksa fokus Cetak Ulang, cetak ulang setelah printer aktif, dan pastikan cetak ulang tidak memicu laci. |
| Void setelah tutup shift | Tutup shift asal dan simpan Z-Report. Jalankan Void dengan PIN Admin dari shift aktif yang akan menyerahkan uang. Satu mutasi kas keluar mereferensikan struk asal. Z-Report lama tetap cocok dengan hasil penutupan. Jika respons terputus, periksa riwayat struk dan rekonsiliasi kas fisik sebelum menyerahkan uang. |
| Pemulihan cadangan | Buat cadangan di media atau lokasi terpisah. Di PC cadangan, pastikan restore ditolak saat shift aktif. Tutup shift, tinjau tanggal dan struk terakhir, lalu pulihkan. Periksa salinan sebelum restore, akses Admin, struk, stok, shift, dan laporan. |
| Performa di PC toko | Catat waktu dari klik ikon sampai kasir siap menerima scan untuk tiga cold start dan tiga warm start. Di LAN toko, catat waktu dari tombol Enter terakhir barcode hingga baris keranjang terlihat untuk 30 scan. Gunakan rekaman minimal 120 fps atau pengukuran Performance, lalu bandingkan hasil dengan target ≤50 ms. |

## Cadangan harian dan pemulihan

- Setelah tutup toko, buat cadangan bertanggal dan salin ke media atau penyimpanan terpisah yang hanya dapat diakses petugas berwenang. Periksa waktu cadangan terakhir di Pengaturan.
- Sebelum restore pada Server Terminal mana pun, hentikan aktivitas dan selesaikan pembayaran yang belum pasti di setiap kasir apabila database masih bisa dibaca. Catat ID pembayaran dan jumlah fisik yang belum direkonsiliasi. Tutup semua shift aktif sebelum konfirmasi.
- Setelah restore, masuk kembali. Jika cadangan memuat shift lama yang masih aktif, rekonsiliasi fisik sebelum menutup atau melanjutkan shift. Jika Pairing Code berubah, pasangkan ulang Client Terminal menggunakan kode yang berlaku di Server Terminal.
- Jika pembayaran lama belum ditemukan, cocokkan ID dengan salinan `muditamart-before-restore.db` di lingkungan uji dan dengan uang fisik. Catat hasil bersama Admin sebelum mengarsipkan pemeriksaan di kasir.

## Pilot Windows 7 SP1

Unduh artefak x86 dan x64 dari workflow **Build Windows 7 pilot installers** untuk commit yang sama di branch `compat/windows-7`. Gunakan PC Windows 7 SP1 dengan pembaruan SHA-2 sesuai arsitektur installer, LAN toko terisolasi, dan database uji. Untuk pilot campuran Windows 7 dan Windows 10/11, ambil juga artefak internal **Build & Release Windows** dari commit yang sama.

Untuk Windows 7 SP1, Microsoft mencantumkan KB4490628 dan KB4474419 untuk dukungan pembaruan bertanda tangan SHA-2. [Panduan Microsoft](https://support.microsoft.com/en-us/servicing/os/windows/2020/09/2019-sha-2-code-signing-support-requirement-for-windows-and-wsus)

1. Pasang installer NSIS x86 pada Windows 7 SP1 32-bit dan x64 pada Windows 7 SP1 64-bit. Uji pemasangan dan pembukaan pertama dengan internet terputus, tanpa KB3080149 serta tanpa WebView2 atau Visual C++ Redistributable tambahan. Jalankan dari pintasan dan buka lagi setelah restart. Catat apakah PC masih gagal mengenali runtime yang ada di folder instalasi.
2. Pada tiap arsitektur, konfigurasi sebagai Server Terminal dan sebagai Client Terminal dalam sesi uji terpisah. Uji login Admin dan Cashier di kedua mode. Tutup jendela Server Terminal dan pastikan Client Terminal masih terhubung. Ulangi setelah membuka jendela dari system tray.
3. Jalankan skenario transaksi, stok, Void, pencetakan, scanner, laci, laporan, serta backup dan restore pada tabel di atas. Periksa layar pengaturan dan pembayaran pada resolusi yang dipakai toko. Catat versi WebView2, versi dan arsitektur Windows, model perangkat, dan hasil untuk tiap arsitektur.
4. Gunakan installer pilot di produksi setelah kedua arsitektur lulus skenario di atas. Simpan catatan hasil bersama ID run GitHub Actions dan cadangan database toko sebelum pemasangan.

## Publikasi installer resmi

1. Konfigurasikan environment GitHub `production` dengan reviewer dan perlindungan tag `v*`. Isi secret `WINDOWS_SIGNING_PFX_BASE64` dan `WINDOWS_SIGNING_PASSWORD` dengan sertifikat Authenticode yang berwenang. Isi variabel `WINDOWS_SIGNING_TIMESTAMP_URL` dari penerbit sertifikat. Gunakan sertifikat uji dan repo uji untuk menguji alur penandatanganan sebelum rilis pertama.
2. Ambil build internal dari commit kandidat lalu jalankan pilot. Simpan bukti hasil. Jika lulus, buat tag yang sama dengan versi `package.json` pada commit tersebut.
3. Jalankan workflow **Build & Release Windows** dari tag tersebut dengan opsi publikasi. Workflow menguji ulang, menandatangani dan memvalidasi tiga artefak, memeriksa commit tag, lalu membuat GitHub Release. Versi yang sudah terbit tetap memakai artefak yang sama.
4. Uji instalasi artefak rilis bertanda tangan pada setidaknya satu PC Windows 10 dan satu PC Windows 11 sebelum distribusi ke toko.
