export type WeeklyActivityStatus = 'Selesai' | 'Proses' | 'Review' | 'Pending';

export interface WeeklyActivityItem {
  no: string;
  program: string;
  targetMulai: string;
  targetSelesai: string;
  status: WeeklyActivityStatus | string;
  catatan: string;
}

export interface WeeklyBudgetItem {
  no: string;
  uraian: string;
  anggaranText: string;
  realisasiText: string;
  sisaText: string;
  anggaranNum: number | null;
  realisasiNum: number | null;
  sisaNum: number | null;
}

export interface WeeklyNextPlanItem {
  no: string;
  rencana: string;
  targetSelesai: string;
  pic: string;
  keterangan: string;
}

export interface GaWeeklyReport {
  id: string;
  index: number;
  shortLabel: string;
  weekTitle: string;
  dateRange: string;
  departemen: string;
  dibuatOleh: string;
  disetujuiOleh: string;
  tanggalLaporan: string;
  ringkasanEksekutif: string;
  capaianUtama: string[];
  kegiatan: WeeklyActivityItem[];
  kendala: string[];
  tindakLanjut: string[];
  anggaran: WeeklyBudgetItem[];
  reportedBudgetTotalText: string;
  reportedBudgetTotalNum: number | null;
  computedRealizationTotal: number;
  budgetCatatan: string;
  rencanaTitle: string;
  rencanaMingguDepan: WeeklyNextPlanItem[];
  penutup: string;
}

