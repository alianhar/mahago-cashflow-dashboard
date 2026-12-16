# Kas mahago

Aplikasi web untuk admin mengelola uang kas driver mahago: absen harian, tagihan mingguan Rp7.000, setoran, tunggakan, libur kas, dan buku kas (cashflow). Hanya admin yang bisa masuk.

Dibuat dengan Next.js dan Postgres, dan bisa dijalankan gratis di Vercel (paket Hobby) dengan database Neon (paket Free).

## Aturan yang dipakai

- **Minggu kas:** Sabtu sampai Jumat. Setoran jatuh tempo hari Jumat.
- **Ditagih:** driver ditagih Rp7.000 (bisa diubah di Pengaturan) kalau minimal 1 hari aktif di minggu itu. Aktif artinya ada order atau mengisi polling absen di WA.
- **Nonaktif:** 3 hari berturut-turut tanpa order dan tanpa isi absen (bisa diubah). Hari yang belum diisi admin tidak dihitung, supaya lupa input tidak membuat driver jadi nonaktif.
- **Libur kas:** untuk KKN, PEMA, dan sejenisnya. Selama libur, driver tidak ditagih walaupun sempat narik. Diatur per minggu dari halaman driver.
- **Pembayaran:** setoran dipakai untuk melunasi tagihan paling lama dulu. Kelebihan bayar jadi deposit untuk minggu berikutnya.
- **Admin yang juga driver:** tetap ditagih seperti driver lain.
- **Tempat uang:** Kas tunai, Rekening bank, E-wallet, QRIS. Bisa ditambah atau diganti nama.
- **Pengingat WA:** tombol WA membuka WhatsApp ke nomor driver dengan pesan berisi rincian tunggakannya. Admin tinggal tekan kirim.

## Cara deploy (sekali saja)

1. Buka [vercel.com](https://vercel.com), masuk dengan akun GitHub, lalu pilih **Add New > Project** dan import repo ini.
2. Biarkan pengaturan bawaan, lalu tekan **Deploy**. Deploy pertama akan **gagal** dengan pesan bahwa `DATABASE_URL` belum ada. Itu wajar.
3. Di halaman project Vercel, buka tab **Storage**, pilih **Neon (Serverless Postgres)**, pilih paket **Free**, dan sambungkan ke project ini untuk semua environment. Vercel akan otomatis menambahkan `DATABASE_URL`.
4. Buka tab **Deployments**, tekan titik tiga di deployment terakhir, lalu **Redeploy**. Saat build, tabel database dibuat otomatis.
5. Buka alamat `https://<nama-project>.vercel.app/setup` dan buat akun admin pertama. Halaman ini hanya bisa dipakai sekali.
6. Di **Pengaturan**, isi saldo awal tiap tempat uang. Lalu tambahkan driver di halaman **Driver**. Tunggakan lama bisa diisi saat menambah driver.

Setelah itu setiap push ke branch `main` akan otomatis deploy ulang.

## Pemakaian harian

- **Setiap hari:** isi halaman **Absen** (centang Order dan Absen dari polling WA). Sekitar 1 menit.
- **Setiap Jumat:** buka **Tagihan**, catat setoran dari tombol **Catat bayar**, dan kirim pengingat WA ke yang belum bayar.
- **Uang keluar atau pindah saldo:** catat di **Buku kas**.

## Pasang di HP

Aplikasi ini bisa dipasang di layar utama HP seperti aplikasi biasa (PWA).

- **Android (Chrome):** buka alamat aplikasi, tekan menu titik tiga, lalu **Tambahkan ke layar utama** atau **Instal aplikasi**.
- **iPhone (Safari):** buka alamat aplikasi, tekan tombol **Bagikan**, lalu **Tambah ke Layar Utama**.

Data kas selalu diambil langsung dari server dan tidak disimpan di HP. Kalau sinyal hilang, aplikasi menampilkan halaman "sedang tidak ada internet".

## Logo

Logo resmi ada di `public/logo.png` (header) dan `public/brand/`. Ikon aplikasi ada di `public/icon-*.png`, `src/app/icon.png` dan `src/app/apple-icon.png`.

## Menjalankan di komputer sendiri

```bash
npm install
cp .env.example .env.local   # isi DATABASE_URL dengan database Postgres
npm run build && npm start   # build juga menjalankan migrasi database
```

Untuk mode pengembangan: `node scripts/migrate.mjs` sekali, lalu `npm run dev`. Kalau skema di `src/db/schema.ts` diubah, jalankan `npm run db:generate` lalu commit folder `drizzle`.

## Catatan

- Tidak ada variabel lingkungan lain yang wajib selain `DATABASE_URL`. Kunci sesi login dibuat otomatis dan disimpan di database. Kalau mau, bisa diisi sendiri lewat `AUTH_SECRET`.
- Paket Hobby Vercel ditujukan untuk pemakaian pribadi dan non-komersial. Kalau nanti dipakai secara komersial, Vercel meminta paket Pro.
- Semua perubahan penting (transaksi, absen, pengaturan) tercatat di tabel `audit_log`.
