# Desain Sistem & Kontrak Teknis (SYSTEM-DESIGN) — POS-Kasir

Dokumen ini merupakan acuan teknis tingkat implementasi yang memuat skema database SQLite (`schema.sql`), skema konfigurasi lokal (`local_config.json`), daftar lengkap kontrak Tauri IPC Command & LAN HTTP Endpoint, alur transaksi atomik, serta spesifikasi protokol byte **Raw ESC/POS**.

---

## 1. Diagram Relasi Entitas (ERD)

```mermaid
erDiagram
    STORE_SETTINGS {
        int id PK
        text store_name
        text store_address
        text store_phone
        text receipt_footer
        text pairing_code
        text updated_at
    }

    USERS {
        text id PK
        text username UK
        text full_name
        text password_hash
        text pin_hash
        text role "ADMIN | CASHIER"
        int is_active "1 | 0"
        text created_at
        text updated_at
    }

    PRODUCTS {
        text id PK
        text sku UK
        text barcode UK
        text name
        text category_name
        text unit
        int cost_price "Rupiah >= 0"
        int selling_price "Rupiah >= 0"
        text discount_type "NONE | NOMINAL | PERCENT"
        int discount_value ">= 0"
        int stock "Bulat >= 0"
        int is_active "1 | 0"
        text created_at
        text updated_at
    }

    STOCK_ADJUSTMENTS {
        text id PK
        text product_id FK
        text user_id FK
        text terminal_name
        text adjustment_type "RESTOCK | DAMAGE | LOSS | CORRECTION"
        int stock_before
        int quantity_delta
        int stock_after
        text note
        text created_at
    }

    SALES {
        text id PK
        text receipt_number UK "INV-YYYYMMDD-NNNN"
        text cashier_id FK
        text cashier_name_snapshot
        text terminal_name
        int subtotal
        int discount_total
        int total_amount
        int cash_received
        int change_amount
        text status "COMPLETED | VOIDED"
        text voided_by_user_id FK
        text voided_by_name_snapshot
        text void_reason
        text voided_at
        text transaction_date "YYYY-MM-DD (Lokal)"
        text created_at
    }

    SALE_LINE_ITEMS {
        text id PK
        text sale_id FK
        text product_id FK
        text sku_snapshot
        text barcode_snapshot
        text product_name_snapshot
        text unit_snapshot
        int quantity "Bulat >= 1"
        int cost_price_snapshot
        int selling_price_snapshot
        text discount_type_snapshot
        int discount_value_snapshot
        int unit_discount_amount
        int subtotal
    }

    HELD_BILLS {
        text id PK
        text hold_label
        text cashier_id FK
        text cashier_name
        text terminal_name
        text created_at
    }

    HELD_BILL_ITEMS {
        text id PK
        text held_bill_id FK
        text product_id FK
        int quantity "Bulat >= 1"
    }

    PRODUCTS ||--o{ STOCK_ADJUSTMENTS : "dicatat pada"
    USERS ||--o{ STOCK_ADJUSTMENTS : "dilakukan oleh"
    USERS ||--o{ SALES : "dilayani oleh"
    SALES ||--|{ SALE_LINE_ITEMS : "memuat"
    PRODUCTS ||--o{ SALE_LINE_ITEMS : "direferensikan oleh"
    USERS ||--o{ HELD_BILLS : "ditahan oleh"
    HELD_BILLS ||--|{ HELD_BILL_ITEMS : "berisi"
    PRODUCTS ||--o{ HELD_BILL_ITEMS : "memuat produk"
```

---

## 2. Skema Database SQLite (`src-tauri/src/db/schema.sql`)

Pada saat inisialisasi koneksi SQLite di **Server Terminal**, pragma berikut **wajib** dijalankan sebelum eksekusi query:

