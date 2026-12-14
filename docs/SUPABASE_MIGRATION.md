# E-REKON BMD — Rencana Migrasi Supabase

## Status

- Branch kerja: `migration/supabase-foundation`
- Tahap: fondasi database dan keamanan (belum terhubung ke aplikasi).
- Aplikasi lama tetap berjalan pada branch/deployment sebelumnya.
- Tidak ada data Google Drive yang dibaca, dipindahkan, atau diubah oleh commit ini.

## Arsitektur sasaran

- GitHub Pages: frontend statis.
- Supabase PostgreSQL: state aplikasi, akun, sesi, dan audit.
- Supabase Storage: bucket privat `erekon-pdf`.
- Supabase Edge Functions: satu-satunya jalur frontend ke data dan operasi akun.
- Google Apps Script/Drive: dilepas setelah migrasi, verifikasi, dan cutover disetujui.

## Temuan audit awal

1. Frontend utama berada pada `gas/Index.html` dan `script.js`; CSS berada di `style.css`.
2. Frontend saat ini memanggil `google.script.run` dari `gas/Index.html`.
3. Data aplikasi adalah satu snapshot JSON dengan struktur penting `id`, `pj`, `skpd`, `dataSkpd`, `simda`, serta kelompok `awal/peng/ket/mut/cat`.
4. Backend lama menyimpan akun, sesi, audit, dan snapshot aplikasi dalam satu file JSON di Google Drive.
5. Password lama memakai PBKDF2-HMAC-SHA256 120.000 iterasi dan salt per pengguna.
6. Aturan operator di backend lama melindungi `skpd`, `pj`, `simda`, `awal`, serta saldo awal per-SKPD. Aturan ini harus tetap ditegakkan di server, bukan hanya menyembunyikan tombol.
7. Penyimpanan lama memakai revision check dan menolak penggantian Master SKPD/SIMDA berisi data dengan snapshot kosong.
8. PDF/cetak saat ini memakai alur browser. Penyimpanan otomatis ke Storage belum diimplementasikan.

## Keputusan desain awal

- Pertahankan payload aplikasi sebagai JSONB pada tahap pertama agar tidak mengubah kontrak data modul secara serentak.
- Akun aplikasi menggunakan tabel sendiri agar username/password yang sekarang dapat dipertahankan; jangan memaksa operator membuat akun Google.
- Hash password dihitung di Edge Function dengan Web Crypto PBKDF2-HMAC-SHA256; token sesi acak disimpan hanya sebagai SHA-256 hash.
- Semua tabel privat dengan RLS aktif dan tanpa akses langsung anon/authenticated. Kunci service-role hanya boleh berada di Edge Function.
- PDF disimpan pada bucket privat; akses unduh diberikan melalui URL bertanda tangan dengan masa berlaku pendek.
- Simpan snapshot dengan revision check atomik di database. RPC awal sudah menjaga field admin-only ketika operator menyimpan.

## Isi fondasi yang ditambahkan

- `supabase/migrations/20261214000100_initial_erekon_schema.sql`: tabel pengguna, sesi, snapshot aplikasi, audit, bucket PDF privat, dan RPC simpan snapshot.
- RPC menerima identitas pengguna yang telah diverifikasi Edge Function. Jangan memanggilnya langsung dari browser.

## Belum dilakukan

- Belum ada proyek Supabase atau kredensial yang terhubung.
- Belum ada Edge Function login/session/admin CRUD.
- Belum ada frontend adapter pengganti `google.script.run`.
- Belum ada impor akun/data dari Google Drive.
- Belum ada PDF uploader.
- Belum ada pengujian integrasi atau produksi.

## Urutan pelaksanaan berikutnya

1. Buat proyek Supabase baru dan terapkan migrasi SQL ini di lingkungan kosong.
2. Implementasikan Edge Function: login, keep-alive, logout, ganti password, admin buat/reset/nonaktifkan operator, load/save snapshot, audit, PDF upload/download.
3. Uji fungsi server dengan data sintetis dan tes hak akses.
4. Buat adapter frontend yang menggantikan pemanggilan `google.script.run`, tanpa mengubah modul UI.
5. Buat ekspor cadangan dari sumber data lama, hitung checksum, dan impor hanya setelah salinan cadangan diverifikasi.
6. Uji semua menu dan skenario PC/HP serta dua pengguna bersamaan.
7. Cutover hanya setelah persetujuan administrator; jangan hapus Drive lama sebelum periode verifikasi selesai.

## Catatan operasional

Jangan menaruh `SUPABASE_SERVICE_ROLE_KEY` di HTML, JavaScript browser, GitHub Pages, atau file konfigurasi publik. Simpan sebagai secret Edge Function. Jangan mengaktifkan akses publik pada bucket PDF.
