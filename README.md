# Lazuardi GA Processfolio

Sistem Manajemen Proses General Affairs terintegrasi untuk Sekolah Lazuardi dengan prinsip **PLAN → DO → CHECK → ACT**, menggunakan **Google Sheets** sebagai database utama (17 worksheet), **Google Drive** sebagai penyimpanan dokumen terstruktur, dan **Google Workspace Sign-In** berbasis peran (RBAC).

## Fitur Utama Phase 1

1. **Autentikasi Google Workspace & RBAC**: Verifikasi token Google di sisi server, pembatasan domain `@lazuardi.sch.id` + allowlist admin, serta 4 peran (`SUPER_ADMIN`, `GA_MANAGER`, `UNIT_HEAD`, `STAFF`).
2. **Inisialisasi Otomatis 17 Worksheet & 7 Folder Drive**: Pembentukan otomatis `LAZUARDI_GA_PROCESSFOLIO_DATABASE` dan `LAZUARDI_GA_PROCESSFOLIO/` secara non-destruktif beserta data uji untuk 6 unit (*Security*, *Resources*, *Driver & Transportation*, *Information Technology*, *Kantin & Lazmart*, *Antar Jemput Sekolah*).
3. **Dashboard Berbasis Peran**: Tampilan metrik real-time, grafik tren KPI bulanan, rekapitulasi 6 unit, status work log, dan jejak audit.
4. **Manajemen Pengguna, Unit & Jabatan**: Operasi CRUD dengan kunci konkurensi (*write mutex*), sanitasi formula, arsip lunak (*soft archive*), dan pencatatan otomatis ke `AUDIT_LOGS`.
5. **Paket Deliverable Google Apps Script**: Tersedia pada folder `apps-script/` (`Code.gs`, `InitDatabase.gs`, `InitDrive.gs`) dan `docs/`.

## Menjalankan Secara Lokal

```bash
npm install
cp .env.example .env
npm run dev
```

Aplikasi berjalan pada `http://localhost:3000`.

## Build Produksi

```bash
npm run build
npm start
```