```sql
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

### Definisi Tabel Lengkap (DDL)

```sql
-- 1. Pengaturan Toko (Single-Row Table: id = 1)
CREATE TABLE IF NOT EXISTS store_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    store_name TEXT NOT NULL,
    store_address TEXT NOT NULL DEFAULT '',
    store_phone TEXT NOT NULL DEFAULT '',
    receipt_footer TEXT NOT NULL DEFAULT 'Terima kasih atas kunjungan Anda. Barang yang sudah dibeli tidak dapat ditukar/dikembalikan.',
    pairing_code TEXT NOT NULL,
    stock_approval_amount_threshold INTEGER NOT NULL DEFAULT 100000,
    stock_approval_percent_threshold INTEGER NOT NULL DEFAULT 10,
    updated_at TEXT NOT NULL
);

-- 2. Pengguna (Admin, Cashier, Stock Keeper, Reporter)
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    pin_hash TEXT, -- Wajib terisi jika role = 'ADMIN'
    role TEXT NOT NULL CHECK (role IN ('ADMIN', 'CASHIER', 'STOCK', 'REPORTER')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 3. Katalog Produk (Satuan Bulat & Stok Non-Negatif)
CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    sku TEXT NOT NULL UNIQUE COLLATE NOCASE,
    barcode TEXT UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    category_name TEXT NOT NULL DEFAULT 'Umum',
    unit TEXT NOT NULL DEFAULT 'pcs',
    cost_price INTEGER NOT NULL CHECK (cost_price >= 0),
    selling_price INTEGER NOT NULL CHECK (selling_price >= 0),
    discount_type TEXT NOT NULL DEFAULT 'NONE' CHECK (discount_type IN ('NONE', 'NOMINAL', 'PERCENT')),
    discount_value INTEGER NOT NULL DEFAULT 0 CHECK (
        discount_value >= 0 AND (discount_type != 'PERCENT' OR discount_value <= 100)
    ),
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode) WHERE barcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);

-- 4. Riwayat Penyesuaian Stok (Stock Adjustment)
CREATE TABLE IF NOT EXISTS stock_adjustments (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    terminal_name TEXT NOT NULL,
    adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('RESTOCK', 'DAMAGE', 'LOSS', 'CORRECTION')),
    stock_before INTEGER NOT NULL CHECK (stock_before >= 0),
    quantity_delta INTEGER NOT NULL,
    stock_after INTEGER NOT NULL CHECK (stock_after >= 0),
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stock_adj_product ON stock_adjustments(product_id, created_at DESC);

-- 5. Transaksi Penjualan (Sale)
CREATE TABLE IF NOT EXISTS sales (
    id TEXT PRIMARY KEY,
    receipt_number TEXT NOT NULL UNIQUE,
    cashier_id TEXT NOT NULL REFERENCES users(id),
    cashier_name_snapshot TEXT NOT NULL,
    terminal_name TEXT NOT NULL,
    subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
    discount_total INTEGER NOT NULL CHECK (discount_total >= 0),
    total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
    cash_received INTEGER NOT NULL CHECK (cash_received >= total_amount),
    change_amount INTEGER NOT NULL CHECK (change_amount >= 0),
    status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'VOIDED')),
    voided_by_user_id TEXT REFERENCES users(id),
    voided_by_name_snapshot TEXT,
    void_reason TEXT,
    voided_at TEXT,
    transaction_date TEXT NOT NULL, -- Format YYYY-MM-DD waktu lokal
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sales_date_status ON sales(transaction_date, status);
CREATE INDEX IF NOT EXISTS idx_sales_cashier ON sales(cashier_id, transaction_date);

