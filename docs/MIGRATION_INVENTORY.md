# Inventaris Fitur E-REKON BMD untuk Migrasi

Dokumen ini adalah daftar verifikasi awal berdasarkan menu frontend dan backend yang diperiksa. Item harus diuji terhadap aplikasi berjalan sebelum cutover.

## Menu dan modul

| Modul | Key/menu | Catatan migrasi |
|---|---|---|
| Dashboard & Identitas BAR | dashboard | Ringkasan saldo/mutasi dan identitas dokumen |
| Persediaan | persediaan | Input mutasi aset lancar |
| Tanah | kib_a | Mutasi KIB A |
| Peralatan dan Mesin | kib_b | Mutasi KIB B |
| Gedung dan Bangunan | kib_c | Mutasi KIB C |
| Jalan, Irigasi dan Jaringan | kib_d | Mutasi KIB D |
| Aset Tetap Lainnya | kib_e | Mutasi KIB E |
| Konstruksi Dalam Pengerjaan | kib_f | Mutasi KIB F |
| Aset Rusak Berat | aset_rb | Reklasifikasi otomatis |
| Aset Tak Berwujud | aset_tb | Mutasi/reklasifikasi |
| Dimanfaatkan Pihak Lain | aset_mp | Sewa, pinjam pakai, PDAM dan pengembalian |
| Saldo Awal | saldo_awal | Data awal lintas SKPD dan impor Excel |
| Saldo Akhir & Rekon | saldo_akhir | Rekonsiliasi saldo dan selisih |
| Saldo Akhir SIMDA | saldo_simda | Impor Excel SIMDA, data global lintas SKPD |
| Cetak dan Ekspor File | cetak | Paket BAR, PDF dan ekspor |
| Data SKPD | master_skpd | Master SKPD |
| Manajemen Pengguna | users | Khusus administrator |
| Data Pejabat | master_pejabat | Data pejabat pengelola |

## Struktur data yang harus dipertahankan

Snapshot aplikasi minimal memuat dan/atau mendukung:
- `id`: identitas rekonsiliasi dan SKPD aktif.
- `pj`: identitas instansi dan pejabat.
- `skpd`: daftar Master SKPD.
- `simda`: saldo akhir SIMDA global, nama file, waktu impor, dan baris.
- `dataSkpd`: data terpisah setiap SKPD.
- `dataSkpd[skpdId].awal`: saldo awal per SKPD.
- `dataSkpd[skpdId].peng`, `ket`, `mut`, `cat`: data rekonsiliasi/mutasi per SKPD.
- Kompatibilitas data lama pada root `awal/peng/ket/mut/cat` saat migrasi.

Jangan mengubah struktur JSON atau menormalkan tabel modul sebelum proses ekspor-impor tervalidasi. Tahap pertama mempertahankan snapshot sebagai JSONB.

## Aturan keamanan dan bisnis wajib

- Admin memiliki kewenangan penuh.
- Operator dibuat oleh admin, dapat mengganti password sendiri, dan tidak dapat membuat pengguna.
- Admin dapat mereset password operator; reset mencabut sesi operator dan mewajibkan ganti password.
- Nonaktifkan akun mencabut semua sesi.
- Password minimal 12 karakter; hash PBKDF2-HMAC-SHA256 minimal 120.000 iterasi dengan salt unik.
- Saldo Awal, Saldo Akhir SIMDA, Master SKPD, Master Pejabat dan field `awal` per-SKPD tetap terlindungi dari perubahan operator.
- Revision check mencegah snapshot lama menimpa perubahan pengguna lain.
- Data Master SKPD/SIMDA yang sudah berisi tidak boleh tertimpa snapshot kosong.
- Sesi per perangkat dipertahankan; masa idle 30 menit.
- Log aktivitas login, logout, perubahan password, manajemen pengguna, penyimpanan, dan cetak tetap tersedia.
- Bucket PDF harus privat; file tidak boleh dapat dibaca publik.

