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
3. Framework preset akan terdeteksi sebagai **Vite**. Pastikan Build Command adalah `npm run build`, Output Directory adalah `dist`, dan Serverless Function `/api/index.ts` otomatis aktif sesuai konfigurasi `vercel.json`.
4. **WAJIB untuk mengatasi error `auth/unauthorized-domain`**:
   - Firebase Authentication **tidak mendukung wildcard** seperti `*.vercel.app`.
   - Buka **Firebase Console** (`https://console.firebase.google.com/project/gen-lang-client-0927523307/authentication/settings`) → tab **Settings** → **Authorized domains** → klik **Add domain**.
   - Masukkan nama domain persis aplikasi Vercel Anda (misal `lazuardi-ga-processfolio.vercel.app` atau custom domain sekolah, **tanpa** `https://`). Jika memakai URL preview Vercel, tambahkan juga domain preview tersebut atau gunakan domain produksi tetap.
   - *(Opsional)* Jika diperlukan, tambahkan juga origin `https://domain-vercel-anda.vercel.app` di **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID → Authorized JavaScript origins**.
5. Klik **Deploy** (atau refresh halaman Vercel setelah domain ditambahkan — perubahan di Firebase berlaku dalam ±1 menit).

## 3. Langkah Deploy Google Apps Script Backend (Opsional / Mandiri)

1. Buka [script.google.com](https://script.google.com) menggunakan akun admin `@lazuardi.sch.id`.
2. Buat project baru bernama `Lazuardi_GA_Processfolio_API`.
3. Salin isi `apps-script/InitDatabase.gs`, `apps-script/InitDrive.gs`, dan `apps-script/Code.gs` ke editor Apps Script.
4. Jalankan fungsi `initDriveFolders()` lalu `initDatabase()` dan berikan izin akses Google Sheets & Drive.
5. Klik **Deploy → New deployment → Web app**, atur *Execute as: Me* dan *Who has access: Anyone within Lazuardi*.
