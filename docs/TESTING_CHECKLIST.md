# Checklist Pengujian Phase 1 & Phase 2 — Lazuardi GA Processfolio

## A. Autentikasi, Pembatasan Domain & Database (Phase 1)
- [ ] Login dengan akun `@lazuardi.sch.id` atau admin allowlist berhasil masuk.
- [ ] Login di luar domain/allowlist ditolak backend (`403 Forbidden`).
- [ ] Token akses tidak tersimpan di `localStorage` maupun `sessionStorage`.
- [ ] Inisialisasi membuat/memigrasi 20 worksheet (`USERS` hingga `PROCESS_STAKEHOLDERS`) secara non-destruktif.

## B. Organization & Position Management (Phase 2)
- [ ] Bagan hierarki menampilkan `GA Manager` di puncak serta 6 unit utama secara dinamis.
- [ ] Tambah, edit, dan nonaktifkan unit (Super Admin) tersimpan ke `UNITS`.
- [ ] Tambah, edit, dan nonaktifkan jabatan beserta `reports_to_position_id` dan `purpose` tersimpan ke `POSITIONS`.
- [ ] Penempatan pegawai utama otomatis mengakhiri penempatan utama sebelumnya di `EMPLOYEE_ASSIGNMENTS` dan menyinkronkan `USERS`.
- [ ] Klik jabatan pada bagan membuka drawer detail terintegrasi (Unit, Atasan, Job Description, Business Process).

## C. Job Description Management (Phase 2)
- [ ] Form 6 bagian standar Lazuardi lengkap dan tersimpan ke `JOB_DESCRIPTIONS`.
- [ ] Alur `Draft` → `Submitted` (Unit Head) → `Approved` (GA Manager) berjalan sesuai RBAC.
- [ ] Edit dokumen berstatus `Approved` menaikkan versi minor dan mencatat `history_json`.
- [ ] Staff hanya memiliki akses baca dan tidak dapat membuat/mengubah Job Description.
- [ ] Fitur Cetak / Export PDF menghasilkan dokumen terstruktur rapi.

## D. Business Process & Process Flowchart (Phase 2)
- [ ] Pembuatan, edit, duplikasi, pengajuan review, aktivasi, dan arsip Business Process tersimpan di `BUSINESS_PROCESSES`.
- [ ] Editor langkah proses (`PROCESS_STEPS`) mendukung tambah, edit, hapus, titik keputusan, dan drag-and-drop urutan langkah.
- [ ] Kanvas React Flow mendukung drag-and-drop 6 simbol (`START`, `ACTIVITY`, `DECISION`, `INPUT_OUTPUT`, `DOCUMENT`, `END`), koneksi antar node, edit properti label/PIC, zoom/fit, serta simpan/muat ulang JSON ke `PROCESS_FLOWCHARTS`.
- [ ] Ekspor Flowchart ke gambar PNG dan PDF berfungsi tanpa `window.open`.
