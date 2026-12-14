# Checklist Pengujian Phase 1, 2, 3 & 4 — Lazuardi GA Processfolio

## A. Autentikasi, Pembatasan Domain & Database (Phase 1)
- [ ] Login dengan akun `@lazuardi.sch.id` atau admin allowlist berhasil masuk.
- [ ] Login di luar domain/allowlist ditolak backend (`403 Forbidden`).
- [ ] Token akses tidak tersimpan di `localStorage` maupun `sessionStorage`.
- [ ] Inisialisasi membuat/memigrasi 34 worksheet (`USERS` hingga `WORK_STATUS_HISTORY`) secara non-destruktif tanpa kehilangan data.
- [ ] Struktur folder Drive `LAZUARDI_GA_PROCESSFOLIO/<UNIT>/` memiliki 5 subfolder (`SOP`, `WORK_INSTRUCTIONS`, `FORMS`, `SUPPORTING_DOCUMENTS`, `ARCHIVED`) serta folder privat `WORK_EVIDENCE/<UNIT>/`.

## B. Organization & Position Management (Phase 2)
- [ ] Bagan hierarki menampilkan `GA Manager` di puncak serta 6 unit utama secara dinamis.
- [ ] Tambah, edit, dan nonaktifkan unit (Super Admin) tersimpan ke `UNITS` dan membuat folder Drive baru beserta 5 subfolder.
- [ ] Tambah, edit, dan nonaktifkan jabatan beserta `reports_to_position_id` dan `purpose` tersimpan ke `POSITIONS`.
- [ ] Penempatan pegawai utama otomatis mengakhiri penempatan utama sebelumnya di `EMPLOYEE_ASSIGNMENTS` dan menyinkronkan `USERS`.

## C. Job Description, Business Process & Flowchart (Phase 2)
- [ ] Form 6 bagian JD lengkap dan tersimpan ke `JOB_DESCRIPTIONS`.
- [ ] Business Process mendukung tambah, edit, duplikasi, submit review, approval, dan arsip ke `BUSINESS_PROCESSES`.
- [ ] Editor `PROCESS_STEPS` mendukung drag-and-drop urutan langkah.
- [ ] Kanvas React Flow mendukung simpan JSON dan ekspor PNG/PDF tanpa `window.open`.

## D. SOP Management (Phase 3)
- [ ] Daftar SOP mendukung pencarian, filter (Unit, Status, Rentang Tanggal Review), sorting, dan pagination.
- [ ] Form SOP memuat seluruh atribut standar serta langkah prosedur yang dapat ditambah, dihapus, dan diurutkan (`SOP_STEPS`).
- [ ] Siklus status `Draft` → `Submitted for Review` → `Under Review` / `Revision Required` → `Approved` → `Published` → `Revision` → `Archived` berjalan sesuai RBAC (`GA Manager` / `Super Admin` untuk approve & publish).
- [ ] Staff hanya melihat SOP berstatus `Published` (dan tidak dapat mengakses Draft SOP via API).
- [ ] Fitur Cetak / Export PDF menghasilkan dokumen SOP resmi lengkap dengan tabel langkah kerja.

## E. Work Instructions (Phase 3)
- [ ] Pembuatan Instruksi Kerja (IK) terhubung dengan Unit, SOP induk, Business Process, dan Jabatan.
- [ ] Langkah Instruksi Kerja mendukung unggah gambar/ilustrasi (JPG/PNG) langsung ke subfolder Drive `WORK_INSTRUCTIONS/` dan tampil aman melalui stream terautentikasi.
- [ ] Siklus persetujuan & cetak PDF Instruksi Kerja berfungsi penuh.

## F. Document Center & Document Control (Phase 3)
- [ ] Upload file (PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, JPG/PNG ≤ 4 MB) menolak ekstensi ilegal dan mengunggah file hanya ke Google Drive (bukan base64 di Google Sheets).
- [ ] Preview PDF/gambar dan tombol Unduh mengalir melalui endpoint terautentikasi `/api/documents/:docId/download`.
- [ ] Ganti file versi baru menaikkan versi dokumen dan mencatat `DOCUMENT_REVISIONS`.
- [ ] Arsipkan dokumen memindahkan file Drive ke subfolder `ARCHIVED/`.
- [ ] Document Control menampilkan antrean Menunggu Approval, Perlu Revisi, Pengingat Review Mendekati / Terlambat, serta konfigurasi prefix penomoran Super Admin (`DOCUMENT_SETTINGS`).

## G. Work Assignment & Work Order (Phase 4)
- [ ] Penugasan pekerjaan terhubung dengan Unit, Business Process, SOP, Instruksi Kerja, dan multi-anggota (`WORK_ASSIGNMENT_MEMBERS`).
- [ ] Staff tidak dapat mengubah status `Work Assignment` menjadi `Completed` atau `Rejected` secara langsung (`403 Forbidden`).
- [ ] Work Order otomatis menghasilkan nomor tiket `WO-YYYYMM-XXXX`, mendukung foto awal & foto sesudah perbaikan, serta wajib mencantumkan alasan saat berstatus `Pending`.

## H. Work Logs & Checklist (Phase 4)
- [ ] Work Log memvalidasi `end_time >= start_time` di backend dan menghitung `duration_minutes` secara akurat, serta mendukung ekspor CSV.
- [ ] Checklist mendukung template per unit/SOP beserta item terurut, mewajibkan catatan pada jawaban `Tidak Sesuai`, menampilkan `N/A` jika `Sesuai + Tidak Sesuai === 0`, dan mendukung pembuatan Work Order tindak lanjut otomatis.

## I. Evidence Management (Phase 4)
- [ ] Upload bukti (`jpg/jpeg/png/pdf <= 4 MB`) tersimpan privat di `LAZUARDI_GA_PROCESSFOLIO/WORK_EVIDENCE/<UNIT_FOLDER>/` tanpa izin akses publik.
- [ ] Seluruh pratinjau thumbnail, modal preview, dan unduhan mengalir melalui proxy terautentikasi `/api/evidence/:evidenceId/file`.

## J. Work Verification & Monitoring (Phase 4)
- [ ] Supervisor hanya dapat memverifikasi penugasan yang bukan menjadi tanggung jawabnya sendiri (non-self verification).
- [ ] Keputusan `Approved` → `Completed`, `Revision Required` → `In Progress` dengan catatan perbaikan wajib, dan `Rejected` → `Rejected` tercatat di `WORK_VERIFICATIONS` & `WORK_STATUS_HISTORY`.
- [ ] Work Monitoring Dashboard menampilkan KPI riil, 6 filter aktif, 6 visualisasi grafik, daftar overdue, serta notifikasi operasional pada header.

