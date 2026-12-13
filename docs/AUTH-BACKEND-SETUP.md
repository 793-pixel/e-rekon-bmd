# E-REKON BMD — fondasi autentikasi dan penyimpanan

## Status

Fondasi backend Apps Script telah ditambahkan. Ini **belum siap dipakai untuk data produksi** dan belum dihubungkan ke antarmuka GitHub Pages. Jangan membagikan URL deployment sebelum integrasi dan pengujian keamanan selesai.

## Arsitektur target

- Repository GitHub: sumber kode dan riwayat perubahan.
- Google Apps Script: runtime backend dan jembatan aman ke antarmuka.
- Google Drive pribadi administrator: basis data privat.
- Semua operasi data wajib memeriksa sesi dan peran di server.

## Ketentuan yang sudah disepakati

- Akun memakai username dan password; akun operator dibuat administrator.
- Operator dapat mengganti password sendiri.
- Administrator dapat mereset password operator; password sementara wajib diganti saat login berikutnya.
- Semua operator memiliki hak akses yang sama.
- Operator tidak boleh menambah, mengubah, atau menghapus: Saldo Awal, Saldo Akhir SIMDA, Master SKPD, dan Data Pejabat.
- Administrator dapat mengaktifkan/menonaktifkan akun. Penonaktifan mencabut sesi.
- Satu akun hanya memiliki satu sesi aktif; login baru menggantikan sesi sebelumnya.
- Sesi berakhir setelah 30 menit tanpa aktivitas.
- Audit log mencatat aktivitas dan identitas pengguna.
- Setiap halaman PDF menampilkan hanya nama pencetak di kiri bawah, dengan font kecil.
- Menu Manajemen Pengguna sejajar dengan Data SKPD dan hanya untuk administrator.

## File backend

- `gas/Code.gs`: fungsi autentikasi, sesi, manajemen pengguna, audit, sinkronisasi data aplikasi, dan pemeriksaan izin di server.
- `gas/appsscript.json`: konfigurasi runtime V8 dan zona waktu Asia/Jakarta.

## Langkah setup (belum dilakukan)

1. Buat project Apps Script baru di akun Google pribadi administrator.
2. Salin `gas/Code.gs` dan manifest ke project tersebut.
3. Di Project Settings → Script Properties, isi sementara `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_USERNAME`, dan `INITIAL_ADMIN_PASSWORD`. Jalankan `setupFirstAdminFromScriptProperties_()` satu kali dari editor Apps Script. Fungsi menghapus properti password setelah berhasil. Jangan simpan password di GitHub.
4. Pastikan folder `E-REKON BMD - DATA PRIVAT` di Drive tidak dibagikan ke siapa pun.
5. Benchmark PBKDF2 120.000 iterasi pada project target; jika terlalu lambat, jangan turunkan parameter tanpa tinjauan keamanan.
6. Antarmuka wajib disajikan oleh HtmlService dan memanggil backend melalui `google.script.run`. Jangan gunakan JSONP atau menaruh token sesi pada URL.
7. Setelah login, frontend memuat snapshot melalui `apiLoadApplicationData(token)` dan menyimpan perubahan melalui `apiSaveApplicationData(token, data)`. Backend mempertahankan nilai `skpd`, `pj`, `simda`, `awal`, serta saldo awal per-SKPD dari data server saat operator menyimpan. Pemeriksaan ini tetap berlaku walaupun tombol di frontend dimanipulasi.
8. Login dibatasi setelah lima kegagalan untuk username yang sama selama jendela 15 menit. Ini lapisan dasar; tetap perlu uji dan pemantauan sebelum produksi.
9. Uji login, sesi tunggal, logout, timeout, pencabutan akun, batas akses modul, audit log (termasuk cetak PDF), dan pemulihan data.
10. Baru setelah lulus uji, deploy sebagai web app dengan eksekusi sebagai pemilik.

## Catatan penting

Google Apps Script Web App yang menjalankan kode sebagai pemilik memberi backend akses ke Drive pemilik. Karena itu setiap fungsi yang dipanggil browser harus memvalidasi token, status akun, peran, dan izin modul di server. Menyembunyikan menu atau tombol saja tidak cukup.

File backend ini masih fondasi, belum aplikasi siap pakai. Frontend lama masih membaca dan menulis `localStorage`; integrasi login, pemuatan/penyimpanan Drive, manajemen pengguna, pembatasan menu/tombol, dan footer nama pencetak belum selesai. Jangan masukkan data riil atau gunakan deployment untuk operasional sebelum seluruh integrasi dan pengujian selesai.


## Status integrasi HtmlService

