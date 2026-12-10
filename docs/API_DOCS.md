# Lazuardi GA Processfolio — Dokumentasi API Backend (Phase 1 & Phase 2)

Seluruh endpoint backend membutuhkan header autentikasi:
```
Authorization: Bearer <Google OAuth Access Token>
x-spreadsheet-id: <ID Spreadsheet Aktif> (opsional setelah setup)
```

Server memverifikasi identitas email ke Google OAuth API, memeriksa domain `@lazuardi.sch.id` / allowlist, lalu mencocokkan peran (`SUPER_ADMIN`, `GA_MANAGER`, `UNIT_HEAD`, `STAFF`) dan `unit_id` dari worksheet `USERS`. Role yang dikirim dari frontend tidak pernah dipercaya.

## Daftar Endpoint

| Method | Endpoint / Action GAS | Deskripsi | Hak Akses |
|---|---|---|---|
| `GET` | `/api/health` | Pemeriksaan status layanan server | Publik |
| `GET` | `/api/auth/session` | Verifikasi token Google, profil user, dan status database | Terautentikasi |
| `POST` | `/api/setup/initialize` (`initDatabase`) | Inisialisasi 20 worksheet, 7 folder Drive, & seed 6 unit | Super Admin / Allowlist |
| `POST` | `/api/setup/connect` | Tautkan Spreadsheet ID yang sudah ada | Terautentikasi |
| `POST` | `/api/setup/migrate-phase2` | Migrasi non-destruktif kolom & sheet Phase 2 | Super Admin |
| `PUT` | `/api/setup/domain-policy` | Perbarui domain & allowlist email | Super Admin |
| `GET` | `/api/dashboard` (`getDashboard`) | Ringkasan KPI, SOP, Work Log sesuai role & unit | Semua Role Aktif |
| `GET` | `/api/users` (`getUsers`) | Daftar pengguna sesuai scope role | Semua Role Aktif |
| `POST` | `/api/users` (`createUser`) | Tambah akun pengguna baru & catat AUDIT_LOGS | Super Admin, Unit Head (Staff own unit) |
| `PUT` | `/api/users/:userId` (`updateUser`) | Ubah profil, role, unit, atau arsipkan akun | Super Admin, Unit Head (Staff own unit) |
| `GET` | `/api/roles` | Daftar 4 role standar RBAC | Semua Role Aktif |
| `GET` | `/api/units` (`getUnits`) | Daftar unit kerja | Semua Role Aktif |
| `POST` | `/api/units` | Tambah unit baru & buat folder Drive otomatis | Super Admin |
| `PUT` | `/api/units/:unitId` | Perbarui detail unit atau status | Super Admin, Unit Head (unit sendiri) |
| `GET` | `/api/organization/structure` (`getOrganizationStructure`) | Struktur hierarki lengkap beserta relasi JD & BP | Semua Role Aktif |
| `GET` | `/api/positions` (`getPositions`) | Daftar struktur jabatan per unit | Semua Role Aktif |
| `POST` | `/api/positions` (`createPosition`) | Tambah jabatan baru | Super Admin, Unit Head (unit sendiri) |
| `PUT` | `/api/positions/:positionId` (`updatePosition`) | Edit jabatan, atasan, tujuan, atau nonaktifkan | Super Admin, Unit Head (unit sendiri) |
| `GET` | `/api/assignments` (`getEmployeeAssignments`) | Riwayat penempatan pegawai | Semua Role Aktif |
| `POST` | `/api/assignments` (`assignEmployee`) | Tetapkan penempatan utama / tambahan pegawai | Super Admin, Unit Head (unit sendiri) |
| `PUT` | `/api/assignments/:assignmentId` | Akhiri / perbarui penempatan pegawai | Super Admin, Unit Head (unit sendiri) |
| `GET` | `/api/job-descriptions` (`getJobDescriptions`) | Daftar Job Description unit | Semua Role Aktif |
| `GET` | `/api/job-descriptions/:jdId` (`getJobDescriptionById`) | Detail 6 bagian JD + Business Process terkait | Semua Role Aktif |
| `POST` | `/api/job-descriptions` (`createJobDescription`) | Buat Job Description baru (Draft v1.0) | Super Admin, Unit Head (unit sendiri) |
| `PUT` | `/api/job-descriptions/:jdId` (`updateJobDescription`) | Perbarui isi JD & catat histori versi | Super Admin, Unit Head (unit sendiri) |
| `POST` | `/api/job-descriptions/:jdId/submit` (`submitJobDescription`) | Ajukan JD ke GA Manager | Super Admin, Unit Head (unit sendiri) |
| `POST` | `/api/job-descriptions/:jdId/approve` (`approveJobDescription`) | Setujui JD secara resmi | Super Admin, GA Manager |
| `GET` | `/api/business-processes` (`getBusinessProcesses`) | Daftar Business Process | Semua Role Aktif |
| `GET` | `/api/business-processes/:processId` (`getBusinessProcessById`) | Detail BP terintegrasi (Unit, JD, Steps, Flowchart) | Semua Role Aktif |
| `POST` | `/api/business-processes` (`createBusinessProcess`) | Buat atau duplikasi Business Process | Super Admin, Unit Head (unit sendiri) |
| `PUT` | `/api/business-processes/:processId` (`updateBusinessProcess`) | Ubah atribut BP & versi | Super Admin, Unit Head (unit sendiri) |
| `POST` | `/api/business-processes/:processId/submit` (`submitBusinessProcess`) | Ajukan review Business Process | Super Admin, Unit Head (unit sendiri) |
| `POST` | `/api/business-processes/:processId/approve` (`approveBusinessProcess`) | Setujui & aktifkan Business Process | Super Admin, GA Manager |
| `POST` | `/api/business-processes/:processId/archive` (`archiveBusinessProcess`) | Arsipkan / hapus draft Business Process | Super Admin, GA Manager, Unit Head (Draft) |
| `GET` | `/api/business-processes/:processId/steps` (`getProcessSteps`) | Ambil langkah proses terurut | Semua Role Aktif |
| `PUT` | `/api/business-processes/:processId/steps` (`saveProcessSteps`) | Simpan urutan langkah (drag-and-drop) | Super Admin, Unit Head (unit sendiri) |
| `GET` | `/api/flowcharts/:processId` (`getProcessFlowchart`) | Ambil JSON node & edge React Flow | Semua Role Aktif |
| `PUT` | `/api/flowcharts/:processId` (`saveProcessFlowchart`) | Simpan JSON diagram alur ke Google Sheets | Super Admin, Unit Head (unit sendiri) |
| `GET` | `/api/audit-logs` | Jejak audit terpaginasi | Terfilter sesuai role & unit |
