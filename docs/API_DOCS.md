# Lazuardi GA Processfolio — Dokumentasi API Backend (Phase 1, Phase 2, Phase 3 & Phase 4)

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
| `POST` | `/api/setup/initialize` (`initDatabase`) | Inisialisasi 34 worksheet, 7 folder unit + subfolder Drive + `WORK_EVIDENCE/`, & seed data | Super Admin / Allowlist |
| `POST` | `/api/setup/connect` | Tautkan Spreadsheet ID yang sudah ada | Terautentikasi |
| `POST` | `/api/setup/migrate-phase2` / `migrate-phase3` / `migrate-phase4` | Migrasi non-destruktif kolom & sheet Phase 2–4 | Super Admin |
| `PUT` | `/api/setup/domain-policy` | Perbarui domain & allowlist email | Super Admin |
| `GET` | `/api/dashboard` (`getDashboard`) | Ringkasan KPI, SOP, IK, Document Center, Assignment, WO & Work Log | Semua Role Aktif |
| `GET` | `/api/users` (`getUsers`) | Daftar pengguna sesuai scope role | Semua Role Aktif |
| `POST` | `/api/users` (`createUser`) | Tambah akun pengguna baru & catat AUDIT_LOGS | Super Admin, Unit Head (Staff own unit) |
| `PUT` | `/api/users/:userId` (`updateUser`) | Ubah profil, role, unit, atau arsipkan akun | Super Admin, Unit Head (Staff own unit) |
| `GET` | `/api/roles` | Daftar 4 role standar RBAC | Semua Role Aktif |
| `GET` | `/api/units` (`getUnits`) | Daftar unit kerja | Semua Role Aktif |
| `POST` | `/api/units` | Tambah unit baru & buat folder + 5 subfolder Drive | Super Admin |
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
| `GET` | `/api/sops` (`getSOPList`) | Daftar SOP (filterable; Staff hanya melihat Published) | Semua Role Aktif |
| `GET` | `/api/sops/:sopId` (`getSOPDetail`) | Detail SOP + langkah prosedur + revisi + approval + IK + lampiran | Semua Role Aktif |
| `POST` | `/api/sops` (`createSOP`) | Buat SOP baru (Draft v1.0) beserta langkah kerja | Super Admin, Unit Head, Staff (unit sendiri) |
| `PUT` | `/api/sops/:sopId` (`updateSOP`) | Ubah SOP berstatus Draft / Revision Required | Super Admin, Unit Head, Staff (Draft unit sendiri) |
| `POST` | `/api/sops/:sopId/submit` (`submitSOPForReview`) | Ajukan SOP untuk pemeriksaan & persetujuan | Super Admin, Unit Head, Staff (unit sendiri) |
| `POST` | `/api/sops/:sopId/review` (`reviewSOP`) | Catat Under Review atau Revision Required | Super Admin, GA Manager, Unit Head (unit sendiri) |
| `POST` | `/api/sops/:sopId/approve` (`approveSOP`) | Setujui SOP (`Approved`) | Super Admin, GA Manager |
| `POST` | `/api/sops/:sopId/publish` (`publishSOP`) | Terbitkan SOP resmi (`Published`) | Super Admin, GA Manager |
| `POST` | `/api/sops/:sopId/revise` (`reviseSOP`) | Mulai siklus revisi versi minor/major & catat `DOCUMENT_REVISIONS` | Super Admin, Unit Head (unit sendiri) |
| `POST` | `/api/sops/:sopId/archive` (`archiveSOP`) | Arsipkan atau tandai SOP `Obsolete` | Super Admin, GA Manager |
| `PUT` | `/api/sops/:sopId/steps` (`reorderSOPSteps`) | Simpan ulang & urutkan langkah kerja SOP | Pemilik Draft SOP |
| `GET` | `/api/work-instructions` (`getWorkInstructionList`) | Daftar Instruksi Kerja (IK) | Semua Role Aktif |
| `GET` | `/api/work-instructions/:wiId` (`getWorkInstructionDetail`) | Detail IK + langkah teknis + riwayat | Semua Role Aktif |
| `POST` | `/api/work-instructions` (`createWorkInstruction`) | Buat Instruksi Kerja + unggah foto langkah ke Drive | Super Admin, Unit Head, Staff (unit sendiri) |
| `PUT` | `/api/work-instructions/:wiId` (`updateWorkInstruction`) | Ubah IK & langkah + unggah foto langkah baru ke Drive | Super Admin, Unit Head, Staff (Draft unit sendiri) |
| `POST` | `/api/work-instructions/:wiId/submit` / `approve` / `publish` / `revise` / `archive` | Siklus persetujuan & revisi Instruksi Kerja | Sesuai RBAC SOP |
| `GET` | `/api/work-instructions/steps/:stepId/image` | Stream gambar langkah IK dari Google Drive | Terautentikasi |
| `GET` | `/api/documents` (`getDocumentList`) | Daftar metadata file Document Center (`DOCUMENTS`) | Semua Role Aktif |
| `GET` | `/api/documents/:docId` (`getDocumentDetail`) | Detail dokumen, riwayat revisi, dan log approval | Semua Role Aktif |
| `POST` | `/api/documents/upload` (`uploadDocument`) | Unggah file (PDF/Office/JPG/PNG ≤ 4 MB) langsung ke subfolder Drive unit | Super Admin, Unit Head, Staff (unit sendiri) |
| `PUT` | `/api/documents/:docId` (`updateDocumentMetadata`) | Edit metadata dokumen & tanggal review | Super Admin, Unit Head (unit sendiri) |
| `POST` | `/api/documents/:docId/revise` | Unggah file versi baru & catat riwayat revisi | Super Admin, Unit Head (unit sendiri) |
| `GET` | `/api/documents/:docId/download` (`downloadDocument`) | Preview / unduh aman file dari Google Drive | Terautentikasi (scope unit) |
| `POST` | `/api/documents/:docId/archive` (`archiveDocument`) | Pindahkan file Drive ke subfolder `ARCHIVED/` & arsipkan metadata | Super Admin, GA Manager, Unit Head (unit sendiri) |
| `GET` | `/api/document-control/overview` | Daftar approval menunggu, revisi diminta, due/overdue review, audit log & pengaturan | Semua Role (settings: Super Admin) |
| `PUT` | `/api/document-control/settings` | Perbarui prefix penomoran dokumen & kategori aktif | Super Admin |
| `GET` | `/api/audit-logs` | Jejak audit terpaginasi | Terfilter sesuai role & unit |