- `gas/Index.html` menjadi shell aplikasi yang disajikan melalui `doGet()`.
- Login memanggil `apiLogin()`; setelah autentikasi, aplikasi memuat snapshot melalui `apiLoadApplicationData()`.
- Fungsi simpan aplikasi `sv()` mengirim perubahan melalui jembatan `EREKON_REMOTE_SAVE` ke `apiSaveApplicationData()`.
- Sesi browser berakhir setelah 30 menit tanpa aktivitas; server tetap memvalidasi token pada setiap permintaan.
- Aset CSS/JavaScript dimuat dari branch GitHub. Karena itu, branch ini harus tetap tersedia dan URL aset perlu diperbarui bila nama branch berubah.
- Logo sidebar menggunakan URL aset GitHub. Foto `assets/bukit.jpg` belum ada di branch remote; latar login dapat tampil tanpa foto sampai aset tersebut tersedia.

**Batas integrasi saat ini:** halaman HtmlService dan jalur login/muat/simpan awal sudah dibuat, tetapi belum siap operasional. Manajemen Pengguna, pembatasan kontrol antarmuka per peran, footer nama pencetak, migrasi data lokal, pengujian browser, dan pengujian langsung pada Google Drive masih harus diselesaikan. Jangan deploy untuk data riil.


## Integrasi lanjutan yang sudah ditambahkan

- Menu **Manajemen Pengguna** ditempatkan tepat setelah **Data SKPD** dan hanya ditampilkan untuk administrator.
- Halaman manajemen pengguna memanggil API server untuk membuat operator, melihat daftar akun, reset password sementara, aktivasi/nonaktifkan akun, serta melihat 100 audit terbaru.
- Operator melihat empat modul yang dibatasi dalam mode baca saja: Saldo Awal, Saldo Akhir SIMDA, Master SKPD, dan Data Pejabat. Validasi server tetap menjadi pengaman utama.
- Aktivitas cetak Paket BAR dicatat melalui `apiRecordPrint()`; nama tampilan pengguna ditambahkan sebagai footer kecil pada hasil cetak.
- `apiKeepAlive()` dipanggil berkala selama aplikasi aktif agar sesi bergulir, dengan logout browser setelah 30 menit tanpa aktivitas.

## Hal yang belum boleh dianggap selesai

1. Data lama yang masih tersimpan pada `localStorage` browser belum dimigrasikan otomatis ke Drive. Jangan menghapus cache/browser atau melakukan reset sebelum backup data lama diverifikasi.
2. Foto login `assets/bukit.jpg` belum tersedia di branch remote. File tersebut pernah berada di lingkungan lokal pengguna, tetapi tidak ada pada repository yang sedang dipakai untuk hosting.
3. Aset frontend saat ini dimuat dari URL raw GitHub branch ini. Jangan hapus atau ganti nama branch sebelum hosting dipindahkan ke paket aset yang stabil.
4. Belum dilakukan uji browser nyata, uji lintas akun/perangkat, benchmark PBKDF2 pada Apps Script, ataupun uji tulis-baca terhadap Google Drive pribadi.
5. Belum ada deployment Apps Script. Administrator masih harus membuat project Apps Script, mengisi Script Properties awal secara aman, menjalankan inisialisasi administrator, dan melakukan deployment setelah pengujian.
6. Integrasi ini merupakan tahap awal yang perlu diuji. Jangan gunakan untuk transaksi atau data BMD riil sebelum seluruh pengujian, migrasi, dan pemeriksaan keamanan selesai.


## Perlindungan dan migrasi data browser

Jika administrator login dan Drive belum memiliki snapshot aplikasi:

1. Browser tidak menghapus atau menimpa `spn_bmd_v2` yang sudah ada.
2. Sinkronisasi otomatis ditahan sampai administrator menyetujui migrasi.
3. Aplikasi memeriksa struktur data lokal sebelum mengirimnya.
4. Salinan mentah disimpan di localStorage dengan kunci `spn_bmd_v2_migration_backup` sebelum permintaan migrasi.
5. Server hanya menerima migrasi dari administrator dan hanya jika `applicationData` masih kosong. Migrasi dibatasi maksimal 8 MB dan dicatat dalam audit.
6. Setelah berhasil, aplikasi memuat ulang snapshot dari Drive. Akun operator ditolak masuk sebelum administrator menyiapkan snapshot awal.

Jika data lokal tidak valid, jangan menghapus browser storage. Salinan bermasalah juga dipertahankan melalui `spn_bmd_v2_corrupt_backup` oleh mekanisme pemulihan lama.

**Penting:** salinan di localStorage bukan pengganti backup eksternal. Sebelum migrasi pertama, administrator tetap perlu mengekspor/menyalin data browser secara terpisah. Jangan menghapus data lokal atau backup migrasi sampai hasil di Drive diverifikasi.