export const WEEKLY_REPORTS_SM1: GaWeeklyReport[] = [
  {
    "id": "w-1-2",
    "index": 1,
    "shortLabel": "M1-2",
    "weekTitle": "Minggu ke-1-2",
    "dateRange": "13 – 24 Juli 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "24 Juli 2026",
    "ringkasanEksekutif": "Selama minggu ke-1 (13–25 Juli 2025), Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Pembagian seragam siswa baru dan lama",
      "Pembagian buku buku cetakan Resources",
      "Pelaksanaan antar jemput sekolah",
      "Pelaksanaan penjualan ATK siswa di toko Lazmart",
      "Operasional kantin siswa di Lazmart"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "Pembagian Seragam Siswa Baru TK, SD dan SMP",
        "targetMulai": "29 Jun 2026",
        "targetSelesai": "7 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "2",
        "program": "Pembagian seragam kelas 4 dan Pesanan",
        "targetMulai": "8 Jul 2026",
        "targetSelesai": "17 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "3",
        "program": "Pembagian kartu antar jemput siswa baru TK, SD, SMP dan kartu pelajar siswa SMP",
        "targetMulai": "29 Jun 2026",
        "targetSelesai": "7 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "4",
        "program": "Perbaikan area toko Lazmart dan Booth Lazmart",
        "targetMulai": "22 Jun 2026",
        "targetSelesai": "7 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "5",
        "program": "MOU dengan Provider Antar Jemput Siswa",
        "targetMulai": "17 Jul 2026",
        "targetSelesai": "17 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "6",
        "program": "MOU dengan provider kantin Lazmart",
        "targetMulai": "28 Jun 2026",
        "targetSelesai": "17 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "7",
        "program": "Pelaksanaan persiapan rolling antar jemput siswa",
        "targetMulai": "17 Jul 2026",
        "targetSelesai": "17 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Setting Device Chromebook dan tablet lama",
        "targetMulai": "13 Jul 2026",
        "targetSelesai": "20 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Setting Labkom SMP (Menganti Labkom lama)",
        "targetMulai": "24 Jun 2026",
        "targetSelesai": "1 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Setting Jaringan dan kelistrikan meja guru dan kelas baru",
        "targetMulai": "18 Jul 2026",
        "targetSelesai": "24 Jul 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Meeting MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "24 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Stock handwriting Beginner di Lazmart habis, karena banyak penggunaan diluar hitungan awal",
      "Ada beberapa siswa baru yang ingin merubah ukur bajunya, karena lebih kecil, maminta untukuran khusus spesial dan meminta baju panjang / baju muslim untuk siswa baru SD",
      "Perapihan jaringan dan listrik area meja kelas masih dalam pelaksanaan karena banyak yang merubah posisi meja guru terutama di unit SD"
    ],
    "tindakLanjut": [
      "Melakukan Tambahan produksi buku handwriting Beginner",
      "beberapa order ukuran spesial",
      "Dilakukan Proses pekerjaan sambil berjalan menyesuaikan dengan perubahan"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Klaim Pengajuan Dana untuk Pembayaran Tagihan Internet Icon Plus Periode 1 - 31 Juli 2026",
        "anggaranText": "241.200.000",
        "realisasiText": "20.010.000",
        "sisaText": "221.190.000",
        "anggaranNum": 241200000,
        "realisasiNum": 20010000,
        "sisaNum": 221190000
      },
      {
        "no": "2",
        "uraian": "Penggantian Oli Seluruh Kendaraan",
        "anggaranText": "18.350.000",
        "realisasiText": "6.040.000",
        "sisaText": "2,310,000",
        "anggaranNum": 18350000,
        "realisasiNum": 6040000,
        "sisaNum": 2310000
      },
      {
        "no": "3",
        "uraian": "Quota data GPS Kendaraan Periode bulan Juli 2026",
        "anggaranText": "3.000.000",
        "realisasiText": "262.500",
        "sisaText": "2,737,500",
        "anggaranNum": 3000000,
        "realisasiNum": 262500,
        "sisaNum": 2737500
      },
      {
        "no": "4",
        "uraian": "Pembayaran Jasa Outsourcing Security Juli 2026",
        "anggaranText": "306,720,000",
        "realisasiText": "32.883.000",
        "sisaText": "273,837,000",
        "anggaranNum": 306720000,
        "realisasiNum": 32883000,
        "sisaNum": 273837000
      },
      {
        "no": "5",
        "uraian": "Pembayaran Tagihan Listrik Bulan Juli 2026 (Token)",
        "anggaranText": "72.386.400",
        "realisasiText": "4,523,300",
        "sisaText": "67,863,100",
        "anggaranNum": 72386400,
        "realisasiNum": 4523300,
        "sisaNum": 67863100
      },
      {
        "no": "6",
        "uraian": "Pembayaran Tagihan Listrik Bulan Juli 2026 (Pra bayar)",
        "anggaranText": "192,660,000",
        "realisasiText": "15,019,903",
        "sisaText": "177,640,097",
        "anggaranNum": 192660000,
        "realisasiNum": 15019903,
        "sisaNum": 177640097
      },
      {
        "no": "6",
        "uraian": "Pembayaran tagihan telepon Bulan Juli 2026",
        "anggaranText": "4,200,000",
        "realisasiText": "277,534",
        "sisaText": "3,922,466",
        "anggaranNum": 4200000,
        "realisasiNum": 277534,
        "sisaNum": 3922466
      },
      {
        "no": "7",
        "uraian": "Pembayaran Makan Malam Security Juli 2026",
        "anggaranText": "42,000,000",
        "realisasiText": "1,302,000",
        "sisaText": "40,698,000",
        "anggaranNum": 42000000,
        "realisasiNum": 1302000,
        "sisaNum": 40698000
      },
      {
        "no": "6",
        "uraian": "Pembayaran Konsinyasi Lazmart Juli 2026",
        "anggaranText": "21.600.000",
        "realisasiText": "5.687.000",
        "sisaText": "15.913.000",
        "anggaranNum": 21600000,
        "realisasiNum": 5687000,
        "sisaNum": 15913000
      }
    ],
    "reportedBudgetTotalText": "86.005.237",
    "reportedBudgetTotalNum": 86005237,
    "computedRealizationTotal": 86005237,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp. 86.005.237 dari alokasi Rp 902.116.400. Sisa anggaran Rp 816.111.163 akan dikembalikan ke kas operasional.",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN (25 – 31 JULI 2026)",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "MOU dengan Provider Bluebird",
        "targetSelesai": "27 Jul 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "2",
        "rencana": "Pengurusan Perubahan Akte Yayasan",
        "targetSelesai": "29 Jul 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Pemasangan Wifi Kelas",
        "targetSelesai": "31 Jul 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Proses Mutasi Aset PC dan Tablet",
        "targetSelesai": "30 Jul 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Pengajuan Penggantian Oli dan Sparepart kendaraan",
        "targetSelesai": "13 Jul 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Pengajuan Belanja Toko Lazmart",
        "targetSelesai": "27 Jul 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Pengajuan Pembayaran Provider kantin",
        "targetSelesai": "27 Jul 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Pengajuan Pembayaran Provider Antar Jemput Juli 2026",
        "targetSelesai": "30 Jul 2026",
        "pic": "Lazmart",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-1-2 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-3",
    "index": 2,
    "shortLabel": "M3",
    "weekTitle": "Minggu ke-3",
    "dateRange": "25 – 30 Juli 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "31 Juli 2026",
    "ringkasanEksekutif": "Selama minggu ke-3 (25-31 Juli 2026), Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Penyelesaian Pengurusan perubahan Akta Yayasan Lazuardi Hayati 2026"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "Setting Jaringan dan kelistrikan meja guru dan kelas baru",
        "targetMulai": "18 Jul 2026",
        "targetSelesai": "24 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "2",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Proses",
        "catatan": "Draft MOU belum dikirim oleh Bluebird"
      },
      {
        "no": "3",
        "program": "Pengurusan Perubahan Akte Yayasan",
        "targetMulai": "29 Jul 2026",
        "targetSelesai": "29 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "4",
        "program": "Pemasangan Penggantian Wifi akses point",
        "targetMulai": "31 Jul 2026",
        "targetSelesai": "10 Jul 2026",
        "status": "Proses",
        "catatan": "Pemasanan Upgrade Wifi Kelas, tinggal 1 kelas yang belum selesai dan upgrade wifi outdoor belum selesai terpasang"
      },
      {
        "no": "5",
        "program": "Penggantian Oli dan Sparepart kendaraan",
        "targetMulai": "17 Jul 2026",
        "targetSelesai": "25 Jul 2026",
        "status": "Proses",
        "catatan": "Komponen Sock Bleker xenia belum tersedia di toko, menunggu pengiriman barang"
      },
      {
        "no": "6",
        "program": "Belanja Toko Lazmart",
        "targetMulai": "28 Jun 2026",
        "targetSelesai": "27 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Belanja bertahap"
      },
      {
        "no": "7",
        "program": "Pembayaran Provider kantin",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "27 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Pembayaran pelunasan PO seragam MItra Laz Ibn Sina",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "27 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Proses Mutasi Aset PC dan Tablet",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "31 Jul 2026",
        "status": "Proses",
        "catatan": "Ada permintaan baru dari TK untuk tablet 10 unit, sedang dilengkapi terlebih dahulu, data belum 100% final"
      },
      {
        "no": "10",
        "program": "Makan Siang - Malam Security Periode 06 - 20 Juli 2026",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "31 Jul 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Penggantian Klaher Roda Belakang dan Ganti Oli Gardan Mobil Avanza Veloz B 1302 ZFR",
        "targetMulai": "31 Jul 2026",
        "targetSelesai": "4 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Mesin Fotocopy sering terkendala dan kualitas menurun",
      "Mesin Laminating beberapa komponen sudah tidak dapat bekerja dengan maksimal membutuhkan pergantian unit",
      "Kendaraan Toyota Veloz terdengar suara gemuruh pada bagian belakang"
    ],
    "tindakLanjut": [
      "Akan ditambah unit cadangan oleh provider supaya bisa membackup mesin yang ada",
      "Mesin laminating jika diperbaiki membutuhkan biaya kurang lebih Rp. 300.000-Rp. 400.000, sementara umur mesin laminating sudah lebih dari 5 tahun (pembelian tahun 2019), sehingga diusulkan untuk mengganti dengan mesin baru.",
      "kendaraan Veloz telah dicek ke bengkel supaya mengetahui kendara yang terjadi, setelah di cek didapai bearing / klaher pada roda belakang perlu di ganti dan oli gardan perlu diganti."
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pengajuan Penggantian Oli dan Sparepart kendaraan",
        "anggaranText": "18,350,000",
        "realisasiText": "6.040.000",
        "sisaText": "2,310,000.",
        "anggaranNum": 18350000,
        "realisasiNum": 6040000,
        "sisaNum": 2310000
      },
      {
        "no": "2",
        "uraian": "Pengajuan Belanja Toko Lazmart",
        "anggaranText": "440,089,500",
        "realisasiText": "32,117,500",
        "sisaText": "407,972,000",
        "anggaranNum": 440089500,
        "realisasiNum": 32117500,
        "sisaNum": 407972000
      },
      {
        "no": "3",
        "uraian": "Pengajuan Pembayaran Provider kantin",
        "anggaranText": "3,343,000",
        "realisasiText": "3,343,000",
        "sisaText": "-",
        "anggaranNum": 3343000,
        "realisasiNum": 3343000,
        "sisaNum": null
      },
      {
        "no": "4",
        "uraian": "Pengajuan Pembayaran Provider Antar Jemput Juli 2026",
        "anggaranText": "-",
        "realisasiText": "6.040.000",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 6040000,
        "sisaNum": null
      },
      {
        "no": "5",
        "uraian": "Pengajuan Pembayaran PO seragam Olahraga Sekolah Mitra Ibn Sina",
        "anggaranText": "NON APBS",
        "realisasiText": "11.515.000",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 11515000,
        "sisaNum": null
      }
    ],
    "reportedBudgetTotalText": "59.055.500.",
    "reportedBudgetTotalNum": 59055500,
    "computedRealizationTotal": 59055500,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp. 59.055.500.",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN (3 – 8 AGUSTUS 2026)",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "MOU dengan Provider Bluebird",
        "targetSelesai": "27 Jul 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "2",
        "rencana": "Pemasangan Wifi Kelas",
        "targetSelesai": "31 Jul 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Proses Mutasi Aset PC dan Tablet",
        "targetSelesai": "30 Jul 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Pembayaran Provider Antar Jemput Juli 2026",
        "targetSelesai": "3 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Service kendaraan Toyota Veloz",
        "targetSelesai": "3 Agu 2026",
        "pic": "Driver",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Penambahan Backup mesin foto copy",
        "targetSelesai": "5 Agu 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Penggantian mesin Laminating",
        "targetSelesai": "7 Agu 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetSelesai": "5 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-3 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-4",
    "index": 3,
    "shortLabel": "M4",
    "weekTitle": "Minggu ke-4",
    "dateRange": "3 – 8 Agustus 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "10 Agustus 2026",
    "ringkasanEksekutif": "Selama minggu ke-4 (3 – 8 Agustus 2026), Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Penyelesaian pembayaran tagihan rutin",
      "penyelesaian Pembayaran pajak kendaraan"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Proses",
        "catatan": "Draft MOU belum dikirim oleh Bluebird"
      },
      {
        "no": "2",
        "program": "Pemasangan Penggantian Wifi akses point",
        "targetMulai": "31 Jul 2026",
        "targetSelesai": "6 Agu 2026",
        "status": "Selesai",
        "catatan": "Sudah terpasang"
      },
      {
        "no": "3",
        "program": "Penggantian Oli dan Sparepart kendaraan",
        "targetMulai": "17 Jul 2026",
        "targetSelesai": "25 Jul 2026",
        "status": "Selesai",
        "catatan": "Komponen Sock Bleker xenia belum tersedia di toko, menunggu pengiriman barang"
      },
      {
        "no": "4",
        "program": "Belanja Toko Lazmart",
        "targetMulai": "28 Jun 2026",
        "targetSelesai": "18 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Belanja bertahap"
      },
      {
        "no": "5",
        "program": "Proses Mutasi Aset PC dan Tablet",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "31 Jul 2026",
        "status": "Proses",
        "catatan": "Laporan final sudah di email 6 Agustus 2026, menunggu info kebutuhan dari yasmin dan arahannya selanjutnya"
      },
      {
        "no": "6",
        "program": "Penggantian Klaher Roda Belakang dan Ganti Oli Gardan Mobil Avanza Veloz B 1302 ZFR",
        "targetMulai": "31 Jul 2026",
        "targetSelesai": "4 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "7",
        "program": "Laporan Belanja ATK Lazmart TA 26/27",
        "targetMulai": "20 Jul 2026",
        "targetSelesai": "13 Agu 2026",
        "status": "Proses",
        "catatan": "Masih ada proses belanja yang belum selesai"
      },
      {
        "no": "8",
        "program": "Service Mobil Hyundai Stargazer (Pak Sayed)",
        "targetMulai": "5 Agu 2026",
        "targetSelesai": "15 Agu 2026",
        "status": "Proses",
        "catatan": "Menunggu Jadwal Kosong"
      },
      {
        "no": "9",
        "program": "Pembayaran Provider kantin",
        "targetMulai": "4 Agu 2026",
        "targetSelesai": "4 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Pembayaran Konsinyasi Sari Roti",
        "targetMulai": "4 Agu 2026",
        "targetSelesai": "4 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Pembelian Token bulan Agustus’26",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "7 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "12",
        "program": "Pajak Kendaraan Expander B 1718 ZOD",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "7 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "13",
        "program": "Tagihan Listrik bulan Agustus’26",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "7 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "14",
        "program": "Tagihan Telepon bulan Agustus’26",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "7 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "15",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": ""
      }
    ],
    "kendala": [
      "Mesin Laminating beberapa komponen sudah tidak dapat bekerja dengan maksimal membutuhkan pergantian unit"
    ],
    "tindakLanjut": [
      "Mesin laminating jika diperbaiki membutuhkan biaya kurang lebih Rp. 300.000-Rp. 400.000, sementara umur mesin laminating sudah lebih dari 5 tahun (pembelian tahun 2019), sehingga diusulkan untuk mengganti dengan mesin baru."
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pengajuan Pembayaran Provider kantin",
        "anggaranText": "NON APBS",
        "realisasiText": "3,343,000",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 3343000,
        "sisaNum": null
      },
      {
        "no": "2",
        "uraian": "Pengajuan Pembayaran Provider Antar Jemput Juli 2026",
        "anggaranText": "-",
        "realisasiText": "6.040.000",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 6040000,
        "sisaNum": null
      },
      {
        "no": "3",
        "uraian": "Pengajuan Pembayaran Konsinyasi Sari Roti",
        "anggaranText": "45,780,100",
        "realisasiText": "1,477,900",
        "sisaText": "44,302,200",
        "anggaranNum": 45780100,
        "realisasiNum": 1477900,
        "sisaNum": 44302200
      },
      {
        "no": "4",
        "uraian": "Pembelian Token bulan Agustus’26",
        "anggaranText": "67,863,100,-",
        "realisasiText": "5,531,500",
        "sisaText": "62,331,600,-",
        "anggaranNum": 67863100,
        "realisasiNum": 5531500,
        "sisaNum": 62331600
      },
      {
        "no": "5",
        "uraian": "Service Mobil Hyundai Stargazer",
        "anggaranText": "7,100,000,-",
        "realisasiText": "984,015",
        "sisaText": "6,115,985,-",
        "anggaranNum": 7100000,
        "realisasiNum": 984015,
        "sisaNum": 6115985
      },
      {
        "no": "6",
        "uraian": "Pajak Kendaraan Expander B 1718 ZOD",
        "anggaranText": "5.760.000",
        "realisasiText": "3.900.000",
        "sisaText": "1.860.000",
        "anggaranNum": 5760000,
        "realisasiNum": 3900000,
        "sisaNum": 1860000
      },
      {
        "no": "7",
        "uraian": "Tagihan Listrik bulan Agustus’26",
        "anggaranText": "177,640,097",
        "realisasiText": "14,366,320",
        "sisaText": "163,273,777",
        "anggaranNum": 177640097,
        "realisasiNum": 14366320,
        "sisaNum": 163273777
      },
      {
        "no": "6",
        "uraian": "Tagihan Telepon bulan Agustus’26",
        "anggaranText": "3,922,466",
        "realisasiText": "273,294",
        "sisaText": "3,649,172",
        "anggaranNum": 3922466,
        "realisasiNum": 273294,
        "sisaNum": 3649172
      },
      {
        "no": "7",
        "uraian": "Pembayaran Pajak Mobil P’Kamil",
        "anggaranText": "5,760,000,-",
        "realisasiText": "3,855,000,-",
        "sisaText": "1,905,000,-",
        "anggaranNum": 5760000,
        "realisasiNum": 3855000,
        "sisaNum": 1905000
      }
    ],
    "reportedBudgetTotalText": "35.916.029..",
    "reportedBudgetTotalNum": 35916029,
    "computedRealizationTotal": 39771029,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp. 35.916.029.",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN (3 – 8 AGUSTUS 2026)",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "MOU dengan Provider Bluebird",
        "targetSelesai": "15 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "2",
        "rencana": "Proses Mutasi Aset PC dan Tablet",
        "targetSelesai": "15 Agu 2026",
        "pic": "IT",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "3",
        "rencana": "Pembayaran Provider Antar Jemput Juli 2026",
        "targetSelesai": "11 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Penambahan Backup mesin foto copy",
        "targetSelesai": "11 Agu 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Penggantian mesin Laminating",
        "targetSelesai": "7 Agu 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetSelesai": "7 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "8",
        "rencana": "Service Mobil Hyundai Stargazer",
        "targetSelesai": "Aug 7, 2026",
        "pic": "Resource",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-4 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-5",
    "index": 4,
    "shortLabel": "M5",
    "weekTitle": "Minggu ke-5",
    "dateRange": "10-15 Agustus 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "18 Agustus 2026",
    "ringkasanEksekutif": "Selama minggu ke-5 (10 – 15 Agustus 2026), Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Pembelian Peralatan Laminating dan scan Barcode Lazmart untuk mengganti peralatan lama yang rusak",
      "Penambahan Backup Mesin Fotocopy untuk kelancaran proses fotocopy dengan tidak ada perubahan MOU.",
      "Proses Pengurusan BPKB kendaraan yang sudah lunas",
      "Uji Coba Aplikasi pencatatan Siswa untuk Team Security https://lss-monitoring.vercel.app"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Proses",
        "catatan": "Masih dalam tahap pembahasan 2 belah pihak terkait B2B MOU"
      },
      {
        "no": "2",
        "program": "Belanja Toko Lazmart",
        "targetMulai": "28 Jun 2026",
        "targetSelesai": "18 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Belanja bertahap"
      },
      {
        "no": "3",
        "program": "Proses Mutasi Aset PC dan Tablet",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "31 Jul 2026",
        "status": "Proses",
        "catatan": "Laporan final sudah di email 6 Agustus 2026, Surat kebutuhan dari yasmin sudah masuk, dan proposal sudah di update dan di email tgl 13 / 8/ 2026"
      },
      {
        "no": "4",
        "program": "Laporan Belanja ATK Lazmart TA 26/27",
        "targetMulai": "20 Jul 2026",
        "targetSelesai": "13 Agu 2026",
        "status": "Proses",
        "catatan": "Masih ada proses belanja yang belum selesai"
      },
      {
        "no": "5",
        "program": "Service Mobil Hyundai Stargazer (Pak Sayed)",
        "targetMulai": "5 Agu 2026",
        "targetSelesai": "15 Agu 2026",
        "status": "Selesai",
        "catatan": "selesai"
      },
      {
        "no": "6",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses Approval / persetujuan"
      },
      {
        "no": "7",
        "program": "Pembayaran Provider Antar Jemput Juli 2026",
        "targetMulai": "11 Agu 2026",
        "targetSelesai": "15 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Penambahan Backup mesin foto copy",
        "targetMulai": "11 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Penggantian mesin Laminating",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "15 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Masih ada calon provider yang belum mengajukan proposal terulis"
      },
      {
        "no": "11",
        "program": "Proses Administrasi Pengambilan BPKB Kendaraan Lazuardi di Maybank",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "15 Agu 2026",
        "status": "Proses",
        "catatan": "Tinggal proses pengambilan padssa Tanggal 19 Agustus 2026"
      },
      {
        "no": "12",
        "program": "Uji Coba Aplikasi Pencatatan Siswa di Security https://lss-monitoring.vercel.app",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "13",
        "program": "",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "15 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Pengambilan BPKB 3 unit kendaraan atas nama PT. Sarana Lazuardi Hayati Di Maybank membutuhkan kelengkapan administrasi dan kelengkapan berkas. Kendaraan yang selesai proses Leasing adalah",
      "Hyundai Stargazer (Mobil Pak Sayed)",
      "Mitsubishi Expander (Mobil Bu Lubna)",
      "Mitsubishi Expander (Mobil Bu Mahrukh)"
    ],
    "tindakLanjut": [
      "Administrasi pengambilan BPKB sudah diproses ke maybank. dan jadwal pengambilan tanggal 19 Agustus 2026"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran konsinyasi Sosro & Air Mineral",
        "anggaranText": "70,715,000",
        "realisasiText": "1,046,000",
        "sisaText": "69,669,000",
        "anggaranNum": 70715000,
        "realisasiNum": 1046000,
        "sisaNum": 69669000
      },
      {
        "no": "2",
        "uraian": "Pembayaran konsinyasi Sari Roti",
        "anggaranText": "44,302,200",
        "realisasiText": "1,488,450",
        "sisaText": "42,813,750",
        "anggaranNum": 44302200,
        "realisasiNum": 1488450,
        "sisaNum": 42813750
      },
      {
        "no": "3",
        "uraian": "Pembayaran Konsinyasi Pocari",
        "anggaranText": "51,552,900",
        "realisasiText": "2,687,100",
        "sisaText": "48,865,800",
        "anggaranNum": 51552900,
        "realisasiNum": 2687100,
        "sisaNum": 48865800
      },
      {
        "no": "4",
        "uraian": "Pembelian Baterai Handy Talky",
        "anggaranText": "1.400.000,-",
        "realisasiText": "240.000,-",
        "sisaText": "1.160.000,-",
        "anggaranNum": 1400000,
        "realisasiNum": 240000,
        "sisaNum": 1160000
      },
      {
        "no": "5",
        "uraian": "Pembelian Mesin Laminating",
        "anggaranText": "500.000,-",
        "realisasiText": "735.000,-",
        "sisaText": "-235.000,-",
        "anggaranNum": 500000,
        "realisasiNum": 735000,
        "sisaNum": -235000
      },
      {
        "no": "6",
        "uraian": "Klaim Pembayaran Makan Siang-Malam Security",
        "anggaranText": "38.745.000,-",
        "realisasiText": "1.302.000,-",
        "sisaText": "37.443.000,-",
        "anggaranNum": 38745000,
        "realisasiNum": 1302000,
        "sisaNum": 37443000
      },
      {
        "no": "7",
        "uraian": "Pembelian Mesin Barcode LazMart (Mengganti Mesin yang Lama)",
        "anggaranText": "3.500.000,-",
        "realisasiText": "360.000,-",
        "sisaText": "3.140.000,-",
        "anggaranNum": 3500000,
        "realisasiNum": 360000,
        "sisaNum": 3140000
      },
      {
        "no": "6",
        "uraian": "Pengajuan perbaikan Printer LIbrary (IT)",
        "anggaranText": "3.000.000",
        "realisasiText": "175.000",
        "sisaText": "2.825.000",
        "anggaranNum": 3000000,
        "realisasiNum": 175000,
        "sisaNum": 2825000
      },
      {
        "no": "7",
        "uraian": "Pengajuan Pengadaaan Kelengkapan Jaringan Internet (IT)",
        "anggaranText": "14.649.090",
        "realisasiText": "8.453.630",
        "sisaText": "6.195.460",
        "anggaranNum": 14649090,
        "realisasiNum": 8453630,
        "sisaNum": 6195460
      },
      {
        "no": "4",
        "uraian": "Pengajuan belanja 3 bulanan resources (Operasional)",
        "anggaranText": "346.311.888",
        "realisasiText": "42.073.386",
        "sisaText": "304.238.502",
        "anggaranNum": 346311888,
        "realisasiNum": 42073386,
        "sisaNum": 304238502
      }
    ],
    "reportedBudgetTotalText": "Rp58.080.566",
    "reportedBudgetTotalNum": 58080566,
    "computedRealizationTotal": 58560566,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp58.080.566",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "MOU dengan Provider Bluebird",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "2",
        "rencana": "Proses Mutasi Aset PC dan Tablet",
        "targetSelesai": "21 Agu 2026",
        "pic": "IT",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "3",
        "rencana": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "4",
        "rencana": "Pengambilan BPKB 3 kendaraan Operasional Lazuardi",
        "targetSelesai": "19 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "5",
        "rencana": "Pengurusan Renewal Asuransi Kendaraan yang selesai BPKB Nya",
        "targetSelesai": "28 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "7",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "8",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "9",
        "rencana": "Uji Coba Aplikasi “Lazuardi Security Manajemen System” https://lsms-lazuardi.vercel.app/",
        "targetSelesai": "21 Agu 2026",
        "pic": "Driver",
        "keterangan": "Proses lanjutan"
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-5 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-6",
    "index": 5,
    "shortLabel": "M6",
    "weekTitle": "Minggu ke-6",
    "dateRange": "17-22 Agustus 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "24 Agustus 2026",
    "ringkasanEksekutif": "Selama minggu ke-6 (17 – 22 Agustus 2026), Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Pengambilan BPKB 3 kendaraan Dinas sekolah selesai dan berkas asli sudah diserahkan ke Kepala Keuangan (Bu Rahmi) untuk disimpan di berangkas"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Proses",
        "catatan": "Belum ada tanggapan terkait MOU dari Pihak Buebird"
      },
      {
        "no": "2",
        "program": "Belanja Toko Lazmart",
        "targetMulai": "28 Jun 2026",
        "targetSelesai": "18 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Belanja bertahap"
      },
      {
        "no": "3",
        "program": "Proses Mutasi Aset PC dan Tablet",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "31 Jul 2026",
        "status": "Proses",
        "catatan": "Laporan final sudah di email 6 Agustus 2026, Surat kebutuhan dari yasmin sudah masuk, dan proposal sudah di update dan di email tgl 13 / 8/ 2026"
      },
      {
        "no": "4",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "Proses Approval / persetujuan dikirim Hard Copy tanggal 24/8/2026"
      },
      {
        "no": "5",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Prose penjadwalan tester makanan"
      },
      {
        "no": "6",
        "program": "Proses Pengambilan BPKB Kendaraan Lazuardi di Maybank",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "15 Agu 2026",
        "status": "Selesai",
        "catatan": "BPKB sudah diambil dan sudah diserahkan ke Finance / bu Rahmi tgl 21/8/26"
      },
      {
        "no": "7",
        "program": "Pengurusan Renewal Asuransi Kendaraan yang selesai BPKB Nya",
        "targetMulai": "24 Agu 2026",
        "targetSelesai": "3 Sep 2026",
        "status": "Proses",
        "catatan": "Menunggu penawaran dari pihak asuransi Bumi Putera"
      },
      {
        "no": "8",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Uji Coba Aplikasi “Lazuardi Security Manajemen System” https://lsms-lazuardi.vercel.app/",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "4 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Cut Off tagihan karyawan Periode 22 Juli-23 Agustus 2026",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "24 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Meeting Online bersama sekolah Mitra terkait antar jemput",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "21 Agu 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "12",
        "program": "Belanja Operasional Resources 3 bulanan",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "7 Okt 2026",
        "status": "Proses",
        "catatan": ""
      }
    ],
    "kendala": [],
    "tindakLanjut": [],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran Konsinyasi Sosro & Air",
        "anggaranText": "70,715,000",
        "realisasiText": "1,046,000",
        "sisaText": "69,669,000",
        "anggaranNum": 70715000,
        "realisasiNum": 1046000,
        "sisaNum": 69669000
      },
      {
        "no": "2",
        "uraian": "Pembayaran Konsinyasi Pocari",
        "anggaranText": "51,552,900",
        "realisasiText": "2,687,100",
        "sisaText": "48,865,800",
        "anggaranNum": 51552900,
        "realisasiNum": 2687100,
        "sisaNum": 48865800
      },
      {
        "no": "3",
        "uraian": "Pembayaran Konsinyasi Sari Roti",
        "anggaranText": "44,302,200",
        "realisasiText": "1,488,450",
        "sisaText": "42,813,750",
        "anggaranNum": 44302200,
        "realisasiNum": 1488450,
        "sisaNum": 42813750
      },
      {
        "no": "4",
        "uraian": "Gaji Security BCP bulan Agustus’26",
        "anggaranText": "306.720.000,-",
        "realisasiText": "32.883.000,-",
        "sisaText": "273.837.000,-",
        "anggaranNum": 306720000,
        "realisasiNum": 32883000,
        "sisaNum": 273837000
      },
      {
        "no": "5",
        "uraian": "Pembayaran Internet bulan Agustus’26 via Icon Plus",
        "anggaranText": "221.190.000,-",
        "realisasiText": "20.010.000,-",
        "sisaText": "201.180.000,-",
        "anggaranNum": 221190000,
        "realisasiNum": 20010000,
        "sisaNum": 201180000
      }
    ],
    "reportedBudgetTotalText": "Rp5.221.550",
    "reportedBudgetTotalNum": 5221550,
    "computedRealizationTotal": 58114550,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp5.221.550",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "MOU dengan Provider Bluebird",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "2",
        "rencana": "Proses Mutasi Aset PC dan Tablet",
        "targetSelesai": "21 Agu 2026",
        "pic": "IT",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "3",
        "rencana": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Prosees Lanjutan tester makanan"
      },
      {
        "no": "4",
        "rencana": "Pengurusan Renewal Asuransi Kendaraan yang selesai BPKB Nya",
        "targetSelesai": "28 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "5",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "7",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "8",
        "rencana": "Stock Opname Seragam Siswa",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "9",
        "rencana": "Pengiriman Bahan dan seragam ke sekolah Mitra (setelah pembayaran)",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "10",
        "rencana": "Pembayaran Tagihan Internet Bulan Agustus",
        "targetSelesai": "26 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-6 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-7",
    "index": 6,
    "shortLabel": "M7",
    "weekTitle": "Minggu ke-7",
    "dateRange": "26 Agustus - 5 September 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "7 September 2026",
    "ringkasanEksekutif": "Selama minggu ke-7 (26 Agustus - 5 September 2026), Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Pengiriman bahan seragam siswa ke Sekolah Mitra",
      "Persetujuan Mutasi Asset IT, tinggal pelaksanaan mutasi dan lelang"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Proses",
        "catatan": "Menunggu balasan riview dari Blubird"
      },
      {
        "no": "2",
        "program": "Belanja Toko Lazmart",
        "targetMulai": "28 Jun 2026",
        "targetSelesai": "18 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Belanja bertahap"
      },
      {
        "no": "3",
        "program": "Proses Mutasi Aset PC dan Tablet (Eksekusi Mutasi dan lelang)",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "31 Jul 2026",
        "status": "Proses",
        "catatan": "Proses Pengambilan Unit Oleh Yasmin dan Lelang"
      },
      {
        "no": "4",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "Akan diajukan proposal Laptop yang akan di gunakan"
      },
      {
        "no": "5",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "6",
        "program": "Pengurusan Renewal Asuransi Kendaraan yang selesai BPKB Nya",
        "targetMulai": "24 Agu 2026",
        "targetSelesai": "3 Sep 2026",
        "status": "Proses",
        "catatan": "Catatan : Asuransi Kendaraan yang sudah selesai Leasing tidak ada budget di APBS 26/27"
      },
      {
        "no": "7",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Proses",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "8",
        "program": "Belanja Operasional Resources 3 bulanan",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "7 Okt 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Stock Opname Seragam Siswa",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "11 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Pengiriman Bahan dan seragam ke sekolah Mitra (setelah pembayaran)",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "1 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Pembayaran Tagihan Internet Bulan Agustus",
        "targetMulai": "26 Agu 2026",
        "targetSelesai": "7 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Untuk Renewal Asuransi kendaraan yang proses leasingnya sudah selesai (1 Mobil Hyundai dan 1 Mobil Stargazer) budget di APBS nya tidak tercatat, Sehingga belum bisa diajukan untuk proses renewalnya"
    ],
    "tindakLanjut": [
      "Berkomunikasi dengan team keuangan, apakah Bisa diajukan. (Belum ada keputusan)"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pengajuan Belanja Rutin Lazmart Periode September-Oktober 2026",
        "anggaranText": "407,972,000",
        "realisasiText": "35,245,300",
        "sisaText": "372,726,700",
        "anggaranNum": 407972000,
        "realisasiNum": 35245300,
        "sisaNum": 372726700
      },
      {
        "no": "2",
        "uraian": "Pembayaran Barang Titipan Lazmart",
        "anggaranText": "59,052,000",
        "realisasiText": "1,410,000",
        "sisaText": "57,642,000",
        "anggaranNum": 59052000,
        "realisasiNum": 1410000,
        "sisaNum": 57642000
      },
      {
        "no": "3",
        "uraian": "Pembayaran Konsinyasi Sari Roti",
        "anggaranText": "41,267,100",
        "realisasiText": "1,564,850",
        "sisaText": "39,702,250",
        "anggaranNum": 41267100,
        "realisasiNum": 1564850,
        "sisaNum": 39702250
      },
      {
        "no": "4",
        "uraian": "Pembayaran Pajak Mobil Hyundai",
        "anggaranText": "5.760.000,-",
        "realisasiText": "3.530.000,-",
        "sisaText": "2.230.000,-",
        "anggaranNum": 5760000,
        "realisasiNum": 3530000,
        "sisaNum": 2230000
      },
      {
        "no": "5",
        "uraian": "Pembelian Token Listrik Sept’26",
        "anggaranText": "62.330.800,-",
        "realisasiText": "5.532.300,-",
        "sisaText": "56.798.500,-",
        "anggaranNum": 62330800,
        "realisasiNum": 5532300,
        "sisaNum": 56798500
      }
    ],
    "reportedBudgetTotalText": "Rp38,220,150",
    "reportedBudgetTotalNum": 38220150,
    "computedRealizationTotal": 47282450,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = 38,220,150",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "MOU dengan Provider Bluebird",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "2",
        "rencana": "Proses Mutasi Aset PC dan Tablet",
        "targetSelesai": "21 Agu 2026",
        "pic": "IT",
        "keterangan": "Proses Mutasi dan Lelang"
      },
      {
        "no": "3",
        "rencana": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "4",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "5",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "7",
        "rencana": "Stock Opname Seragam Siswa",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "8",
        "rencana": "Pengiriman Seragam Ibn Sina",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "9",
        "rencana": "Pelunasan Seragam PO 2 dan Mitra Ibn Sina",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "10",
        "rencana": "Uji Coba Portal Resources",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "11",
        "rencana": "",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-7 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-8",
    "index": 7,
    "shortLabel": "M8",
    "weekTitle": "Minggu ke-8",
    "dateRange": "5-12 September 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "14 September 2026",
    "ringkasanEksekutif": "Selama minggu ke-8 (5-12 September 2026), Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Renewal Asuransi Kendaraan"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Proses",
        "catatan": "Menunggu balasan riview dari Blubird"
      },
      {
        "no": "2",
        "program": "Belanja Toko Lazmart",
        "targetMulai": "28 Jun 2026",
        "targetSelesai": "18 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Belanja bertahap"
      },
      {
        "no": "3",
        "program": "Proses Mutasi Aset PC dan Tablet (Eksekusi Mutasi dan lelang)",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "31 Jul 2026",
        "status": "Proses",
        "catatan": "Proses Pengambilan Unit Oleh Yasmin sudah selesai dan Lelang akan di proses selanjutnya target lelang selesai tanggal 18 September 26"
      },
      {
        "no": "4",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim"
      },
      {
        "no": "5",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "6",
        "program": "Pengurusan Renewal Asuransi Kendaraan yang selesai BPKB Nya",
        "targetMulai": "24 Agu 2026",
        "targetSelesai": "3 Sep 2026",
        "status": "Selesai",
        "catatan": "Catatan : Asuransi Kendaraan yang sudah selesai Leasing tidak ada budget di APBS 26/27"
      },
      {
        "no": "7",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Proses",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "8",
        "program": "Belanja Operasional Resources 3 bulanan",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "7 Okt 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Stock Opname Seragam Siswa",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Proses",
        "catatan": "Target Stok Opname 30 September"
      },
      {
        "no": "10",
        "program": "Pembayaran Pajak Mobil Hyundai",
        "targetMulai": "5.760.000,-",
        "targetSelesai": "10 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Rekap pembayaran antar jemput ke provider",
        "targetMulai": "7 Sep 2026",
        "targetSelesai": "10 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [],
    "tindakLanjut": [],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran Provider AJ Agustus 2026",
        "anggaranText": "Rp1,034,104,930",
        "realisasiText": "Rp 79,975,948",
        "sisaText": "Rp 954,128,982",
        "anggaranNum": 1034104930,
        "realisasiNum": 79975948,
        "sisaNum": 954128982
      },
      {
        "no": "2",
        "uraian": "Pembayaran Konsinyasi Sosro & Air Mineral",
        "anggaranText": "Rp 41,267,100",
        "realisasiText": "Rp 692,000",
        "sisaText": "Rp 40,575,100",
        "anggaranNum": 41267100,
        "realisasiNum": 692000,
        "sisaNum": 40575100
      },
      {
        "no": "3",
        "uraian": "Pembayaran Konsinyasi Pocari",
        "anggaranText": "Rp 46,178,700",
        "realisasiText": "Rp 2,687,100",
        "sisaText": "Rp 43,491,600",
        "anggaranNum": 46178700,
        "realisasiNum": 2687100,
        "sisaNum": 43491600
      },
      {
        "no": "4",
        "uraian": "Pembayaran Konsinyasi Sari Roti",
        "anggaranText": "Rp 39,702,250",
        "realisasiText": "Rp 1,412,550",
        "sisaText": "Rp 38,289,700",
        "anggaranNum": 39702250,
        "realisasiNum": 1412550,
        "sisaNum": 38289700
      },
      {
        "no": "5",
        "uraian": "Deposit Bahan Seragam Siswa via Rima",
        "anggaranText": "Rp 348.541.640",
        "realisasiText": "Rp 63.274.720",
        "sisaText": "Rp 285.266.920",
        "anggaranNum": 348541640,
        "realisasiNum": 63274720,
        "sisaNum": 285266920
      },
      {
        "no": "6",
        "uraian": "Pelunasan PO 2 Seragam Cinere",
        "anggaranText": "Rp 350.000.000",
        "realisasiText": "Rp 1.458.360",
        "sisaText": "Rp 348.541.640",
        "anggaranNum": 350000000,
        "realisasiNum": 1458360,
        "sisaNum": 348541640
      },
      {
        "no": "7",
        "uraian": "Pembayaran Listrik bulan September’26",
        "anggaranText": "Rp 163.273.777",
        "realisasiText": "Rp 16.407.475",
        "sisaText": "Rp 146.866.302",
        "anggaranNum": 163273777,
        "realisasiNum": 16407475,
        "sisaNum": 146866302
      },
      {
        "no": "8",
        "uraian": "Pembayaran Telepon bulan September’26",
        "anggaranText": "Rp. 3.649.172",
        "realisasiText": "Rp. 292.977",
        "sisaText": "Rp 3,356,195",
        "anggaranNum": 3649172,
        "realisasiNum": 292977,
        "sisaNum": 3356195
      }
    ],
    "reportedBudgetTotalText": "Rp84,767,598",
    "reportedBudgetTotalNum": 84767598,
    "computedRealizationTotal": 166201130,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = 38,220,150",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "MOU dengan Provider Bluebird",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "2",
        "rencana": "Proses Mutasi Aset PC dan Tablet",
        "targetSelesai": "21 Agu 2026",
        "pic": "IT",
        "keterangan": "Proses Mutasi dan Lelang"
      },
      {
        "no": "3",
        "rencana": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "4",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "5",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "7",
        "rencana": "Stock Opname Seragam Siswa",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "8",
        "rencana": "Pengiriman Seragam Ibn Sina",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "9",
        "rencana": "Pelunasan Seragam PO 2 dan Mitra Ibn Sina",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "10",
        "rencana": "Uji Coba Portal Resources",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "11",
        "rencana": "Cut Off Tagihan Karyawan",
        "targetSelesai": "22 Sep 2026",
        "pic": "Lazmart",
        "keterangan": "Proses lanjutan"
      },
      {
        "no": "12",
        "rencana": "Perbaikan AC Kendaraan",
        "targetSelesai": "Tanggal",
        "pic": "Resource",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-8 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-9",
    "index": 8,
    "shortLabel": "M9",
    "weekTitle": "Minggu ke-9",
    "dateRange": "14-19 September 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "21 September 2026",
    "ringkasanEksekutif": "Selama minggu ke-9 (14-19 September 2026), Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Uji Coba Portal Layanan Resources (fotocopy, laminating dan Air Galon) https://resources-room-management.vercel.app/"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Proses",
        "catatan": "Menunggu balasan riview dari Blubird"
      },
      {
        "no": "2",
        "program": "Belanja Toko Lazmart",
        "targetMulai": "28 Jun 2026",
        "targetSelesai": "18 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Belanja bertahap"
      },
      {
        "no": "3",
        "program": "Proses Mutasi Aset PC dan Tablet (Eksekusi Mutasi dan lelang)",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "31 Jul 2026",
        "status": "Proses",
        "catatan": "Proses Pengambilan Unit Oleh Yasmin sudah selesai dan Lelang akan di proses selanjutnya target lelang selesai tanggal 18 September 26"
      },
      {
        "no": "4",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim"
      },
      {
        "no": "5",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "6",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Proses",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "7",
        "program": "Belanja Operasional Resources 3 bulanan",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "7 Okt 2026",
        "status": "Proses",
        "catatan": "Proses pengadaan"
      },
      {
        "no": "8",
        "program": "Stock Opname Seragam Siswa",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Proses",
        "catatan": "Target Stok Opname 30 September"
      },
      {
        "no": "9",
        "program": "Pengiriman Seragam Ibn Sina",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "23 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Pelunasan Seragam PO 2 dan Mitra Ibn Sina",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Uji Coba Portal Resources",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Proses",
        "catatan": "Uji Penggunaan"
      },
      {
        "no": "12",
        "program": "Cut Off Tagihan Karyawan",
        "targetMulai": "22 Sep 2026",
        "targetSelesai": "19 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "13",
        "program": "Perbaikan AC Kendaraan",
        "targetMulai": "19 Sep 2026",
        "targetSelesai": "19 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "14",
        "program": "Perbaikan Mobil Xenia",
        "targetMulai": "19 Sep 2026",
        "targetSelesai": "19 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Ac seluruh kendaraan lazuardi memerlukan service",
      "Mobil Xenia terkendala pada bagian kopling dan kaki kaki"
    ],
    "tindakLanjut": [
      "AC Seluruh Kendaraan diservice dengan pembersihan dan penambahan freon jika diperlukan",
      "Mobil xenia harus service pada bagian kopling dan kaki kaki, service selesai dilaknsakan pada hari jumat-sabtu, karena sangat medesak harus diperbaiki supaya tidak membahayakan."
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Service Mobil Operasional (Daihatsu Xenia)",
        "anggaranText": "5.050.000,-",
        "realisasiText": "3.410.000,-",
        "sisaText": "1.640.000,-",
        "anggaranNum": 5050000,
        "realisasiNum": 3410000,
        "sisaNum": 1640000
      },
      {
        "no": "2",
        "uraian": "Pengadaan masker KN 95",
        "anggaranText": "700.000",
        "realisasiText": "2.220.000",
        "sisaText": "-1.520.000",
        "anggaranNum": 700000,
        "realisasiNum": 2220000,
        "sisaNum": -1520000
      },
      {
        "no": "3",
        "uraian": "Service Ac Seluruh Kendaraan",
        "anggaranText": "4.800.000",
        "realisasiText": "2.100.000",
        "sisaText": "2.700.000",
        "anggaranNum": 4800000,
        "realisasiNum": 2100000,
        "sisaNum": 2700000
      },
      {
        "no": "4",
        "uraian": "Gaji Security PT. Bina Cakra Persada (BCP) bulan September 2026",
        "anggaranText": "273.837.000",
        "realisasiText": "32.883.000",
        "sisaText": "240.954.000",
        "anggaranNum": 273837000,
        "realisasiNum": 32883000,
        "sisaNum": 240954000
      },
      {
        "no": "5",
        "uraian": "Konsinyasi 11 September 26",
        "anggaranText": "85,880,950",
        "realisasiText": "4.099.650",
        "sisaText": "81,781,300",
        "anggaranNum": 85880950,
        "realisasiNum": 4099650,
        "sisaNum": 81781300
      },
      {
        "no": "6",
        "uraian": "Service AC Mobil Operasional dan Mobil Antar Jemput 2026",
        "anggaranText": "4.800.000,-",
        "realisasiText": "2.100.000,-",
        "sisaText": "2.700.000,-",
        "anggaranNum": 4800000,
        "realisasiNum": 2100000,
        "sisaNum": 2700000
      },
      {
        "no": "7",
        "uraian": "Pengadaan Masker KN-95",
        "anggaranText": "700.000,-",
        "realisasiText": "2.220.000,-",
        "sisaText": "-1.520.000,-",
        "anggaranNum": 700000,
        "realisasiNum": 2220000,
        "sisaNum": -1520000
      }
    ],
    "reportedBudgetTotalText": "Rp44.712.650.",
    "reportedBudgetTotalNum": 44712650,
    "computedRealizationTotal": 49032650,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = 44.712.650.",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "MOU dengan Provider Bluebird",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "2",
        "rencana": "Proses Mutasi Aset PC dan Tablet",
        "targetSelesai": "21 Agu 2026",
        "pic": "IT",
        "keterangan": "Proses Mutasi dan Lelang"
      },
      {
        "no": "3",
        "rencana": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "4",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Stock Opname Seragam Siswa",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Uji Coba Portal Resources",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Cut Off Tagihan Karyawan",
        "targetSelesai": "22 Sep 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "10",
        "rencana": "Meeting Design Team",
        "targetSelesai": "23 Sep 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "11",
        "rencana": "Pengajuan PBB 2026",
        "targetSelesai": "22 Sep 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "12",
        "rencana": "Pengajuan Chat GPT busines",
        "targetSelesai": "22 Sep 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "13",
        "rencana": "Pengajuan produksi Map Raport SMP",
        "targetSelesai": "23 Sep 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "14",
        "rencana": "Pengiriman Tarif Antar Jemput Oktober 2026",
        "targetSelesai": "Sep 25, 2026",
        "pic": "Lazmart",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-9 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-10",
    "index": 9,
    "shortLabel": "M10",
    "weekTitle": "Minggu ke-10",
    "dateRange": "21-26 September 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "28 September 2026",
    "ringkasanEksekutif": "Selama minggu ke-10 (21-26 September 2026), Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Training penggunaan aplikasi pencatatan siswa oleh security https://lss-monitoring.vercel.app/",
      "Training Penggunaan Palikasi Manajemen Security https://lsms-lazuardi.vercel.app/",
      "Rfreshment PSB untuk team security"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Proses",
        "catatan": "Menunggu balasan riview dari Blubird"
      },
      {
        "no": "2",
        "program": "Belanja Toko Lazmart",
        "targetMulai": "28 Jun 2026",
        "targetSelesai": "18 Sep 2026",
        "status": "Selesai",
        "catatan": "Proses Belanja bertahap"
      },
      {
        "no": "3",
        "program": "Proses Mutasi Aset PC dan Tablet (Eksekusi Mutasi dan lelang)",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "31 Jul 2026",
        "status": "Proses",
        "catatan": "Proses Pengambilan Unit Oleh Yasmin sudah selesai dan Lelang akan di proses selanjutnya target lelang selesai tanggal 18 September 26"
      },
      {
        "no": "4",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "5",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "6",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Proses",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "7",
        "program": "Belanja Operasional Resources 3 bulanan",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "7 Okt 2026",
        "status": "Proses",
        "catatan": "Proses pengadaan"
      },
      {
        "no": "8",
        "program": "Stock Opname Seragam Siswa",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Proses",
        "catatan": "Target Stok Opname 30 September"
      },
      {
        "no": "9",
        "program": "Uji Coba Portal Resources",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Selesai",
        "catatan": "Mulai Digunakan"
      },
      {
        "no": "10",
        "program": "Cut Off Tagihan Karyawan",
        "targetMulai": "22 Sep 2026",
        "targetSelesai": "22 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Meeting Design Team",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "12",
        "program": "Pengajuan PBB 2026",
        "targetMulai": "22 Sep 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "13",
        "program": "Pengajuan Chat GPT busines",
        "targetMulai": "22 Sep 2026",
        "targetSelesai": "23 Sep 2026",
        "status": "Review",
        "catatan": "Proposal sudah dikirimkan menunggu Review"
      },
      {
        "no": "14",
        "program": "Pengajuan produksi Map Raport SMP",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "25 Sep 2026",
        "status": "Review",
        "catatan": "proposal Sudah diajukan"
      },
      {
        "no": "15",
        "program": "Pengiriman Tarif Antar Jemput Oktober 2026",
        "targetMulai": "Sep 25, 2026",
        "targetSelesai": "28 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "16",
        "program": "Pengukuran Seragam Siswa Baru",
        "targetMulai": "Sep 26, 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "17",
        "program": "Training Aplikasi Security dan Refreshment informasi PSB",
        "targetMulai": "Sep 26, 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "18",
        "program": "Renewal Assuransi Kebakaran, kebongkaran dan kendaraan",
        "targetMulai": "Sep 25, 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Pendataan barang"
      },
      {
        "no": "19",
        "program": "",
        "targetMulai": "Sep 25, 2026",
        "targetSelesai": "19 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Kondisi kendaraan lama Veloz dan xenia sering bermasalah dan performanya menurun."
    ],
    "tindakLanjut": [
      "Perlu dipikirkan penggantian unit baru"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran provider kantin lazmart",
        "anggaranText": "NON APBS",
        "realisasiText": "17,651,000",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 17651000,
        "sisaNum": null
      },
      {
        "no": "2",
        "uraian": "Pembayaran pelunasan cetakan buku penunjang TA 26/27",
        "anggaranText": "50,000,000",
        "realisasiText": "15,948,750",
        "sisaText": "34,051,250",
        "anggaranNum": 50000000,
        "realisasiNum": 15948750,
        "sisaNum": 34051250
      },
      {
        "no": "3",
        "uraian": "Pembayaran cetakan buku exercise beginner",
        "anggaranText": "34,051,250",
        "realisasiText": "1,275,000",
        "sisaText": "32,776,250",
        "anggaranNum": 34051250,
        "realisasiNum": 1275000,
        "sisaNum": 32776250
      },
      {
        "no": "4",
        "uraian": "Pembayaran konsinyasi lazmart",
        "anggaranText": "83,316,900",
        "realisasiText": "4,452,100",
        "sisaText": "78,864,800",
        "anggaranNum": 83316900,
        "realisasiNum": 4452100,
        "sisaNum": 78864800
      },
      {
        "no": "5",
        "uraian": "Pembayaran Pajak Mobil Xpander B 1163 ZOB",
        "anggaranText": "4.045.300,-",
        "realisasiText": "3.934.900,-",
        "sisaText": "110.400,-",
        "anggaranNum": 4045300,
        "realisasiNum": 3934900,
        "sisaNum": 110400
      },
      {
        "no": "6",
        "uraian": "Pembayaran Tagihan Sewa Mesin Fotocopy",
        "anggaranText": "20.291.402,-",
        "realisasiText": "2.417.691,-",
        "sisaText": "17.873.711,-",
        "anggaranNum": 20291402,
        "realisasiNum": 2417691,
        "sisaNum": 17873711
      },
      {
        "no": "7",
        "uraian": "Pembayaran Tagihan Internet Icon Plus Periode 01 - 30 September 2026",
        "anggaranText": "201.180.000,-",
        "realisasiText": "20.010.000,-",
        "sisaText": "181.170.000,-",
        "anggaranNum": 201180000,
        "realisasiNum": 20010000,
        "sisaNum": 181170000
      },
      {
        "no": "8",
        "uraian": "Pembayaran Makan Siang-Malam Security",
        "anggaranText": "34.671.000,-",
        "realisasiText": "1.302.000,-",
        "sisaText": "33.369.000,-",
        "anggaranNum": 34671000,
        "realisasiNum": 1302000,
        "sisaNum": 33369000
      },
      {
        "no": "9",
        "uraian": "Pembayaran Pelunasan Cetakan 2026 / 2027",
        "anggaranText": "34.337.500",
        "realisasiText": "22.319.500",
        "sisaText": "12.018.000",
        "anggaranNum": 34337500,
        "realisasiNum": 22319500,
        "sisaNum": 12018000
      }
    ],
    "reportedBudgetTotalText": "Rp89.310.941",
    "reportedBudgetTotalNum": 89310941,
    "computedRealizationTotal": 89310941,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp89.310.941",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "MOU dengan Provider Bluebird",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "2",
        "rencana": "Proses Mutasi Aset PC dan Tablet",
        "targetSelesai": "21 Agu 2026",
        "pic": "IT",
        "keterangan": "Proses Mutasi dan Lelang"
      },
      {
        "no": "3",
        "rencana": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "4",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Stock Opname Seragam Siswa",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Meeting Design Team",
        "targetSelesai": "23 Sep 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Pengajuan PBB 2026",
        "targetSelesai": "22 Sep 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "10",
        "rencana": "Pengajuan pembayaran provider antar jemput periode september 2026",
        "targetSelesai": "7 Okt 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "11",
        "rencana": "Meeting bersama Team care untuk Lazmart dan Kantin",
        "targetSelesai": "7 Okt 2026",
        "pic": "Lazmart",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-10 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-11",
    "index": 10,
    "shortLabel": "M11",
    "weekTitle": "Minggu ke-11",
    "dateRange": "28 September - 3 Oktober 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "5 Oktober 2026",
    "ringkasanEksekutif": "Selama minggu ke-11, 28 September - 3 Oktober 2026, Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Training penggunaan aplikasi pencatatan siswa oleh security https://lss-monitoring.vercel.app/",
      "Training Penggunaan Palikasi Manajemen Security https://lsms-lazuardi.vercel.app/",
      "Rfreshment PSB untuk team security"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Pending",
        "catatan": "Menunggu balasan riview dari Blubird"
      },
      {
        "no": "3",
        "program": "Proses Mutasi Aset PC dan Tablet (Eksekusi Mutasi dan lelang)",
        "targetMulai": "27 Jul 2026",
        "targetSelesai": "31 Jul 2026",
        "status": "Selesai",
        "catatan": "Proses Pengambilan Unit Oleh Yasmin sudah selesai dan Lelang akan di proses selanjutnya target lelang selesai tanggal 18 September 26"
      },
      {
        "no": "4",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "5",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "6",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Proses",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "7",
        "program": "Belanja Operasional Resources 3 bulanan",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "7 Okt 2026",
        "status": "Selesai",
        "catatan": "Proses pengadaan"
      },
      {
        "no": "8",
        "program": "Stock Opname Seragam Siswa",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Selesai",
        "catatan": "Target Stok Opname 30 September"
      },
      {
        "no": "9",
        "program": "Meeting Design Team",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Pengajuan PBB 2026",
        "targetMulai": "22 Sep 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Pengajuan Chat GPT busines",
        "targetMulai": "22 Sep 2026",
        "targetSelesai": "23 Sep 2026",
        "status": "Selesai",
        "catatan": "Proposal sudah dikirimkan menunggu Review"
      },
      {
        "no": "12",
        "program": "Pengajuan produksi Map Raport SMP",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "25 Sep 2026",
        "status": "Selesai",
        "catatan": "proposal Sudah diajukan"
      },
      {
        "no": "13",
        "program": "Renewal Assuransi Kebakaran, kebongkaran dan kendaraan",
        "targetMulai": "Sep 25, 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Pendataan barang"
      },
      {
        "no": "14",
        "program": "Pembayaran PBB 2026",
        "targetMulai": "22 Sep 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "15",
        "program": "Pengajuan pembayaran provider antar jemput periode september 2026",
        "targetMulai": "1 Okt 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "16",
        "program": "Meeting bersama Team care untuk Lazmart dan Kantin",
        "targetMulai": "1 Okt 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "17",
        "program": "Pengajuan pembayaran provider antar jemput periode september 2026",
        "targetMulai": "7 Okt 2026",
        "targetSelesai": "9 Okt 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "18",
        "program": "Pemasangan Dashboard CCTV Provider Antar Jemput",
        "targetMulai": "9 Okt 2026",
        "targetSelesai": "10 Okt 2026",
        "status": "Proses",
        "catatan": "Proses penjadwalan armada yang akan dipasang kamera dashboard"
      },
      {
        "no": "18",
        "program": "",
        "targetMulai": "Sep 25, 2026",
        "targetSelesai": "19 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Kondisi kendaraan lama Veloz dan xenia sering bermasalah dan performanya menurun."
    ],
    "tindakLanjut": [
      "Perlu dipikirkan penggantian unit baru"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran Konsinyasi",
        "anggaranText": "112,384,700",
        "realisasiText": "3,701,750",
        "sisaText": "108,682,950",
        "anggaranNum": 112384700,
        "realisasiNum": 3701750,
        "sisaNum": 108682950
      },
      {
        "no": "2",
        "uraian": "Pembelian Token bulan Oktober’26",
        "anggaranText": "Rp. 56.799.600,-",
        "realisasiText": "Rp. 5.531.200,-",
        "sisaText": "Rp. 51.268.400,-",
        "anggaranNum": 56799600,
        "realisasiNum": 5531200,
        "sisaNum": 51268400
      },
      {
        "no": "3",
        "uraian": "Pembayaran Makan Security Periode 21 September - 5 Oktober 2026",
        "anggaranText": "Rp. 33.369.000,-",
        "realisasiText": "Rp. 1.302.000,-",
        "sisaText": "Rp. 32.067.000,-",
        "anggaranNum": 33369000,
        "realisasiNum": 1302000,
        "sisaNum": 32067000
      },
      {
        "no": "4",
        "uraian": "Pembayaran PBB All 2026",
        "anggaranText": "Rp. 48.000.000,-",
        "realisasiText": "Rp. 39.680.290,-",
        "sisaText": "Rp. 8.319.710,-",
        "anggaranNum": 48000000,
        "realisasiNum": 39680290,
        "sisaNum": 8319710
      },
      {
        "no": "5",
        "uraian": "Pembayaran Chat GPT Business 2026",
        "anggaranText": "Rp. 19.475.698,-",
        "realisasiText": "Rp. 3.994.425,-",
        "sisaText": "Rp. 15.481.273,-",
        "anggaranNum": 19475698,
        "realisasiNum": 3994425,
        "sisaNum": 15481273
      }
    ],
    "reportedBudgetTotalText": "Rp89.310.941",
    "reportedBudgetTotalNum": 89310941,
    "computedRealizationTotal": 54209665,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp89.310.941",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "MOU dengan Provider Bluebird",
        "targetSelesai": "21 Agu 2026",
        "pic": "Resource",
        "keterangan": "Proses Lanjutan"
      },
      {
        "no": "2",
        "rencana": "Proses Mutasi Aset PC dan Tablet",
        "targetSelesai": "21 Agu 2026",
        "pic": "IT",
        "keterangan": "Proses Mutasi dan Lelang"
      },
      {
        "no": "3",
        "rencana": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "4",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Meeting Design Team",
        "targetSelesai": "23 Sep 2026",
        "pic": "All Team GA",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Pengajuan Renewal asuransi",
        "targetSelesai": "9 Okt 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Setting Akun Chat GPT Business",
        "targetSelesai": "9 Okt 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "10",
        "rencana": "Pemasangan Dash Cam di kendaraan antar jemput",
        "targetSelesai": "9 Okt 2026",
        "pic": "Lazmart",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-11 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-12",
    "index": 11,
    "shortLabel": "M12",
    "weekTitle": "Minggu ke-12",
    "dateRange": "5 - 10 Oktober 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "5 Oktober 2026",
    "ringkasanEksekutif": "Selama minggu ke-12, 5-10 Oktober 2026, Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Migrasi Chat GPT Plus ke Chat GPT Business selesai dilaksanakan"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Pending",
        "catatan": "Menunggu balasan riview dari Blubird"
      },
      {
        "no": "2",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "3",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "4",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Pending",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "5",
        "program": "Meeting Design Team",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "6",
        "program": "Renewal Assuransi Kebakaran, kebongkaran dan kendaraan",
        "targetMulai": "Sep 25, 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Pendataan barang"
      },
      {
        "no": "7",
        "program": "Pembayaran PBB 2026",
        "targetMulai": "22 Sep 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Pengajuan pembayaran provider antar jemput periode september 2026",
        "targetMulai": "1 Okt 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Pemasangan Dashboard CAmera Provider Antar Jemput",
        "targetMulai": "9 Okt 2026",
        "targetSelesai": "10 Okt 2026",
        "status": "Proses",
        "catatan": "Proses penjadwalan armada yang akan dipasang kamera dashboard"
      },
      {
        "no": "10",
        "program": "Setting Akun Chat GPT Business",
        "targetMulai": "9 Okt 2026",
        "targetSelesai": "8 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "",
        "targetMulai": "Sep 25, 2026",
        "targetSelesai": "19 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Kondisi kendaraan lama Veloz dan xenia sering bermasalah dan performanya menurun."
    ],
    "tindakLanjut": [
      "Perlu dipikirkan penggantian unit baru"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran Listrik Bulan Oktober 26",
        "anggaranText": "146.866.302",
        "realisasiText": "18.788..239",
        "sisaText": "128.078.063",
        "anggaranNum": 146866302,
        "realisasiNum": 18788239,
        "sisaNum": 128078063
      },
      {
        "no": "2",
        "uraian": "pembayaran Telepon bulan Oktober 26",
        "anggaranText": "3.356.195",
        "realisasiText": "246,178",
        "sisaText": "3.072.017",
        "anggaranNum": 3356195,
        "realisasiNum": 246178,
        "sisaNum": 3072017
      }
    ],
    "reportedBudgetTotalText": "Rp19.034.417",
    "reportedBudgetTotalNum": 19034417,
    "computedRealizationTotal": 19034417,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp. 19.034.417",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "2",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Meeting Design Team",
        "targetSelesai": "23 Sep 2026",
        "pic": "All Team GA",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Pengajuan Renewal asuransi",
        "targetSelesai": "9 Okt 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Setting Akun Chat GPT Business",
        "targetSelesai": "9 Okt 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Pemasangan Dash Cam di kendaraan antar jemput",
        "targetSelesai": "9 Okt 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Meeting bersama Unit care Tentang Kondisi darurat Medis",
        "targetSelesai": "12 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Pengiriman cetakan Ke Sekolah Mitra",
        "targetSelesai": "15 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "10",
        "rencana": "MOU dengan Indah Logistik terkait pengiriman barang ke luar kota",
        "targetSelesai": "9 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-12 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-13",
    "index": 12,
    "shortLabel": "M13",
    "weekTitle": "Minggu ke-13",
    "dateRange": "12 - 17 Oktober 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "5 Oktober 2026",
    "ringkasanEksekutif": "Selama minggu ke-13 | 12 - 17 Oktober 2026, Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Migrasi Chat GPT Plus ke Chat GPT Business selesai dilaksanakan"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Pending",
        "catatan": "Menunggu balasan riview dari Blubird"
      },
      {
        "no": "2",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "3",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "4",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Pending",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "5",
        "program": "Meeting Design Team",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "6",
        "program": "Renewal Assuransi Kebakaran, kebongkaran dan kendaraan",
        "targetMulai": "Sep 25, 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Proses",
        "catatan": "Proses Pendataan barang"
      },
      {
        "no": "7",
        "program": "Pemasangan Dashboard CAmera Provider Antar Jemput",
        "targetMulai": "9 Okt 2026",
        "targetSelesai": "10 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Meeting bersama Unit care Tentang Kondisi darurat Medis",
        "targetMulai": "12 Okt 2026",
        "targetSelesai": "13 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Pengiriman cetakan Ke Sekolah Mitra",
        "targetMulai": "9 Okt 2026",
        "targetSelesai": "16 Okt 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "MOU dengan Indah Logistik terkait pengiriman barang ke luar kota",
        "targetMulai": "14 Okt 2026",
        "targetSelesai": "14 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Perbaikan Rem Belakang Veloz",
        "targetMulai": "17 Okt 2026",
        "targetSelesai": "17 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Kondisi kendaraan lama Veloz dan xenia sering bermasalah dan performanya menurun."
    ],
    "tindakLanjut": [
      "Perlu dipikirkan penggantian unit baru"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Kuota data GPS kendaraan bulan Oktober’26",
        "anggaranText": "2.376.300,-",
        "realisasiText": "301.000,-",
        "sisaText": "2.075.300,-",
        "anggaranNum": 2376300,
        "realisasiNum": 301000,
        "sisaNum": 2075300
      },
      {
        "no": "2",
        "uraian": "Belanja Logistik Periode Oktober-Desember’26 Tahap 1",
        "anggaranText": "208.960.558,-",
        "realisasiText": "23.082.186,-",
        "sisaText": "185.878.372,-",
        "anggaranNum": 208960558,
        "realisasiNum": 23082186,
        "sisaNum": 185878372
      },
      {
        "no": "3",
        "uraian": "Pembayaran Provider Antar Jemput Periode September 2026",
        "anggaranText": "954,128,982",
        "realisasiText": "70,010,480",
        "sisaText": "883,118,502",
        "anggaranNum": 954128982,
        "realisasiNum": 70010480,
        "sisaNum": 883118502
      },
      {
        "no": "4",
        "uraian": "Pembayaran Konsinyasi Lazmart",
        "anggaranText": "158,091,650",
        "realisasiText": "6,982,550",
        "sisaText": "151,109,100",
        "anggaranNum": 158091650,
        "realisasiNum": 6982550,
        "sisaNum": 151109100
      },
      {
        "no": "5",
        "uraian": "Pembayaran Pajak Mobil APV B 1503 ZKX Tahun 2026",
        "anggaranText": "4.530.672",
        "realisasiText": "2.869.400",
        "sisaText": "1.661.272",
        "anggaranNum": 4530672,
        "realisasiNum": 2869400,
        "sisaNum": 1661272
      },
      {
        "no": "6",
        "uraian": "Belanja Logistik Periode Oktober-Desember’26 Tahap 2",
        "anggaranText": "185.878.372",
        "realisasiText": "20.000.000",
        "sisaText": "165.878.372",
        "anggaranNum": 185878372,
        "realisasiNum": 20000000,
        "sisaNum": 165878372
      }
    ],
    "reportedBudgetTotalText": "Rp123.245.616,-",
    "reportedBudgetTotalNum": 123245616,
    "computedRealizationTotal": 123245616,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp123.245.616,-",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "2",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Meeting Design Team",
        "targetSelesai": "23 Sep 2026",
        "pic": "All Team GA",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Pengajuan Renewal asuransi",
        "targetSelesai": "9 Okt 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Evaluasi Akun Chat GPT Business",
        "targetSelesai": "22 Okt 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Pengiriman cetakan Ke Sekolah Mitra",
        "targetSelesai": "15 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Pendataan Order Bahan Seragam Siswa",
        "targetSelesai": "19 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Mutasi Perangkat IT ke Yasmin",
        "targetSelesai": "21 Okt 2026",
        "pic": "IT",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-13 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-14",
    "index": 13,
    "shortLabel": "M14",
    "weekTitle": "Minggu ke-14",
    "dateRange": "19 - 24 Oktober 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "24 Oktober 2026",
    "ringkasanEksekutif": "Selama minggu ke-14 | 19 - 24 Oktober 2026, Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Migrasi Chat GPT Plus ke Chat GPT Business selesai dilaksanakan"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Pending",
        "catatan": "Menunggu balasan riview dari Blubird Draft MOU"
      },
      {
        "no": "2",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "3",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "4",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Pending",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "5",
        "program": "Meeting Design Team",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "6",
        "program": "Renewal Assuransi Kebakaran, kebongkaran dan kendaraan",
        "targetMulai": "Sep 25, 2026",
        "targetSelesai": "30 Sep 2026",
        "status": "Selesai",
        "catatan": "Proses Pendataan barang"
      },
      {
        "no": "7",
        "program": "Pemasangan Dashboard CAmera Provider Antar Jemput",
        "targetMulai": "9 Okt 2026",
        "targetSelesai": "10 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Meeting bersama Unit care Tentang Kondisi darurat Medis",
        "targetMulai": "12 Okt 2026",
        "targetSelesai": "13 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Pengiriman cetakan Ke Sekolah Mitra",
        "targetMulai": "9 Okt 2026",
        "targetSelesai": "16 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "MOU dengan Indah Logistik terkait pengiriman barang ke luar kota",
        "targetMulai": "14 Okt 2026",
        "targetSelesai": "14 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Perbaikan Rem Belakang Veloz",
        "targetMulai": "17 Okt 2026",
        "targetSelesai": "17 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "15",
        "program": "Cut Off Tagihan karyawan",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Proses",
        "catatan": ""
      }
    ],
    "kendala": [
      "Kondisi kendaraan lama Veloz dan xenia sering bermasalah dan performanya menurun."
    ],
    "tindakLanjut": [
      "Perlu dipikirkan penggantian unit baru"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran Konsinyasi Lazmart",
        "anggaranText": "113,564,000",
        "realisasiText": "4,032,150.00",
        "sisaText": "109,531,850",
        "anggaranNum": 113564000,
        "realisasiNum": 4032150,
        "sisaNum": 109531850
      },
      {
        "no": "2",
        "uraian": "Pembayaran Asuransi Kebakaran, Kebongkaran dan Kendaraan 2026",
        "anggaranText": "45.300.000",
        "realisasiText": "47.361.848",
        "sisaText": "-2.061.848",
        "anggaranNum": 45300000,
        "realisasiNum": 47361848,
        "sisaNum": -2061848
      },
      {
        "no": "3",
        "uraian": "Pembayaran Internet bulan Oktober’26 via Icon Plus",
        "anggaranText": "181.170.000",
        "realisasiText": "20.010.000",
        "sisaText": "161.160.000",
        "anggaranNum": 181170000,
        "realisasiNum": 20010000,
        "sisaNum": 161160000
      }
    ],
    "reportedBudgetTotalText": "Rp71.403.998,-",
    "reportedBudgetTotalNum": 71403998,
    "computedRealizationTotal": 71403998,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp71.403.998,-",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "2",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Meeting Design Team",
        "targetSelesai": "23 Sep 2026",
        "pic": "All Team GA",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Pengajuan Renewal asuransi",
        "targetSelesai": "9 Okt 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Evaluasi Akun Chat GPT Business",
        "targetSelesai": "22 Okt 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Pengiriman cetakan Ke Sekolah Mitra",
        "targetSelesai": "15 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Pendataan Order Bahan Seragam Siswa",
        "targetSelesai": "19 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Mutasi Perangkat IT ke Yasmin",
        "targetSelesai": "21 Okt 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "10",
        "rencana": "Pengambilan BPKB ELF",
        "targetSelesai": "21 Okt 2026",
        "pic": "Driver",
        "keterangan": ""
      },
      {
        "no": "11",
        "rencana": "Rotasi Team Resources",
        "targetSelesai": "19 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "12",
        "rencana": "Pengecekan Berkala Armada Antar Jemput",
        "targetSelesai": "28 Okt 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "13",
        "rencana": "Pengajuan Pembayaran Provider Kantin",
        "targetSelesai": "23 Okt 2026",
        "pic": "Lazmart",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu 14 | 19 - 24 Oktober 2026 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-15",
    "index": 14,
    "shortLabel": "M15",
    "weekTitle": "Minggu ke-15",
    "dateRange": "26 - 31 Oktober 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "31 Oktober 2026",
    "ringkasanEksekutif": "Selama minggu ke-14 | 19 - 24 Oktober 2026, Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Migrasi Chat GPT Plus ke Chat GPT Business selesai dilaksanakan"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Pending",
        "catatan": "Menunggu balasan riview dari Blubird Draft MOU"
      },
      {
        "no": "2",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "3",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "4",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Pending",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "5",
        "program": "Meeting Design Team",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "6",
        "program": "Cut Off Tagihan karyawan",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "7",
        "program": "Evaluasi Akun Chat GPT Business",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Pengiriman cetakan Ke Sekolah Mitra",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Pendataan Order Bahan Seragam Siswa",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Mutasi Perangkat IT ke Yasmin",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Pengambilan BPKB ELF",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Pending",
        "catatan": ""
      },
      {
        "no": "12",
        "program": "Rotasi Team Resources",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "13",
        "program": "Pengecekan Berkala Armada Antar Jemput",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "14",
        "program": "Pengajuan Pembayaran Provider Kantin",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Kondisi kendaraan lama Veloz dan xenia sering bermasalah dan performanya menurun."
    ],
    "tindakLanjut": [
      "Perlu dipikirkan penggantian unit baru"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran Konsinyasi",
        "anggaranText": "107,059,500",
        "realisasiText": "4,575,100",
        "sisaText": "102,484,400",
        "anggaranNum": 107059500,
        "realisasiNum": 4575100,
        "sisaNum": 102484400
      },
      {
        "no": "2",
        "uraian": "Pembayaran Provider Kantin Oktober 2026",
        "anggaranText": "NON APBS",
        "realisasiText": "20,250,000",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 20250000,
        "sisaNum": null
      },
      {
        "no": "3",
        "uraian": "Pembayaran Makan Siang Security Periode 19 Oktober - 1 Nopember’26",
        "anggaranText": "30.765.000",
        "realisasiText": "1.323.000",
        "sisaText": "29.442.000",
        "anggaranNum": 30765000,
        "realisasiNum": 1323000,
        "sisaNum": 29442000
      },
      {
        "no": "4",
        "uraian": "Pelunasan Order Seragam Olarharaga Tambahan",
        "anggaranText": "90.000.000",
        "realisasiText": "1.400.000",
        "sisaText": "88.600.000",
        "anggaranNum": 90000000,
        "realisasiNum": 1400000,
        "sisaNum": 88600000
      },
      {
        "no": "5",
        "uraian": "Pelunasan Cetakan Order Sekolah Mitra",
        "anggaranText": "NON APBS",
        "realisasiText": "22.712.500",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 22712500,
        "sisaNum": null
      }
    ],
    "reportedBudgetTotalText": "Rp50.260.600",
    "reportedBudgetTotalNum": 50260600,
    "computedRealizationTotal": 50260600,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp50.260.600,-",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "2",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Meeting Design Team",
        "targetSelesai": "23 Sep 2026",
        "pic": "All Team GA",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Evaluasi Akun Chat GPT Business",
        "targetSelesai": "22 Okt 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Pendataan Order Bahan Seragam Siswa",
        "targetSelesai": "19 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Pengambilan BPKB ELF",
        "targetSelesai": "21 Okt 2026",
        "pic": "Driver",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Rotasi Team Resources",
        "targetSelesai": "19 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Pengecekan Berkala Armada Antar Jemput",
        "targetSelesai": "28 Okt 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "10",
        "rencana": "Pengajuan Pembayaran Provider Kantin",
        "targetSelesai": "23 Okt 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "11",
        "rencana": "Rekap Pembayaran Provider Antar Jemput Periode Oktober 2026",
        "targetSelesai": "6 Nov 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "12",
        "rencana": "Meeting Pengurusan SLF Gedung",
        "targetSelesai": "3 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu 14 | 19 - 24 Oktober 2026 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-16",
    "index": 15,
    "shortLabel": "M16",
    "weekTitle": "Minggu ke-16",
    "dateRange": "02 - 07 November 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "07 November 2026",
    "ringkasanEksekutif": "Selama minggu ke-16 | 02 - 07 November 2026, Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Renewal Chat GPT Plus ke Chat GPT Business selesai dilaksanakan"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Pending",
        "catatan": "Menunggu balasan riview dari Blubird Draft MOU"
      },
      {
        "no": "2",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "3",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "4",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Pending",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "5",
        "program": "Meeting Design Team",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "7",
        "program": "Evaluasi Akun Chat GPT Business",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Pendataan Order Bahan Seragam Siswa",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Pengambilan BPKB ELF",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Rotasi Team Resources",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Rekap Pembayaran Provider Antar Jemput Periode Oktober 2026",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "12",
        "program": "Meeting Pengurusan SLF Gedung",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Review",
        "catatan": ""
      }
    ],
    "kendala": [
      "Kondisi kendaraan lama Veloz dan xenia sering bermasalah dan performanya menurun."
    ],
    "tindakLanjut": [
      "Perlu dipikirkan penggantian unit baru"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran Konsinyasi",
        "anggaranText": "107,059,500",
        "realisasiText": "4,575,100",
        "sisaText": "102,484,400",
        "anggaranNum": 107059500,
        "realisasiNum": 4575100,
        "sisaNum": 102484400
      },
      {
        "no": "2",
        "uraian": "Pembayaran Provider Kantin Oktober 2026",
        "anggaranText": "NON APBS",
        "realisasiText": "20,250,000",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 20250000,
        "sisaNum": null
      },
      {
        "no": "3",
        "uraian": "Pembayaran Makan Siang Security Periode 19 Oktober - 1 Nopember’26",
        "anggaranText": "30.765.000",
        "realisasiText": "1.323.000",
        "sisaText": "29.442.000",
        "anggaranNum": 30765000,
        "realisasiNum": 1323000,
        "sisaNum": 29442000
      },
      {
        "no": "4",
        "uraian": "Pelunasan Order Seragam Olarharaga Tambahan",
        "anggaranText": "90.000.000",
        "realisasiText": "1.400.000",
        "sisaText": "88.600.000",
        "anggaranNum": 90000000,
        "realisasiNum": 1400000,
        "sisaNum": 88600000
      },
      {
        "no": "5",
        "uraian": "Pelunasan Cetakan Order Sekolah Mitra Lazuardi Haura",
        "anggaranText": "NON APBS",
        "realisasiText": "22.712.500",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 22712500,
        "sisaNum": null
      },
      {
        "no": "6",
        "uraian": "Pembayaran Makan Siang-Malam Security Periode 19 Oktober - 1 Nopember’26",
        "anggaranText": "30.765.000",
        "realisasiText": "1.323.000",
        "sisaText": "29.442.000",
        "anggaranNum": 30765000,
        "realisasiNum": 1323000,
        "sisaNum": 29442000
      },
      {
        "no": "7",
        "uraian": "Pembayaran Pajak Mobil Elf B 7176 ZDA",
        "anggaranText": "4.608.000",
        "realisasiText": "2.475.500",
        "sisaText": "2.132.500",
        "anggaranNum": 4608000,
        "realisasiNum": 2475500,
        "sisaNum": 2132500
      },
      {
        "no": "8",
        "uraian": "Renewal Chat GPT Business",
        "anggaranText": "-",
        "realisasiText": "4.673.100",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 4673100,
        "sisaNum": null
      },
      {
        "no": "9",
        "uraian": "Pnemabah Tititk CCTV",
        "anggaranText": "9.500.000",
        "realisasiText": "7.610.000",
        "sisaText": "3.1895.000",
        "anggaranNum": 9500000,
        "realisasiNum": 7610000,
        "sisaNum": 31895000
      },
      {
        "no": "10",
        "uraian": "Perbaikan kendaraan",
        "anggaranText": "-",
        "realisasiText": "4.875.000",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 4875000,
        "sisaNum": null
      },
      {
        "no": "11",
        "uraian": "Token Listrik",
        "anggaranText": "-",
        "realisasiText": "5.028.000",
        "sisaText": "-",
        "anggaranNum": null,
        "realisasiNum": 5028000,
        "sisaNum": null
      }
    ],
    "reportedBudgetTotalText": "Rp76.245.200",
    "reportedBudgetTotalNum": 76245200,
    "computedRealizationTotal": 76245200,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp76.245.200,-",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "2",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Meeting Design Team",
        "targetSelesai": "23 Sep 2026",
        "pic": "All Team GA",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Pengadaan Order Bahan Seragam Siswa",
        "targetSelesai": "19 Okt 2026",
        "pic": "Resource",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Rekap Pembayaran Provider Antar Jemput Periode Oktober 2026",
        "targetSelesai": "6 Nov 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "6",
        "rencana": "Meeting Pengurusan SLF Gedung",
        "targetSelesai": "11 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Pengajuan Laptop Guru dan Kepala Unit",
        "targetSelesai": "9 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "MOU Ambulance",
        "targetSelesai": "12 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Pemasangan CCTV Tambahan",
        "targetSelesai": "13 Nov 2026",
        "pic": "IT",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Mingguke-16 | 02 - 07 November 2026 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-17",
    "index": 16,
    "shortLabel": "M17",
    "weekTitle": "Minggu ke-17",
    "dateRange": "09 - 14 November 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "14 November 2026",
    "ringkasanEksekutif": "Selama minggu e-17 | 09 - 14 November 2026, Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [
      "Pengadaan Laptop Guru dan Kepala Unit",
      "Pengajuan Bahan KOtak siswa TK dan SD"
    ],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Pending",
        "catatan": "Menunggu balasan riview dari Blubird Draft MOU"
      },
      {
        "no": "2",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "3",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "4",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Pending",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "5",
        "program": "Meeting Design Team",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "6",
        "program": "Meeting Pengurusan SLF Gedung",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "7",
        "program": "Pengadaan Order Bahan Seragam Siswa",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Rekap Pembayaran Provider Antar Jemput Periode Oktober 2026",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Pengajuan Laptop Guru dan Kepala Unit",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "MOU Ambulance",
        "targetMulai": "23 Sep 2026",
        "targetSelesai": "26 Sep 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Pemasangan CCTV Tambahan",
        "targetMulai": "21 Okt 2026",
        "targetSelesai": "22 Okt 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "12",
        "program": "Laporan Belanja Rutin Lazmart Periode Okt-Nov 2026",
        "targetMulai": "18 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Proses",
        "catatan": ""
      }
    ],
    "kendala": [
      "Kondisi kendaraan lama Veloz dan xenia sering bermasalah dan performanya menurun."
    ],
    "tindakLanjut": [
      "Perlu dipikirkan penggantian unit baru"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran Provider AJ Oktober",
        "anggaranText": "833,118,502",
        "realisasiText": "69,088,140",
        "sisaText": "764,030,362",
        "anggaranNum": 833118502,
        "realisasiNum": 69088140,
        "sisaNum": 764030362
      },
      {
        "no": "2",
        "uraian": "Pembayaran Konsinyasi",
        "anggaranText": "63,769,500",
        "realisasiText": "3,296,600",
        "sisaText": "60,472,900",
        "anggaranNum": 63769500,
        "realisasiNum": 3296600,
        "sisaNum": 60472900
      },
      {
        "no": "3",
        "uraian": "Pemby.Dp 60% Bahan KOtak Hijau TK dan Bahan Kotak Biru SD",
        "anggaranText": "285.266.920",
        "realisasiText": "85.500.000",
        "sisaText": "199.766.920",
        "anggaranNum": 285266920,
        "realisasiNum": 85500000,
        "sisaNum": 199766920
      },
      {
        "no": "4",
        "uraian": "Service Printer Operasional",
        "anggaranText": "2.825.000",
        "realisasiText": "175.000",
        "sisaText": "2.650.000",
        "anggaranNum": 2825000,
        "realisasiNum": 175000,
        "sisaNum": 2650000
      },
      {
        "no": "5",
        "uraian": "Kuota GPS Kendaraan Bulan Nopember’26",
        "anggaranText": "2.135.500",
        "realisasiText": "301.000",
        "sisaText": "1.834.500",
        "anggaranNum": 2135500,
        "realisasiNum": 301000,
        "sisaNum": 1834500
      },
      {
        "no": "6",
        "uraian": "Pengadaan Laptop Ka.Unit dan Guru’26",
        "anggaranText": "205.000.000",
        "realisasiText": "299.900.000",
        "sisaText": "-94.900.000",
        "anggaranNum": 205000000,
        "realisasiNum": 299900000,
        "sisaNum": -94900000
      },
      {
        "no": "7",
        "uraian": "Penambahan 4 Titik CCTV area Lazuardi",
        "anggaranText": "9.500.000",
        "realisasiText": "7.610.000",
        "sisaText": "1.890.000",
        "anggaranNum": 9500000,
        "realisasiNum": 7610000,
        "sisaNum": 1890000
      },
      {
        "no": "8",
        "uraian": "Service dan ganti ban mobil xenia + ganti ban mobil elf",
        "anggaranText": "8.840.000",
        "realisasiText": "4.875.000",
        "sisaText": "3.965.000",
        "anggaranNum": 8840000,
        "realisasiNum": 4875000,
        "sisaNum": 3965000
      },
      {
        "no": "9",
        "uraian": "Pembelian Token Listrik bulan Nopember’26",
        "anggaranText": "51.268.400",
        "realisasiText": "5.028.000",
        "sisaText": "46.240.400",
        "anggaranNum": 51268400,
        "realisasiNum": 5028000,
        "sisaNum": 46240400
      },
      {
        "no": "10",
        "uraian": "Pembayaran Listrik bulan Nopember’26",
        "anggaranText": "128.078.063",
        "realisasiText": "18.998.409",
        "sisaText": "109.077.654",
        "anggaranNum": 128078063,
        "realisasiNum": 18998409,
        "sisaNum": 109077654
      },
      {
        "no": "11",
        "uraian": "Pembayaran Telpon bulan Nopember’26",
        "anggaranText": "3.072.017",
        "realisasiText": "288.514",
        "sisaText": "2.783.503",
        "anggaranNum": 3072017,
        "realisasiNum": 288514,
        "sisaNum": 2783503
      },
      {
        "no": "12",
        "uraian": "Service Mobil APV B 1503 ZKX Mounting Mesin",
        "anggaranText": "5.300.000",
        "realisasiText": "975.000",
        "sisaText": "4.325.000",
        "anggaranNum": 5300000,
        "realisasiNum": 975000,
        "sisaNum": 4325000
      },
      {
        "no": "13",
        "uraian": "Pembayaran Makan Siang Security Periode 2 - 15 Nopember’26",
        "anggaranText": "29.442.000",
        "realisasiText": "1.302.000",
        "sisaText": "28.140.000",
        "anggaranNum": 29442000,
        "realisasiNum": 1302000,
        "sisaNum": 28140000
      },
      {
        "no": "14",
        "uraian": "Pembayaran Tagihan Internet Periode 1 - 30 Nopember’26 Via Icon Plus",
        "anggaranText": "161.160.000",
        "realisasiText": "20.010.000",
        "sisaText": "141.150.000",
        "anggaranNum": 161160000,
        "realisasiNum": 20010000,
        "sisaNum": 141150000
      },
      {
        "no": "15",
        "uraian": "Pengisian Kas Kecil Operasional",
        "anggaranText": "500.000",
        "realisasiText": "492.500",
        "sisaText": "7.500",
        "anggaranNum": 500000,
        "realisasiNum": 492500,
        "sisaNum": 7500
      }
    ],
    "reportedBudgetTotalText": "Rp517.840.163",
    "reportedBudgetTotalNum": 517840163,
    "computedRealizationTotal": 517840163,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp517.840.163",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "2",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Pengadaan Laptop Guru dan Kepala Unit",
        "targetSelesai": "9 Nov 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "MOU Ambulance",
        "targetSelesai": "12 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Pemasangan CCTV Tambahan",
        "targetSelesai": "13 Nov 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "6",
        "rencana": "Pengajuan pengadaan bahan batik Siswa",
        "targetSelesai": "13 Nov 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Pengajuan seragam Satpam",
        "targetSelesai": "9 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Pengajuan HT Security",
        "targetSelesai": "12 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Meeting SLF",
        "targetSelesai": "13 Nov 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "10",
        "rencana": "Tutup Buku Lazmart Novembar 2026",
        "targetSelesai": "Nov 21, 2026",
        "pic": "Lazmart",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-17 | 09 - 14 November 2026 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-18",
    "index": 17,
    "shortLabel": "M18",
    "weekTitle": "Minggu ke-18",
    "dateRange": "16 - 21 November 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "21 November 2026",
    "ringkasanEksekutif": "Selama minggu ke-18 | 16 - 21 November 2026 Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Pending",
        "catatan": "Menunggu balasan riview dari Blubird Draft MOU"
      },
      {
        "no": "2",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "3",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "4",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Pending",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "5",
        "program": "Laporan Belanja Rutin Lazmart Periode Okt-Nov 2026",
        "targetMulai": "18 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "6",
        "program": "MOU Ambulance",
        "targetMulai": "12 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "7",
        "program": "Pemasangan CCTV Tambahan",
        "targetMulai": "13 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Pengajuan pengadaan bahan batik Siswa",
        "targetMulai": "13 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Pengajuan seragam Satpam",
        "targetMulai": "9 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Pengajuan HT Security",
        "targetMulai": "12 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Meeting SLF",
        "targetMulai": "13 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Review",
        "catatan": ""
      },
      {
        "no": "12",
        "program": "Tutup Buku Lazmart Novembar 2026",
        "targetMulai": "Nov 21, 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "13",
        "program": "Pengajuan Pembayaran Provider Kantin November 2026",
        "targetMulai": "Nov 23, 2026",
        "targetSelesai": "Nov 25, 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "14",
        "program": "Laporan Belanja Periode Oktober-November 2026",
        "targetMulai": "Nov 23, 2026",
        "targetSelesai": "Nov 23, 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Kondisi kendaraan lama Veloz dan xenia sering bermasalah dan performanya menurun."
    ],
    "tindakLanjut": [
      "Perlu dipikirkan penggantian unit baru"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Belanja Rutin Lazmart Periode Oktober-November 2026",
        "anggaranText": "372,726,700",
        "realisasiText": "34,224,308",
        "sisaText": "338,502,392",
        "anggaranNum": 372726700,
        "realisasiNum": 34224308,
        "sisaNum": 338502392
      },
      {
        "no": "2",
        "uraian": "Pembayaran Konsinyasi",
        "anggaranText": "101,193,800",
        "realisasiText": "4,074,800.00",
        "sisaText": "97,119,000",
        "anggaranNum": 101193800,
        "realisasiNum": 4074800,
        "sisaNum": 97119000
      },
      {
        "no": "3",
        "uraian": "Pembelian Antena Handy Talky Security",
        "anggaranText": "1.201.000",
        "realisasiText": "198.800",
        "sisaText": "1.002.200",
        "anggaranNum": 1201000,
        "realisasiNum": 198800,
        "sisaNum": 1002200
      },
      {
        "no": "4",
        "uraian": "Pembelian Charger Handy Talky Security",
        "anggaranText": "750.000",
        "realisasiText": "123.100",
        "sisaText": "626.900",
        "anggaranNum": 750000,
        "realisasiNum": 123100,
        "sisaNum": 626900
      },
      {
        "no": "5",
        "uraian": "DP 40% Kain Bahan Batik TK-SD",
        "anggaranText": "45.000.000",
        "realisasiText": "2.880.000",
        "sisaText": "42.120.000",
        "anggaranNum": 45000000,
        "realisasiNum": 2880000,
        "sisaNum": 42120000
      },
      {
        "no": "6",
        "uraian": "Biaya Desain / Screen Kain Bahan Batik TK-SD",
        "anggaranText": "42.120.000",
        "realisasiText": "750.000",
        "sisaText": "41.370.000",
        "anggaranNum": 42120000,
        "realisasiNum": 750000,
        "sisaNum": 41370000
      },
      {
        "no": "7",
        "uraian": "DP 40% Kain Bahan Batik SMP",
        "anggaranText": "25.000.000",
        "realisasiText": "2.880.000",
        "sisaText": "22.120.000",
        "anggaranNum": 25000000,
        "realisasiNum": 2880000,
        "sisaNum": 22120000
      },
      {
        "no": "8",
        "uraian": "Biaya Desain / Screen Kain Bahan Batik SMP",
        "anggaranText": "22.120.000",
        "realisasiText": "750.000",
        "sisaText": "21.370.000",
        "anggaranNum": 22120000,
        "realisasiNum": 750000,
        "sisaNum": 21370000
      },
      {
        "no": "9",
        "uraian": "Asuransi Kendaraan Mobil Elf B 7176 ZDA",
        "anggaranText": "-",
        "realisasiText": "3.737.700",
        "sisaText": "-3.737.700",
        "anggaranNum": null,
        "realisasiNum": 3737700,
        "sisaNum": -3737700
      },
      {
        "no": "10",
        "uraian": "Penggantian Accu Mobil Expander Ultimate B 1163 ZOB",
        "anggaranText": "1.500.000",
        "realisasiText": "910.000",
        "sisaText": "590.000",
        "anggaranNum": 1500000,
        "realisasiNum": 910000,
        "sisaNum": 590000
      },
      {
        "no": "11",
        "uraian": "Pembayaran Sewa Mesin Fotocopy Periode 18 September - 23 Oktober’26",
        "anggaranText": "17.873.711",
        "realisasiText": "2.486.567",
        "sisaText": "15.387.144",
        "anggaranNum": 17873711,
        "realisasiNum": 2486567,
        "sisaNum": 15387144
      },
      {
        "no": "12",
        "uraian": "Pembayaran Sewa Mesin Fotocopy Periode 23 Oktober - 20 Nopember’26",
        "anggaranText": "15.387.144",
        "realisasiText": "2.282.771",
        "sisaText": "13.104.373",
        "anggaranNum": 15387144,
        "realisasiNum": 2282771,
        "sisaNum": 13104373
      },
      {
        "no": "13",
        "uraian": "Pembayaran Makan Malam Security Periode 16 - 29 Nopember’26",
        "anggaranText": "28.140.000",
        "realisasiText": "1.302.000",
        "sisaText": "26.838.000",
        "anggaranNum": 28140000,
        "realisasiNum": 1302000,
        "sisaNum": 26838000
      },
      {
        "no": "14",
        "uraian": "Pembayaran Jasa Security PT. Bina Cakra Persada (BCP) bulan Nopember’26",
        "anggaranText": "208.071.000",
        "realisasiText": "32.883.000",
        "sisaText": "175.188.000",
        "anggaranNum": 208071000,
        "realisasiNum": 32883000,
        "sisaNum": 175188000
      },
      {
        "no": "15",
        "uraian": "Laporan dan Pengisian Kas Kecil Operasional Periode 3 September - 29 Oktober’26",
        "anggaranText": "500.000",
        "realisasiText": "498.106",
        "sisaText": "1.894",
        "anggaranNum": 500000,
        "realisasiNum": 498106,
        "sisaNum": 1894
      }
    ],
    "reportedBudgetTotalText": "Rp517.840.163",
    "reportedBudgetTotalNum": 517840163,
    "computedRealizationTotal": 89981152,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp517.840.163",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "Pengajuan Internal memo / Proposal Pengadaan Laptop Karyawan",
        "targetSelesai": "20 Agu 2026",
        "pic": "GA Manager",
        "keterangan": "Prosees Lanjutan tester makanan dan Keputusan Final"
      },
      {
        "no": "2",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Pengajuan pengadaan bahan batik Siswa",
        "targetSelesai": "13 Nov 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Pengajuan seragam Satpam",
        "targetSelesai": "9 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Pengajuan HT Security",
        "targetSelesai": "12 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "6",
        "rencana": "Meeting SLF",
        "targetSelesai": "13 Nov 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "7",
        "rencana": "Tutup Buku Lazmart Novembar 2026",
        "targetSelesai": "Nov 21, 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "8",
        "rencana": "Pengajuan Asuransi ELF",
        "targetSelesai": "Nov 21, 2026",
        "pic": "Driver",
        "keterangan": ""
      },
      {
        "no": "9",
        "rencana": "Pengajuan Dana Belanja Rutin Lazmart Periode November-Desember 2026",
        "targetSelesai": "Nov 25, 2026",
        "pic": "Lazmart",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-18 | 16 - 21 November 2026 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-19",
    "index": 18,
    "shortLabel": "M19",
    "weekTitle": "Minggu ke-19",
    "dateRange": "23 - 28 November 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "30 November 2026",
    "ringkasanEksekutif": "Selama minggu ke-19 | 23 - 28 November 2026 Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Pending",
        "catatan": "Menunggu balasan riview dari Blubird Draft MOU"
      },
      {
        "no": "2",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "3",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "4",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Pending",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "5",
        "program": "Pengajuan pengadaan bahan batik Siswa",
        "targetMulai": "13 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "6",
        "program": "Pengajuan seragam Satpam",
        "targetMulai": "9 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "7",
        "program": "Pengajuan HT Security",
        "targetMulai": "12 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "Meeting SLF",
        "targetMulai": "13 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Review",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Pengajuan Pembayaran Provider Kantin November 2026",
        "targetMulai": "Nov 23, 2026",
        "targetSelesai": "Nov 25, 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "10",
        "program": "Tutup Buku Lazmart Novembar 2026",
        "targetMulai": "Nov 23, 2026",
        "targetSelesai": "Nov 25, 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "11",
        "program": "Pengajuan Asuransi ELF",
        "targetMulai": "Nov 23, 2026",
        "targetSelesai": "Nov 25, 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "12",
        "program": "Pengajuan Dana Belanja Rutin Lazmart Periode November-Desember 2026",
        "targetMulai": "Nov 23, 2026",
        "targetSelesai": "Nov 25, 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [
      "Kondisi kendaraan lama Veloz dan xenia sering bermasalah dan performanya menurun."
    ],
    "tindakLanjut": [
      "Perlu dipikirkan penggantian unit baru"
    ],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Berlangganan Chat GPT Business Periode Desember 2026-Desember 2027",
        "anggaranText": "17.129.148",
        "realisasiText": "44.888.400",
        "sisaText": "-27.759.252",
        "anggaranNum": 17129148,
        "realisasiNum": 44888400,
        "sisaNum": -27759252
      },
      {
        "no": "2",
        "uraian": "Pembelian Token / Pulsa Listrik bulan Desember’26",
        "anggaranText": "46.239.300",
        "realisasiText": "5.529.100",
        "sisaText": "40.710.200",
        "anggaranNum": 46239300,
        "realisasiNum": 5529100,
        "sisaNum": 40710200
      },
      {
        "no": "3",
        "uraian": "Pembayaran Listrik Pasca bayar Des 26",
        "anggaranText": "109.079.654",
        "realisasiText": "19.117.559",
        "sisaText": "-",
        "anggaranNum": 109079654,
        "realisasiNum": 19117559,
        "sisaNum": null
      },
      {
        "no": "4",
        "uraian": "Pembayaran Telepon Des 26",
        "anggaranText": "2.783.503",
        "realisasiText": "281.064",
        "sisaText": "-",
        "anggaranNum": 2783503,
        "realisasiNum": 281064,
        "sisaNum": null
      }
    ],
    "reportedBudgetTotalText": "Rp517.840.163",
    "reportedBudgetTotalNum": 517840163,
    "computedRealizationTotal": 69816123,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp517.840.163",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetSelesai": "21 Agu 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "2",
        "rencana": "Pengajuan seragam Satpam",
        "targetSelesai": "9 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Pengajuan HT Security",
        "targetSelesai": "12 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Meeting SLF",
        "targetSelesai": "13 Nov 2026",
        "pic": "IT",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "RAPIM TA 26/27 SMT 1",
        "targetSelesai": "1 Des 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "6",
        "rencana": "Pengajuan Renewal Chat GPT 1 tahun",
        "targetSelesai": "3 Des 2026",
        "pic": "GA Manager",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-19 | 23 - 28 November 2026 TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  },
  {
    "id": "w-20",
    "index": 19,
    "shortLabel": "M20",
    "weekTitle": "Minggu ke-20",
    "dateRange": "30 November - 5 Desember 2026",
    "departemen": "General Affair (GA)",
    "dibuatOleh": "Soleh Sohibudin - GA Manager",
    "disetujuiOleh": "General Manager",
    "tanggalLaporan": "7 Desember 2026",
    "ringkasanEksekutif": "Selama minggu ke-20 | 30 November - 5 Desember 2026 Departemen General Affair telah menyelesaikan sebagian besar program kerja yang telah direncanakan. antara lain",
    "capaianUtama": [],
    "kegiatan": [
      {
        "no": "1",
        "program": "MOU Bis dengan Bluebird",
        "targetMulai": "24 Jul 2026",
        "targetSelesai": "30 Jul 2026",
        "status": "Pending",
        "catatan": "Menunggu balasan riview dari Blubird Draft MOU"
      },
      {
        "no": "2",
        "program": "Penyusunan proposal pengajuan revisi internal memo dan listing pengajuan laptop guru dan kepala unit",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Review",
        "catatan": "proposal Laptop sudah di sususn dan dikirim, menunggu riveiw"
      },
      {
        "no": "3",
        "program": "Pengajuan Proposal Tender provider kantin Lazmart",
        "targetMulai": "7 Agu 2026",
        "targetSelesai": "10 Agu 2026",
        "status": "Proses",
        "catatan": "Proses tester dan Pengambilan Keputusan Final"
      },
      {
        "no": "4",
        "program": "Penjajakan Aplikasi Cashless Lazmart dan Kantin",
        "targetMulai": "21 Agu 2026",
        "targetSelesai": "28 Agu 2026",
        "status": "Pending",
        "catatan": "Riview dengan proposal BCA Flazz tahun lalu"
      },
      {
        "no": "5",
        "program": "Pengajuan seragam Satpam",
        "targetMulai": "9 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "6",
        "program": "Pengajuan HT Security",
        "targetMulai": "12 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Proses",
        "catatan": ""
      },
      {
        "no": "7",
        "program": "Meeting SLF",
        "targetMulai": "13 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Review",
        "catatan": ""
      },
      {
        "no": "8",
        "program": "RAPIM TA 26/27 SMT 1",
        "targetMulai": "13 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Selesai",
        "catatan": ""
      },
      {
        "no": "9",
        "program": "Pengajuan Renewal Chat GPT 1 tahun",
        "targetMulai": "13 Nov 2026",
        "targetSelesai": "18 Nov 2026",
        "status": "Selesai",
        "catatan": ""
      }
    ],
    "kendala": [],
    "tindakLanjut": [],
    "anggaran": [
      {
        "no": "1",
        "uraian": "Pembayaran KIR Mobil Elf B 7176 ZDA",
        "anggaranText": "1.400.000",
        "realisasiText": "500.000",
        "sisaText": "900.000",
        "anggaranNum": 1400000,
        "realisasiNum": 500000,
        "sisaNum": 900000
      },
      {
        "no": "2",
        "uraian": "Quota GPS Kendaraan bulan Desember’26",
        "anggaranText": "1.834.500",
        "realisasiText": "301.000",
        "sisaText": "1.533.500",
        "anggaranNum": 1834500,
        "realisasiNum": 301000,
        "sisaNum": 1533500
      }
    ],
    "reportedBudgetTotalText": "Rp517.840.163",
    "reportedBudgetTotalNum": 517840163,
    "computedRealizationTotal": 801000,
    "budgetCatatan": "Total realisasi anggaran minggu ini sebesar = Rp517.840.163",
    "rencanaTitle": "RENCANA KEGIATAN MINGGU DEPAN",
    "rencanaMingguDepan": [
      {
        "no": "1",
        "rencana": "Pengajuan seragam Satpam",
        "targetSelesai": "9 Nov 2026",
        "pic": "Security",
        "keterangan": ""
      },
      {
        "no": "2",
        "rencana": "Pengajuan HT Security",
        "targetSelesai": "12 Nov 2026",
        "pic": "Security",
        "keterangan": ""
      },
      {
        "no": "3",
        "rencana": "Meeting SLF",
        "targetSelesai": "13 Nov 2026",
        "pic": "GA Manager",
        "keterangan": ""
      },
      {
        "no": "4",
        "rencana": "Meeting Visitasi Provider kantin",
        "targetSelesai": "1 Des 2026",
        "pic": "Lazmart",
        "keterangan": ""
      },
      {
        "no": "5",
        "rencana": "Meeting persiapan lokal server",
        "targetSelesai": "3 Des 2026",
        "pic": "IT",
        "keterangan": ""
      }
    ],
    "penutup": "Demikian laporan mingguan Departemen General Affair untuk periode Minggu ke-20 | 30 November - 5 Desember 2026TA 26/27 SM 1. Laporan ini disusun sebagai bentuk pertanggungjawaban atas pelaksanaan program kerja dan penggunaan anggaran operasional. Kami berkomitmen untuk menyelesaikan kegiatan yang masih berjalan dan meningkatkan kinerja pada minggu berikutnya. Atas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih."
  }
];
