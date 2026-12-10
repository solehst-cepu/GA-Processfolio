# Panduan Deployment ke Vercel & Google Apps Script

## 1. Persiapan Variabel Lingkungan (`.env` / Vercel Environment Variables)

Atur variabel berikut di Dashboard Vercel (**Project Settings → Environment Variables**):

- `ALLOWED_WORKSPACE_DOMAIN` = `lazuardi.sch.id`
- `INITIAL_ADMIN_EMAIL` = email Super Admin awal (mis. `soleh.st@lazuardi.sch.id`)
- `DEFAULT_SPREADSHEET_ID` = *(opsional)* Spreadsheet ID `LAZUARDI_GA_PROCESSFOLIO_DATABASE`
- `APP_URL` = URL aplikasi Vercel Anda

## 2. Langkah Deploy Aplikasi Web di Vercel

1. Push seluruh kode ke repository GitHub Sekolah Lazuardi.
2. Buka [vercel.com](https://vercel.com), klik **Add New Project**, lalu pilih repository tersebut.
3. Framework preset akan terdeteksi sebagai **Vite**. Pastikan Build Command adalah `npm run build` dan Output Directory adalah `dist` (atau gunakan konfigurasi Express full-stack sesuai target hosting).
4. Tambahkan URL domain Vercel (`https://*.vercel.app`) ke **Authorized JavaScript Origins** di Google Cloud Console & Firebase Authentication Authorized Domains.
5. Klik **Deploy**.

## 3. Langkah Deploy Google Apps Script Backend (Opsional / Mandiri)

1. Buka [script.google.com](https://script.google.com) menggunakan akun admin `@lazuardi.sch.id`.
2. Buat project baru bernama `Lazuardi_GA_Processfolio_API`.
3. Salin isi `apps-script/InitDatabase.gs`, `apps-script/InitDrive.gs`, dan `apps-script/Code.gs` ke editor Apps Script.
4. Jalankan fungsi `initDriveFolders()` lalu `initDatabase()` dan berikan izin akses Google Sheets & Drive.
5. Klik **Deploy → New deployment → Web app**, atur *Execute as: Me* dan *Who has access: Anyone within Lazuardi*.
