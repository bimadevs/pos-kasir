# Hitungan stok opname saat barcode dipindai berulang

Dalam satu sesi Stok Opname Massal, tiga scan barcode yang sama dengan mode **Tambah (+)** dan jumlah `1` seharusnya menghasilkan satu baris produk dengan **Hitungan fisik** `3`. Mode **Set Jumlah Pasti** mengganti hitungan dengan angka yang dimasukkan. [FR-OPNAME-02](../REQUIREMENTS.md#211-audit-stok-opname-fisik-massal-fr-opname) · [Panduan pengguna §6.4](../user-guide/PANDUAN-PENGGUNA.md#64-tab-3-stok-opname-massal-hitung-fisik-gudang--rak)

Kode yang diperiksa mengirim `count_mode: "ADD"` dari frontend, sesuai tipe request `ADD | REPLACE`. Backend hanya menjumlahkan jika `count_mode` bernilai `INCREMENT`. Scan pertama memasukkan baris dengan nilai `1`. Scan berikutnya menemukan baris berdasarkan sesi dan ID produk, lalu menimpa hitungannya dengan `1`. Itulah jalur kode yang menghasilkan angka `1 → 1 → 1`. [MassOpnameView.tsx, baris 212–242](../../src/components/stock/MassOpnameView.tsx#L212-L242) · [domain.ts, baris 676–681](../../src/types/domain.ts#L676-L681) · [core_service.rs, baris 4493–4541](../../src-tauri/src/services/core_service.rs#L4493-L4541)

Perilaku ini juga terlihat pada kode rilis awal fitur `v1.1.0` di commit `2e4d1a5`. Pemeriksaan riwayat dilakukan dengan `git show 2e4d1a5:<path>` pada frontend dan backend terkait.

Simulasi Chrome menjalankan layar Stok Opname dan handler barcode asli dengan tiga rangkaian tombol barcode dan `Enter`. Pengganti IPC lokal menjalankan ekspresi hitungan dari kode Rust. Ketiga permintaan mengirim `ADD` dengan jumlah `1` dan menghasilkan `1 → 1 → 1`. Saat pengganti IPC meneruskan `INCREMENT` ke ekspresi yang sama, kolom **Hitungan fisik** menampilkan `1 → 2 → 3`.

Uji penerimaan untuk perbaikan adalah tiga scan barcode sama dari sesi kosong dengan mode **Tambah (+)** yang menghasilkan `1 → 2 → 3`, lalu dua input `1` dalam mode **Set Jumlah Pasti** yang keduanya menghasilkan `1`. Verifikasi perangkat scanner USB di Windows masih terbuka.