-- 6. Rincian Barang per Transaksi (Line Item dengan Snapshot Harga)
CREATE TABLE IF NOT EXISTS sale_line_items (
    id TEXT PRIMARY KEY,
    sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    sku_snapshot TEXT NOT NULL,
    barcode_snapshot TEXT,
    product_name_snapshot TEXT NOT NULL,
    unit_snapshot TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity >= 1),
    cost_price_snapshot INTEGER NOT NULL CHECK (cost_price_snapshot >= 0),
    selling_price_snapshot INTEGER NOT NULL CHECK (selling_price_snapshot >= 0),
    discount_type_snapshot TEXT NOT NULL CHECK (discount_type_snapshot IN ('NONE', 'NOMINAL', 'PERCENT')),
    discount_value_snapshot INTEGER NOT NULL CHECK (discount_value_snapshot >= 0),
    unit_discount_amount INTEGER NOT NULL CHECK (unit_discount_amount >= 0),
    subtotal INTEGER NOT NULL CHECK (subtotal >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_line_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product_id ON sale_line_items(product_id);

-- 7. Keranjang Ditahan (Held Bill — Tidak Mengunci Stok)
CREATE TABLE IF NOT EXISTS held_bills (
    id TEXT PRIMARY KEY,
    hold_label TEXT NOT NULL DEFAULT '',
    cashier_id TEXT NOT NULL REFERENCES users(id),
    cashier_name TEXT NOT NULL,
    terminal_name TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS held_bill_items (
    id TEXT PRIMARY KEY,
    held_bill_id TEXT NOT NULL REFERENCES held_bills(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL CHECK (quantity >= 1)
);

-- 8. Sesi Shift Kasir (Cashier Shift)
CREATE TABLE IF NOT EXISTS cashier_shifts (
    id TEXT PRIMARY KEY,
    terminal_name TEXT NOT NULL,
    cashier_id TEXT NOT NULL REFERENCES users(id),
    cashier_name_snapshot TEXT NOT NULL,
    opened_at TEXT NOT NULL,
    closed_at TEXT,
    opening_float INTEGER NOT NULL CHECK (opening_float >= 0),
    cash_sales_total INTEGER NOT NULL DEFAULT 0,
    cash_in_total INTEGER NOT NULL DEFAULT 0,
    cash_out_total INTEGER NOT NULL DEFAULT 0,
    expected_closing_cash INTEGER,
    actual_closing_cash INTEGER,
    cash_discrepancy INTEGER,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 9. Mutasi Kas Operasional Laci (Cash Movement)
CREATE TABLE IF NOT EXISTS cash_movements (
    id TEXT PRIMARY KEY,
    shift_id TEXT NOT NULL REFERENCES cashier_shifts(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('CASH_IN', 'CASH_OUT')),
    amount INTEGER NOT NULL CHECK (amount > 0),
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- 10. Sesi Audit Stok Opname Fisik Massal (Stock Opname Session)
CREATE TABLE IF NOT EXISTS stock_opname_sessions (
    id TEXT PRIMARY KEY,
    session_name TEXT NOT NULL,
    creator_user_id TEXT NOT NULL REFERENCES users(id),
    creator_name_snapshot TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'COUNTING' CHECK (status IN ('COUNTING', 'REVIEW', 'COMMITTED', 'CANCELLED')),
    total_items_counted INTEGER NOT NULL DEFAULT 0,
    total_discrepancy_qty INTEGER NOT NULL DEFAULT 0,
    total_discrepancy_value INTEGER NOT NULL DEFAULT 0,
    committed_by_user_id TEXT REFERENCES users(id),
    committed_at TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 11. Item Hitungan Fisik Sesi Opname (Stock Opname Item)
CREATE TABLE IF NOT EXISTS stock_opname_items (
    id TEXT PRIMARY KEY,
    opname_session_id TEXT NOT NULL REFERENCES stock_opname_sessions(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    physical_count INTEGER NOT NULL DEFAULT 0 CHECK (physical_count >= 0),
    system_stock_snapshot INTEGER NOT NULL,
    cost_price_snapshot INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    CONSTRAINT uq_opname_item UNIQUE (opname_session_id, product_id)
);

-- 12. Skema Harga Grosir Bertingkat (Product Price Tiers)
CREATE TABLE IF NOT EXISTS product_price_tiers (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    min_quantity INTEGER NOT NULL CHECK (min_quantity >= 2),
    tier_price INTEGER NOT NULL CHECK (tier_price >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    CONSTRAINT uq_product_tier UNIQUE (product_id, min_quantity)
);

-- 14. Audit Log
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT NOT NULL REFERENCES users(id),
    action TEXT NOT NULL,
    entity_name TEXT NOT NULL,
    entity_id TEXT,
    old_value_json TEXT,
    new_value_json TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
);

-- 15. Antrean Persetujuan Penyesuaian Stok
CREATE TABLE IF NOT EXISTS stock_adjustment_requests (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id),
    adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('RESTOCK', 'DAMAGE', 'LOSS', 'CORRECTION')),
    quantity_delta INTEGER NOT NULL,
    cost_price_at_request INTEGER,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    requested_by TEXT NOT NULL REFERENCES users(id),
    terminal_name TEXT NOT NULL,
    approved_by TEXT REFERENCES users(id),
    rejection_reason TEXT,
    created_at TEXT NOT NULL,
    resolved_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_adj_req_status ON stock_adjustment_requests(status);
CREATE INDEX IF NOT EXISTS idx_adj_req_product ON stock_adjustment_requests(product_id);

CREATE INDEX IF NOT EXISTS idx_shifts_terminal_status ON cashier_shifts(terminal_name, status);
CREATE INDEX IF NOT EXISTS idx_shifts_cashier ON cashier_shifts(cashier_id, opened_at DESC);

CREATE TABLE IF NOT EXISTS held_bill_recalls (
    held_bill_id TEXT PRIMARY KEY,
    cashier_id TEXT NOT NULL REFERENCES users(id),
    terminal_name TEXT NOT NULL,
    recall_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shift_closing_reports (
    shift_id TEXT PRIMARY KEY REFERENCES cashier_shifts(id),
    report_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cash_movements_shift ON cash_movements(shift_id);
CREATE INDEX IF NOT EXISTS idx_opname_sessions_status ON stock_opname_sessions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_opname_items_session ON stock_opname_items(opname_session_id);
CREATE INDEX IF NOT EXISTS idx_opname_items_product ON stock_opname_items(product_id);
CREATE INDEX IF NOT EXISTS idx_product_price_tiers_product_id ON product_price_tiers(product_id);
CREATE INDEX IF NOT EXISTS idx_sales_shift_id ON sales(shift_id);
```

---

## 3. Skema Konfigurasi Lokal Per Terminal (`local_config.json`)

Disimpan di `%APPDATA%\com.bimadev.muditamart\local_config.json` pada masing-masing komputer:

```json
{
  "terminal_mode": "SERVER",
  "terminal_name": "Kasir Utama (Server)",
  "server_bind_port": 3847,
  "client_target_ip": "127.0.0.1",
  "client_target_port": 3847,
  "pairing_code": "A9K2M7",
  "lan_certificate": "",
  "printer": {
    "printer_name": "EPSON TM-T82 Receipt",
    "paper_width": 80,
    "auto_open_drawer": true,
    "preview_on_screen": false
  }
}
```
- Nilai `terminal_mode`: `"UNCONFIGURED"` (default sebelum *First-Run Wizard*), `"SERVER"`, atau `"CLIENT"`.
- Pada Client Terminal, `lan_certificate` menyimpan sertifikat PEM publik yang berhasil diautentikasi saat pairing. Identitas TLS Server tersimpan sebagai `lan_tls.json` di folder data aplikasi dan berisi kunci privat yang tetap di Server Terminal.
- Nilai `paper_width`: `58` (32 karakter per baris) atau `80` (48 karakter per baris).

---

## 4. Kontrak Tauri IPC Commands & LAN HTTPS API

Saat pairing, Client Terminal mengirim pesan OPAQUE ke `POST /api/v1/pairing`. Server Terminal membatasi frekuensi permintaan dan membalas dengan pesan OPAQUE yang mengautentikasi sertifikat publik melalui konteks protokol. Request ini menggunakan jalur HTTPS khusus pairing dan tidak membawa Pairing Code, password, atau token sesi. Setelah bukti OPAQUE cocok, Client Terminal memakai sertifikat tersebut untuk menguji `GET /api/v1/health` melalui koneksi HTTPS terverifikasi sebelum menyimpan konfigurasi. Sertifikat yang telah ditetapkan tetap dipercaya untuk koneksi normal sampai pairing ulang dilakukan secara eksplisit.

Ketika berjalan dalam mode `CLIENT`, Tauri Command meneruskan operasi domain ke endpoint HTTPS Axum di **Server Terminal**. Client Terminal memverifikasi sertifikat yang disimpan saat pairing dan mengirim header berikut setelah TLS berhasil.
- `X-Pairing-Code: <pairing_code>`
- `X-Session-Token: <token>` (kecuali endpoint health & login)
- `X-Terminal-Name: <terminal_name>`

### 4.1. Tabel Pemetaan Command & Endpoint

| Kategori | Tauri Command (`invoke`) | LAN HTTP Endpoint (`Axum`) | Akses | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| **Setup & Lokal** | `get_terminal_status` | *(Lokal + Ping `/api/v1/health`)* | Publik | Mengembalikan isi `local_config.json`, daftar IP LAN lokal (jika Server), dan status keterhubungan ke Server. |
| **Setup & Lokal** | `setup_server_terminal` | *(Lokal di PC Server)* | First-Run | Membuat database SQLite, menyimpan `store_settings`, membuat akun **Admin** pertama, menulis `local_config.json` (`SERVER`), dan menyalakan server Axum. |
| **Setup & Lokal** | `setup_client_terminal` | `GET /api/v1/health` | First-Run | Menguji koneksi & **Pairing Code** ke IP **Server Terminal**; jika valid, menyimpan `local_config.json` (`CLIENT`). |
| **Autentikasi** | `auth_login` | `POST /api/v1/auth/login` | Publik (Paired) | Verifikasi `username` & `password`; mengembalikan profil `User` (`id`, `username`, `full_name`, `role`) dan `session_token`. |
| **Autentikasi** | `auth_logout` | `POST /api/v1/auth/logout` | Cashier, Admin | Menghapus sesi aktif. |
| **Produk** | `list_products` | `GET /api/v1/products` | Cashier, Admin | Daftar produk (filter `search`, `category`, `only_active`). Untuk peran **Cashier**, field `cost_price` disensor (`0` / `null`) atau disembunyikan di UI. |
| **Produk** | `find_product_by_code` | `GET /api/v1/products/lookup?code=` | Cashier, Admin | Pencarian eksak berdasarkan `barcode` atau `sku` untuk pemindaian *Barcode Scanner* berkecepatan tinggi. |
| **Produk** | `upsert_product` | `POST /api/v1/products` | **Admin** | Tambah produk baru atau perbarui produk yang sudah ada. |
| **Produk** | `deactivate_product` | `DELETE /api/v1/products/:id` | **Admin** | *Soft delete* (`is_active = 0`) pada produk. |
| **Produk Impor/Ekspor** | `import_products` | `POST /api/v1/products/import` | **Admin** | Upsert massal produk dari baris data terstruktur (impor Excel .xlsx) secara atomik. |
| **Produk Impor/Ekspor** | `export_products_csv` | `GET /api/v1/products/csv` | **Admin** | Menghasilkan konten data seluruh katalog produk. |
| **Produk Impor/Ekspor** | `import_products_csv` | `POST /api/v1/products/csv` | **Admin** | Upsert massal produk dari file CSV dalam satu transaksi database. |
| **Inventaris** | `create_stock_adjustment` | `POST /api/v1/stock-adjustments` | **Admin** | Mencatat barang masuk/rusak/koreksi dan memperbarui `products.stock` secara atomik. |
| **Inventaris** | `list_stock_adjustments` | `GET /api/v1/stock-adjustments` | **Admin** | Riwayat mutasi penyesuaian stok. |
| **Kasir (Sale)** | `create_sale` | `POST /api/v2/sales` | Cashier, Admin | Menyelesaikan pembayaran tunai secara atomik, memotong stok, dan mengembalikan objek `ReceiptData` lengkap untuk dicetak. |
| **Kasir (Sale)** | `list_today_sales` | `GET /api/v1/sales/today` | Cashier, Admin | Daftar transaksi hari ini beserta rincian **Line Item**. |
| **Kasir (Void)** | `void_sale` | `POST /api/v1/sales/:id/void` | Cashier (+ PIN Admin), Admin | Membatalkan transaksi hari ini dengan verifikasi `admin_pin` & `void_reason`, lalu mengembalikan stok. |
| **Held Bill** | `create_held_bill` | `POST /api/v1/held-bills` | Cashier, Admin | Menyimpan keranjang sementara di server tanpa memotong stok. |
| **Held Bill** | `list_held_bills` | `GET /api/v1/held-bills` | Cashier, Admin | Menampilkan semua keranjang yang sedang ditahan di toko. |
| **Held Bill** | `consume_held_bill` | `POST /api/v1/held-bills/:id/consume` | Cashier, Admin | Mengambil item **Held Bill** beserta status stok terkini dan menghapusnya dari daftar tunggu server. |
| **Laporan** | `get_sales_report` | `GET /api/v1/reports/sales` | **Admin** | Ringkasan omzet, HPP, laba kotor, transaksi sukses/void, produk terlaris, dan daftar transaksi terfilter. |
| **Pengguna** | `list_users` / `upsert_user` | `GET/POST /api/v1/users` | **Admin** | Mengelola akun **Cashier** & **Admin** beserta password dan PIN. |
| **Pengaturan** | `get_store_settings` / `update_store_settings` | `GET/PUT /api/v1/store-settings` | Cashier (Baca), **Admin** (Ubah) | Mengambil/mengubah identitas toko dan **Pairing Code**. |
| **Perangkat Lokal** | `list_local_printers` | *(Selalu Lokal)* | Cashier, Admin | Membaca daftar printer terinstal di Windows PC tersebut. |
| **Perangkat Lokal** | `print_receipt` | *(Selalu Lokal)* | Cashier, Admin | Mengirim byte ESC/POS **Receipt** (dan opsional sinyal buka **Cash Drawer**) ke printer lokal. |
| **Perangkat Lokal** | `test_printer_and_drawer` | *(Selalu Lokal)* | Cashier, Admin | Mencetak struk uji coba dan/atau memantik **Cash Drawer** lokal. |
| **Backup Server** | `backup_database` / `preview_backup` / `restore_database` | *(Hanya di Server Terminal)* | **Admin** | Mencadangkan dengan `VACUUM INTO` melalui file sementara. Restore memakai SQLite Online Backup API setelah migrasi, pemeriksaan integritas, dan validasi relasi pada salinan cadangan. Sebelum mengganti database aktif, sistem menyimpan salinan pengaman sebagai `muditamart-before-restore.db` di folder data Server Terminal. Sesi pengguna dicabut saat restore. Server memerlukan pratinjau yang masih cocok dan menghentikan operasi IPC serta HTTPS selama pemulihan eksklusif. Restore mengganti penanda generasi checkout yang dibagikan melalui status terminal. Pembayaran terdahulu yang masih ditemukan mengembalikan struk semula. Pembayaran dari generasi sebelum restore yang tidak ditemukan memerlukan rekonsiliasi. |
| **Shift Kasir** | `open_shift` | `POST /api/v1/shifts/open` | Cashier, Admin | Membuka shift kasir baru dengan modal awal (`starting_cash`) dan nama terminal; mencegah pembukaan ganda pada terminal yang sama. |
| **Shift Kasir** | `get_active_shift` | `GET /api/v1/shifts/active` | Cashier, Admin | Mengambil shift pada terminal pemanggil. Cashier melihat shift miliknya sendiri, sementara Admin dapat melihat shift aktif pada terminal itu. |
| **Shift Kasir** | `record_cash_movement` | `POST /api/v1/shifts/cash-movement` | Cashier, Admin | Mencatat mutasi kas masuk/keluar (`CASH_IN` / `CASH_OUT`) selama shift berlangsung. |
| **Shift Kasir** | `get_shift_x_report` | `GET /api/v1/shifts/x-report` | Cashier, Admin | Menghitung akumulasi kas berjalan (X-Report) secara real-time tanpa menutup shift. |
| **Shift Kasir** | `close_shift` | `POST /api/v1/shifts/close` | Cashier, Admin | Menutup shift, menghitung selisih kas, dan menyimpan Z-Report di `shift_closing_reports` dalam satu transaksi. Percobaan ulang mengembalikan hasil penutupan yang sudah tersimpan. |
| **Shift Kasir** | `list_shifts` | `GET /api/v1/shifts/history` | **Admin** | Menampilkan riwayat seluruh shift kasir beserta modal, penjualan tunai, mutasi, dan selisih kas. |
| **Shift Kasir** | `print_shift_report` | *(Selalu Lokal)* | Cashier, Admin | Mencetak struk laporan Shift kasir (X-Report atau Z-Report) ke printer lokal kasir. |
| **Stok Opname** | `create_opname_session` | `POST /api/v1/opnames` | **Admin** | Membuka sesi baru stok opname massal. |
| **Stok Opname** | `list_opname_sessions` | `GET /api/v1/opnames` | **Admin** | Menampilkan daftar seluruh sesi opname beserta status dan total selisihnya. |
| **Stok Opname** | `get_opname_session_detail` | `GET /api/v1/opnames/:id` | **Admin** | Mengambil rincian sesi opname beserta seluruh baris produk yang telah dihitung fisik. |
| **Stok Opname** | `record_opname_scan` | `POST /api/v1/opnames/:id/scan` | **Admin** | Menambah hitungan fisik per scan barcode/SKU secara real-time dengan barcode scanner. |
| **Stok Opname** | `update_opname_item_qty` | `PUT /api/v1/opnames/:id/items` | **Admin** | Mengoreksi atau memasukkan angka hitungan fisik item secara manual. |
| **Stok Opname** | `commit_opname_session` | `POST /api/v1/opnames/:id/commit` | **Admin** | Mengunci hasil opname dan memperbarui stok master produk secara atomik. |
| **Stok Opname** | `cancel_opname_session` | `POST /api/v1/opnames/:id/cancel` | **Admin** | Membatalkan sesi opname yang belum dikomit dengan catatan alasan pembatalan. |
| **Harga Grosir** | `get_product_price_tiers` | `GET /api/v1/products/:id/tiers` | Cashier, Admin | Mengambil daftar aturan harga grosir bertingkat berdasarkan kuantitas beli. |
| **Harga Grosir** | `set_product_price_tiers` | `PUT /api/v1/products/:id/tiers` | **Admin** | Mengatur tier harga grosir produk (memvalidasi `min_quantity >= 2` dan `tier_price >= cost_price`). |

---

## 5. Alur Transaksi Atomik (`Sale` & `Void`)

### 5.1. Algoritma Atomik `create_sale`
Untuk menjamin stok tidak pernah minus meskipun 5 kasir menekan tombol Bayar di detik yang sama:

```text
1. Buka transaksi database dengan `BEGIN IMMEDIATE` (mengunci penulisan lain di SQLite hingga selesai).
2. Gunakan UUID payment_id dari Client Terminal sebagai ID Sale. Jika sudah tercatat untuk kasir, terminal, dan isi pembayaran yang sama, kembalikan struk yang ada.
   Untuk pembayaran baru, proses setiap item { product_id, quantity }:
   a. SELECT id, sku, barcode, name, unit, cost_price, selling_price, discount_type, discount_value, stock, is_active
      FROM products WHERE id = ?
   b. Jika produk tidak ditemukan atau is_active == 0 -> ROLLBACK & return Error("Produk tidak aktif").
   c. Jika stock < quantity -> ROLLBACK & return Error("Stok [name] tidak mencukupi (tersisa: [stock])").
   d. Hitung unit_discount_amount dan line_subtotal sesuai BR-01 & BR-02.
   e. UPDATE products SET stock = stock - quantity, updated_at = NOW() WHERE id = ?
3. Hitung subtotal, discount_total, dan total_amount keseluruhan.
4. Cocokkan expected_total dengan total_amount. Jika berbeda, kembalikan PriceChanged dengan total terbaru dan rollback. Request lama tanpa expected_total hanya dapat memeriksa ulang pembayaran yang sudah tercatat. Validasi cash_received >= total_amount. Jika kurang -> ROLLBACK & return Error("Nominal tunai kurang").
5. Buat receipt_number berurutan untuk tanggal hari ini:
   Format: `INV-YYYYMMDD-NNNN` (contoh: `INV-20261018-0001`).
6. INSERT INTO sales (...) VALUES (...).
7. Untuk setiap item, INSERT INTO sale_line_items (...) dengan nilai snapshot dari langkah 2.
8. COMMIT transaksi.
9. Kembalikan payload ReceiptData ke terminal pemanggil untuk langsung dicetak.
```

### 5.2. Algoritma Atomik `void_sale`
```text
1. Validasi void_reason tidak kosong.
2. Buka transaksi database dengan `BEGIN IMMEDIATE`.
3. Cari user Admin aktif yang cocok dengan `admin_pin` (melalui verifikasi Argon2 terhadap kolom pin_hash pada semua user dengan role = 'ADMIN' dan is_active = 1).
   Jika tidak ada yang cocok -> ROLLBACK & return Error("PIN Admin tidak valid").
4. SELECT status, transaction_date FROM sales WHERE id = ?
   - Jika status == 'VOIDED' -> ROLLBACK & return Error("Transaksi sudah pernah dibatalkan").
   - Jika transaction_date != tanggal_hari_ini_lokal -> ROLLBACK & return Error("Hanya transaksi hari ini yang dapat di-Void").
5. Ambil semua baris dari sale_line_items WHERE sale_id = ?
6. Untuk setiap baris:
   UPDATE products SET stock = stock + quantity, updated_at = NOW() WHERE id = product_id
7. UPDATE sales SET status = 'VOIDED', voided_by_user_id = admin.id, voided_by_name_snapshot = admin.full_name,
   void_reason = ?, voided_at = NOW() WHERE id = ?
8. Jika shift asal sudah tutup dan total lebih dari nol, catat CASH_OUT sebesar total pada shift aktif terminal pengembalian. Kaitkan mutasi dengan Sale menggunakan cash_movement_voids. Laporan keuangan mengecualikan mutasi ini dari kas keluar operasional. Pada filter terminal atau kasir, kas penjualan dikreditkan kepada laci asal dan pengembalian didebitkan dari laci yang membayar.
9. COMMIT transaksi.
```

---

## 6. Spesifikasi Byte Raw ESC/POS & Tata Letak Struk (`Receipt`)

Backend Rust membangun array `Vec<u8>` sesuai standar **ESC/POS**:

| Perintah | Urutan Byte (Hex) | Fungsi |
| :--- | :--- | :--- |
| **Initialize Printer** | `1B 40` | Reset printer ke mode standar |
| **Align Left / Center / Right** | `1B 61 00` / `1B 61 01` / `1B 61 02` | Perataan teks |
| **Bold On / Off** | `1B 45 01` / `1B 45 00` | Huruf tebal |
| **Feed & Cut Paper** | `1D 56 42 00` (atau `0A` $\times 4$ untuk printer tanpa *auto-cutter*) | Gulung kertas & potong |
| **Kick Cash Drawer (Pin 2 & 5)** | `1B 70 00 19 FA` | Memantik buka **Cash Drawer RJ11** ($50\text{ ms}$ on, $500\text{ ms}$ off) |

### Lebar Kolom Karakter
- **Kertas 58mm**: **32 karakter** per baris (Font A standar).
- **Kertas 80mm**: **48 karakter** per baris (Font A standar).

### Contoh Tata Letak Struk (Mode 58mm / 32 Karakter)
```text
          TOKO MAJU JAYA        
    Jl. Merdeka No. 10, Kota    
        Telp: 08123456789       
--------------------------------
No   : INV-20261018-0012
Tgl  : 18/10/2026 16:05
Kasir: Budi (Kasir 2)
--------------------------------
Indomie Goreng 85g
2 pcs x 3.500              7.000
Aqua Botol 600ml
3 botol x 4.000           12.000
  Diskon Produk          (1.500)
--------------------------------
Subtotal                  19.000
Total Diskon             (1.500)
TOTAL                     17.500
Tunai                     20.000
Kembalian                  2.500
--------------------------------
   Terima kasih atas kunjungan  
              Anda.             
```
*(Jika dicetak ulang melalui fitur **Reprint**, tepat di atas baris pertama item ditambahkan baris tengah: `*** CETAKAN ULANG ***` dan perintah `Kick Cash Drawer` tidak dikirimkan).*