### Endpoint Phase 4 — Work Management, Checklist, Evidence, Verification & Monitoring

| Method | Endpoint / Action GAS | Deskripsi | Hak Akses |
|---|---|---|---|
| `GET` | `/api/work-assignments` | Daftar penugasan pekerjaan (filter unit, status, tugas saya) | Semua Role (Staff hanya tugasnya) |
| `GET` | `/api/work-assignments/:workId` | Detail penugasan + anggota + Work Logs + Checklist + Evidence + Verifikasi + History | Scope Penugasan / Unit |
| `POST` | `/api/work-assignments` (`createWorkAssignment`) | Buat penugasan pekerjaan + anggota tim + nomor tugas | Super Admin, GA Manager, Unit Head (unit sendiri) |
| `PUT` | `/api/work-assignments/:workId` (`updateWorkAssignment`) | Ubah metadata penugasan & anggota tim | Super Admin, GA Manager, Unit Head |
| `POST` | `/api/work-assignments/:workId/accept` (`acceptWorkAssignment`) | Terima penugasan (`Assigned` → `Accepted`) | Pelaksana Penugasan |
| `POST` | `/api/work-assignments/:workId/status` | Ubah progres (`In Progress` / `Pending` dengan alasan) — blokir `Completed` oleh Staff | Pelaksana Penugasan |
| `POST` | `/api/work-assignments/:workId/submit` (`submitWorkAssignment`) | Ajukan hasil kerja untuk verifikasi atasan (`Submitted`) | Pelaksana Penugasan |
| `POST` | `/api/work-assignments/:workId/cancel` | Batalkan penugasan (`Cancelled`) | Atasan Unit / GA Manager / Super Admin |
| `GET` | `/api/work-orders` | Daftar tiket Work Order (`WO-YYYYMM-XXXX`) | Semua Role Aktif |
| `POST` | `/api/work-orders` (`createWorkOrder`) | Buat tiket Work Order baru (termasuk dari checklist atau pelapor) | Semua Role Aktif |
| `POST` | `/api/work-orders/:workOrderId/assign` | Tetapkan teknisi/petugas Work Order | Super Admin, GA Manager, Unit Head |
| `POST` | `/api/work-orders/:workOrderId/resolve` | Selesaikan perbaikan & lampirkan bukti setelah pekerjaan (`Submitted`) | Petugas Ditugaskan / Atasan |
| `POST` | `/api/work-orders/:workOrderId/close` | Verifikasi & tutup tiket Work Order (`Verified` / `Closed`) | Super Admin, GA Manager, Unit Head |
| `GET` | `/api/work-logs` | Daftar catatan kerja harian terfilter unit/user/tanggal | Semua Role (Staff milik sendiri) |
| `POST` | `/api/work-logs` (`createWorkLog`) | Catat log kerja dengan validasi & hitung durasi (`end_time >= start_time`) | Semua Role Aktif |
| `POST` | `/api/work-logs/:workLogId/submit` (`submitWorkLog`) | Ajukan Work Log untuk verifikasi | Pembuat Log |
| `GET` / `POST` / `PUT` | `/api/checklists/templates` (`createChecklistTemplate`) & `/:id/items` | Kelola template checklist & butir item standar | Atasan (`UNIT_HEAD`, `GA_MANAGER`, `SUPER_ADMIN`) |
| `POST` | `/api/checklists/submissions` (`submitChecklist`) | Isi checklist, hitung kepatuhan (`N/A` jika `Sesuai+Tidak Sesuai=0`), & opsional buat WO | Semua Role Aktif |
| `POST` | `/api/checklists/submissions/:submissionId/verify` | Verifikasi atau minta perbaikan submission checklist | Atasan (non-self) |
| `GET` | `/api/evidence` | Daftar bukti foto/PDF terfilter unit/referensi/jenis | Scope Unit / Role |
| `POST` | `/api/evidence/upload` (`uploadEvidence`) | Unggah file JPG/JPEG/PNG/PDF ≤ 4 MB secara privat ke `WORK_EVIDENCE/<UNIT>/` | Semua Role Aktif |
| `GET` | `/api/evidence/:evidenceId/file` | Streaming pratinjau / unduhan privat dari Google Drive | Terautentikasi (scope unit) |
| `POST` / `DELETE` | `/api/evidence/:evidenceId/archive` & `/api/evidence/:evidenceId` | Arsipkan atau hapus (trash Drive + `Deleted`) bukti pekerjaan | Pemilik / Atasan Unit |
| `GET` | `/api/work-verifications/pending` | Antrean tugas, checklist, dan Work Order menunggu verifikasi | Super Admin, GA Manager, Unit Head |
| `POST` | `/api/work-verifications/:workId/verify` (`verifyWorkAssignment`) | Setujui hasil kerja (`Approved` → `Completed`), blokir self-verification | Super Admin, GA Manager, Unit Head |
| `POST` | `/api/work-verifications/:workId/reject` (`rejectWorkAssignment`) / `correction` | Tolak (`Rejected`) atau minta perbaikan (`In Progress`) dengan catatan wajib | Super Admin, GA Manager, Unit Head |
| `GET` | `/api/work-monitoring/dashboard` (`getWorkMonitoringSummary`) | KPI, 6 seri grafik, daftar terlambat, dan filter 6 dimensi berbasis data riil | Scope Role |
| `GET` | `/api/work-monitoring/notifications` | Notifikasi penugasan baru, mendekati deadline, terlambat, revisi, dan antrean verifikasi | Semua Role Aktif |