## Catatan alur data dan izin pada branch migrasi

- Impor Master SKPD mengisi Kode dan Nama SKPD pada tabel Saldo Awal serta menyiapkan baris identitas pada Saldo Akhir SIMDA.
- Template impor Saldo Awal memuat kolom `PERSEDIAAN`; kolom ini opsional untuk kompatibilitas dengan template lama. Jika tidak ada, nilai saldo awal Persediaan yang tersimpan tidak diubah.
- Baris SIMDA yang hanya berasal dari Master SKPD ditandai sebagai identitas saja; tidak dianggap saldo hasil impor dan tidak menggantikan nilai Saldo Akhir Pengelola sebelum file SIMDA benar-benar diimpor.
- Paket PDF BAR mencetak 10 rincian mutasi pada Lampiran 3–12 mengikuti 10 kelompok aset; Saldo Akhir SIMDA berfungsi sebagai data pembanding untuk Lampiran 2, bukan lampiran cetak terpisah.
- Klasifikasi Lampiran 3–12 memprioritaskan pemindahtanganan (7a) sebelum kategori umum penghapusan (7f); penghapusan berdasarkan putusan pengadilan dipetakan ke 7c.
- Impor SIMDA memakai nama SKPD dari Master sebagai nama kanonis; perubahan manual Kode/Nama SKPD juga menyinkronkan identitas pada tabel SIMDA.
- Kode Satker wajib dan unik; impor Master SKPD, impor saldo, serta validasi snapshot server memeriksa kecocokan kode.
- Penghapusan SKPD melalui penggantian Master juga membersihkan pasangan mutasi antar-SKPD agar tidak meninggalkan transaksi yatim.
- Tidak ada pembersihan otomatis berdasarkan nama SKPD. File e-rekon-bmd-data.json dan salinannya diblokir dari pemulihan; template Master SKPD tidak memuat baris contoh.
- Operator dapat mengubah data operasional yang diizinkan, tetapi tidak dapat mengubah Saldo Awal, Saldo Akhir SIMDA, Master SKPD, atau Master Pejabat. Pemeriksaan dilakukan pada Edge Function dan diperkuat oleh SQL save RPC.
- Backup, pemulihan, dan reset data penuh hanya untuk administrator; reset yang akan mengosongkan Master SKPD/SIMDA diblokir agar tidak menimbulkan ketidaksinkronan dengan server.

## Matriks uji sebelum cutover

| Area | Skenario wajib |
|---|---|
| Login | Admin/operator benar dan salah; akun nonaktif; pembatasan percobaan; password sementara |
| Sesi | Refresh, logout, idle timeout, dua perangkat, pencabutan sesi |
| Hak akses | Operator tidak bisa mengubah menu/data khusus admin melalui API langsung |
| Data | Simpan, muat ulang, konflik revision, sinkronisasi dua perangkat |
| SKPD | Pindah SKPD tidak mencampur data antar-SKPD |
| Excel | Impor Saldo Awal dan Saldo Akhir SIMDA; data dan angka diverifikasi |
| Mutasi | Tambah/edit/hapus; semua jenis reklasifikasi; transfer antar-SKPD |
| Rekonsiliasi | Perhitungan saldo awal, tambah, kurang, saldo akhir, selisih |
| PDF | Layout PC/HP, isi BAR, footer cetak, nama file, simpan privat, unduh |
| Keamanan | RLS, tidak ada service-role key di browser, akses file tanpa sesi ditolak |
| Pemulihan | Backup snapshot, restore ke proyek uji, dan pemeriksaan jumlah data |

## Syarat cutover

Tidak ada penghentian Apps Script/Drive sampai:
1. Backup lengkap database lama tersimpan dan checksum dicatat.
2. Data baru berhasil diimpor dan diverifikasi terhadap sumber.
3. Semua tes kritis di atas lulus pada PC dan HP.
4. Admin menyetujui alamat hosting dan jadwal cutover.
5. Prosedur rollback ke aplikasi lama diuji.
