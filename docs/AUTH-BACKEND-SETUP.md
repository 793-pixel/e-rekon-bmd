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

- `gas/Code.gs`: fungsi autentikasi, sesi, manajemen pengguna, audit, dan akses data dengan pemeriksaan server.
- `gas/appsscript.json`: konfigurasi runtime V8 dan zona waktu Asia/Jakarta.

## Langkah setup (belum dilakukan)

1. Buat project Apps Script baru di akun Google pribadi administrator.
2. Salin `gas/Code.gs` dan manifest ke project tersebut.
3. Di Project Settings → Script Properties, isi sementara `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_USERNAME`, dan `INITIAL_ADMIN_PASSWORD`. Jalankan `setupFirstAdminFromScriptProperties_()` satu kali dari editor Apps Script. Fungsi menghapus properti password setelah berhasil. Jangan simpan password di GitHub.
4. Pastikan folder `E-REKON BMD - DATA PRIVAT` di Drive tidak dibagikan ke siapa pun.
5. Benchmark PBKDF2 120.000 iterasi pada project target; jika terlalu lambat, jangan turunkan parameter tanpa tinjauan keamanan.
6. Sebelum deployment, integrasikan antarmuka dengan `google.script.run` dari halaman HtmlService. Jangan gunakan JSONP atau menaruh token sesi pada URL.
7. Uji login, sesi tunggal, logout, timeout, pencabutan akun, batas akses modul, audit log (termasuk cetak PDF), dan pemulihan data.
8. Baru setelah lulus uji, deploy sebagai web app dengan eksekusi sebagai pemilik.

## Catatan penting

Google Apps Script Web App yang menjalankan kode sebagai pemilik memberi backend akses ke Drive pemilik. Karena itu setiap fungsi yang dipanggil browser harus memvalidasi token, status akun, peran, dan izin modul di server. Menyembunyikan menu atau tombol saja tidak cukup.

File backend ini merupakan fondasi awal. Integrasi penuh dengan aplikasi saat ini masih perlu dilakukan: saat ini frontend lama menyimpan data di `localStorage`, sehingga belum boleh dianggap sebagai sistem multi-pengguna atau penyimpanan Drive.
