import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bus,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Cpu,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FolderCheck,
  FolderOpen,
  GitBranch,
  Globe,
  LayoutDashboard,
  Mail,
  Menu,
  Package,
  RefreshCw,
  Shield,
  Target,
  TrendingUp,
  Truck,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import {
  BASELINE_PORTAL_SUMMARY,
  PUBLIC_SUMMARY_STORAGE_KEY,
  type PublicPortalSummary,
} from '../../shared/schema';
import { api } from '../lib/api';
import { GaAchievementLandingSection } from './GaAchievementLandingSection';
import { GaManagerCvSection } from './GaManagerCvSection';
import { GaReportingLandingSection } from './GaReportingLandingSection';
import { GaStrategicPlanLandingSection } from './GaStrategicPlanLandingSection';
import { OrgStructureLandingSection } from './OrgStructureLandingSection';
import { StaffPortfolioLandingSection } from './StaffPortfolioLandingSection';
import lazuardiLogo from '../assets/images/lazuardi-logo.png';

interface LandingPageProps {
  onNavigateLogin: () => void;
}

interface UnitDetailInfo {
  id: string;
  name: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
  scope: string[];
  keyProcesses: string[];
  kpiFocus: string;
  portalName: string;
  portalUrl: string;
}

interface RunningUnitPortal {
  code: string;
  unitName: string;
  portalLabel: string;
  description: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
}

const RUNNING_UNIT_PORTALS: RunningUnitPortal[] = [
  {
    code: '01',
    unitName: 'Resources',
    portalLabel: 'Resources System',
    description: 'Portal pengelolaan inventaris aset, pengadaan barang, seragam, dan pemeliharaan sarana prasarana.',
    url: 'https://resources-system-new.vercel.app/',
    icon: Package,
  },
  {
    code: '02',
    unitName: 'Driver & Transportasi',
    portalLabel: 'Transportation Management System',
    description: 'Portal penjadwalan armada dinas, tugas driver, inspeksi kendaraan, dan kontrol operasional transportasi.',
    url: 'https://transportation-management-system-beta.vercel.app',
    icon: Truck,
  },
  {
    code: '03',
    unitName: 'IT',
    portalLabel: 'LazDesk IT Portal',
    description: 'Portal helpdesk layanan teknologi informasi, pelaporan kendala perangkat, jaringan, dan sistem sekolah.',
    url: 'https://lazdesk.site/login.php',
    icon: Cpu,
  },
  {
    code: '04',
    unitName: 'Security',
    portalLabel: 'LSMS Lazuardi Security',
    description: 'Lazuardi Security Management System untuk kontrol patroli, buku tamu, laporan shift, dan keamanan kampus.',
    url: 'https://lsms-lazuardi.vercel.app/',
    icon: Shield,
  },
  {
    code: '05',
    unitName: 'Lazmart & Antar Jemput',
    portalLabel: 'Lazmart & Antar Jemput Portal',
    description: 'Portal operasional layanan ritel Lazmart, transaksi unit usaha sekolah, dan manajemen antar jemput siswa.',
    url: 'https://lazmart.vercel.app/',
    icon: Bus,
  },
  {
    code: '06',
    unitName: 'Budgeting GA',
    portalLabel: 'APBS Tracker 2026–2027',
    description: 'Portal perencanaan, pemantauan anggaran, dan realisasi APBS General Affairs periode 2026–2027.',
    url: 'https://apbs-tracker-2026-2027.vercel.app/',
    icon: Wallet,
  },
  {
    code: '07',
    unitName: 'Document Kerja TA 2026–2027',
    portalLabel: 'Folder Kerja Google Drive GA',
    description: 'Folder pusat dokumen kerja, arsip operasional, dan berkas resmi Departemen General Affairs TA 2026–2027.',
    url: 'https://drive.google.com/drive/folders/1x9koGWDAgD49Bp9bAr9p4udgiCWHQJVr?usp=sharing',
    icon: FolderOpen,
  },
];

const GA_UNITS: UnitDetailInfo[] = [
  {
    id: 'security',
    name: 'SECURITY',
    shortDesc: 'Ensuring safety, security, and a safe school environment.',
    icon: Shield,
    scope: ['Pengamanan gerbang & area kampus 24 jam', 'Registrasi & kontrol akses tamu', 'Patroli berkala & tanggap darurat'],
    keyProcesses: ['Kontrol Akses Tamu & Kendaraan', 'Patroli Keamanan Terjadwal', 'Penanganan Insiden & Evakuasi'],
    kpiFocus: '100% Kepatuhan Patroli Shift & Zero Security Incident',
    portalName: 'LSMS Lazuardi Security',
    portalUrl: 'https://lsms-lazuardi.vercel.app/',
  },
  {
    id: 'resources',
    name: 'RESOURCES',
    shortDesc: 'Managing logistics, inventory, uniforms, and operational resources.',
    icon: Package,
    scope: ['Inventarisasi aset & perlengkapan sekolah', 'Pengelolaan seragam & logistik', 'Pemeliharaan preventif sarana prasarana'],
    keyProcesses: ['Pemeliharaan Preventif Sarana Kelas', 'Permintaan & Distribusi Logistik', 'Stock Opname Aset Berkala'],
    kpiFocus: 'SLA Perbaikan Sarana <= 24 Jam & Akurasi Inventaris >= 98%',
    portalName: 'Resources System',
    portalUrl: 'https://resources-system-new.vercel.app/',
  },
  {
    id: 'driver',
    name: 'DRIVER & TRANSPORTATION',
    shortDesc: 'Managing vehicle operations, transportation, and fleet maintenance.',
    icon: Truck,
    scope: ['Operasional armada dinas sekolah', 'Penjadwalan tugas driver', 'Inspeksi kelaikan & servis kendaraan'],
    keyProcesses: ['Inspeksi Pra-Jalan Armada', 'Penjadwalan Perjalanan Dinas', 'Perawatan Berkala & Kontrol BBM'],
    kpiFocus: '100% Kesiapan Armada & Nol Insiden Keselamatan Jalan',
    portalName: 'Transportation Management System',
    portalUrl: 'https://transportation-management-system-beta.vercel.app',
  },
  {
    id: 'it',
    name: 'INFORMATION TECHNOLOGY',
    shortDesc: 'Supporting technology infrastructure, systems, and IT services.',
    icon: Cpu,
    scope: ['Jaringan Wi-Fi & konektivitas kampus', 'Perangkat ajar kelas & lab komputer', 'Helpdesk TIK guru, staf, dan siswa'],
    keyProcesses: ['Penanganan Tiket Helpdesk TIK', 'Pemeliharaan Jaringan & Server', 'Backup Data & Keamanan Sistem'],
    kpiFocus: 'Uptime Jaringan >= 99% & Resolusi Tiket Tepat SLA',
    portalName: 'LazDesk IT Portal',
    portalUrl: 'https://lazdesk.site/login.php',
  },
  {
    id: 'kantin',
    name: 'KANTIN & LAZMART',
    shortDesc: 'Managing school food services, supplies, and operational transactions.',
    icon: Utensils,
    scope: ['Layanan konsumsi sehat siswa & staf', 'Pengawasan sanitasi & keamanan pangan', 'Operasional ritel & stok Lazmart'],
    keyProcesses: ['Audit Higienitas Kantin Harian', 'Penerimaan Bahan & Kontrol FIFO', 'Rekap Transaksi & Stok Lazmart'],
    kpiFocus: 'Skor Audit Kebersihan >= 95 & Ketersediaan Stok Utama',
    portalName: 'Lazmart Portal',
    portalUrl: 'https://lazmart.vercel.app/',
  },
  {
    id: 'antar-jemput',
    name: 'ANTAR JEMPUT SEKOLAH',
    shortDesc: 'Managing student transportation, routes, schedules, and safety.',
    icon: Bus,
    scope: ['Koordinasi rute shuttle siswa', 'Absensi naik-turun siswa harian', 'Komunikasi ketepatan waktu ke orang tua'],
    keyProcesses: ['Monitoring Rute & Jadwal Jemput', 'Serah Terima Siswa di Titik Jemput', 'Evaluasi Ketepatan Waktu Armada'],
    kpiFocus: 'Ketepatan Waktu >= 95% & 100% Verifikasi Absensi Siswa',
    portalName: 'Lazmart & Antar Jemput Portal',
    portalUrl: 'https://lazmart.vercel.app/',
  },
];

const INTEGRATED_FLOW = [
  {
    step: '01',
    title: 'JOB DESCRIPTION',
    desc: 'Menetapkan peran, kewenangan, dan tanggung jawab tiap jabatan.',
    icon: BookOpen,
  },
  {
    step: '02',
    title: 'BUSINESS PROCESS',
    desc: 'Memetakan alur kerja antar fungsi beserta input, output, dan risiko.',
    icon: GitBranch,
  },
  {
    step: '03',
    title: 'SOP & WORK INSTRUCTION',
    desc: 'Menstandarkan prosedur operasional dan instruksi kerja resmi.',
    icon: FileCheck2,
  },
  {
    step: '04',
    title: 'IMPLEMENTATION',
    desc: 'Eksekusi checklist harian, work logs, dan pengumpulan evidence.',
    icon: ClipboardCheck,
  },
  {
    step: '05',
    title: 'KPI & PERFORMANCE',
    desc: 'Mengukur capaian kuantitas, kualitas, ketepatan waktu, dan SLA.',
    icon: Target,
  },
  {
    step: '06',
    title: 'EVALUATION',
    desc: 'Menilai efektivitas proses, kepatuhan SOP, dan temuan lapangan.',
    icon: BarChart3,
  },
  {
    step: '07',
    title: 'CONTINUOUS IMPROVEMENT',
    desc: 'Menjalankan tindakan korektif dan preventif berbasis siklus PDCA.',
    icon: RefreshCw,
  },
];

const KEY_FEATURES = [
  {
    title: 'Management Dashboard',
    desc: 'Ringkasan eksekutif real-time untuk GA Manager, Unit Head, dan Staff sesuai hak akses masing-masing.',
    icon: LayoutDashboard,
  },
  {
    title: 'Job Description Management',
    desc: 'Dokumentasi posisi, tujuan jabatan, kewenangan, hubungan koordinasi, hingga output kerja per unit.',
    icon: BookOpen,
  },
  {
    title: 'Business Process Management',
    desc: 'Pemetaan proses lengkap dengan pemilik proses, ruang lingkup, risiko, dan visualisasi alur kerja.',
    icon: GitBranch,
  },
  {
    title: 'SOP & Document Management',
    desc: 'Pengelolaan siklus Draft hingga Approved, kontrol versi, tanggal review, dan arsip dokumen standar.',
    icon: FileCheck2,
  },
  {
    title: 'Work Implementation',
    desc: 'Pelaporan aktivitas harian staf melalui checklist pekerjaan, kendala lapangan, dan verifikasi Unit Head.',
    icon: ClipboardCheck,
  },
  {
    title: 'Evidence Management',
    desc: 'Penyimpanan bukti foto, formulir, dan berita acara terorganisir langsung per folder unit di Google Drive.',
    icon: FolderCheck,
  },
  {
    title: 'KPI & Performance Monitoring',
    desc: 'Perhitungan otomatis pencapaian dan skor tertimbang indikator unit maupun individu secara transparan.',
    icon: TrendingUp,
  },
  {
    title: 'Evaluation & Improvement',
    desc: 'Analisis akar masalah (RCA) serta rencana tindakan korektif dan preventif dengan tenggat jelas.',
    icon: RefreshCw,
  },
  {
    title: 'Reporting & Analytics',
    desc: 'Rekapitulasi lintas periode untuk unit, proses bisnis, kepatuhan SOP, kinerja KPI, dan tindak lanjut.',
    icon: FileSpreadsheet,
  },
];

const PDCA_ITEMS = [
  {
    phase: 'PLAN',
    title: 'Establish process and standards.',
    detail: 'Menyelaraskan Job Description, Business Process, SOP, dan target KPI setiap awal periode.',
    step: '01',
  },
  {
    phase: 'DO',
    title: 'Implement operational activities.',
    detail: 'Menjalankan aktivitas operasional harian sesuai SOP disertai checklist dan bukti kerja.',
    step: '02',
  },
  {
    phase: 'CHECK',
    title: 'Monitor results and evaluate performance.',
    detail: 'Memverifikasi work log, menghitung realisasi KPI, dan mengevaluasi kepatuhan proses.',
    step: '03',
  },
  {
    phase: 'ACT',
    title: 'Improve processes and standards.',
    detail: 'Menetapkan tindakan korektif-preventif dan memperbarui standar untuk siklus berikutnya.',
    step: '04',
  },
];

function readCachedPortalSummary(): PublicPortalSummary {
  if (typeof window === 'undefined') return BASELINE_PORTAL_SUMMARY;
  try {
    const raw = window.localStorage.getItem(PUBLIC_SUMMARY_STORAGE_KEY);
    if (!raw) return BASELINE_PORTAL_SUMMARY;
    const parsed = JSON.parse(raw) as PublicPortalSummary;
    if (parsed && parsed.metrics && Array.isArray(parsed.unit_breakdown)) {
      return parsed;
    }
  } catch {
    // Ignore malformed local cache
  }
  return BASELINE_PORTAL_SUMMARY;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigateLogin }) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<UnitDetailInfo | null>(null);
  const [previewScope, setPreviewScope] = useState<'ALL' | 'DOCUMENTED'>('ALL');
  const [portalSummary, setPortalSummary] = useState<PublicPortalSummary>(() =>
    readCachedPortalSummary()
  );

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactUnit, setContactUnit] = useState('Security');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSent, setContactSent] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void api.getPublicDashboardSummary().then((remote) => {
      if (!active || !remote) return;
      setPortalSummary((current) => {
        if (remote.source === 'live') {
          if (
            current.source === 'live' &&
            current.updated_at &&
            remote.updated_at &&
            current.updated_at > remote.updated_at
          ) {
            return current;
          }
          try {
            window.localStorage.setItem(PUBLIC_SUMMARY_STORAGE_KEY, JSON.stringify(remote));
          } catch {
            // Ignore storage errors
          }
          return remote;
        }
        return current.source === 'live' ? current : remote;
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const scrollToSection = (id: string) => {
    setMobileNavOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    if (!contactName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim()) || !contactMessage.trim()) {
      setContactError('Mohon lengkapi nama, alamat email yang valid, dan pesan Anda.');
      return;
    }
    setContactSent(true);
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  };

  const m = portalSummary.metrics;
  const documentedUnitsCount = portalSummary.unit_breakdown.filter(
    (u) => u.sop_count > 0 || u.wi_count > 0 || u.doc_count > 0 || u.kpi_avg_pct > 0
  ).length;
  const visiblePreviewUnits =
    previewScope === 'DOCUMENTED'
      ? portalSummary.unit_breakdown.filter(
          (u) => u.sop_count > 0 || u.wi_count > 0 || u.doc_count > 0 || u.kpi_avg_pct > 0
        )
      : portalSummary.unit_breakdown;

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-900">
      {/* Sticky Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('home');
            }}
            className="inline-flex items-center whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] rounded-md"
            aria-label="Lazuardi Global Compassionate School — Kembali ke atas"
          >
            <img
              src={lazuardiLogo}
              alt="Lazuardi Global Compassionate School"
              referrerPolicy="no-referrer"
              className="h-8 w-auto object-contain sm:h-9"
            />
          </a>

          <nav className="hidden items-center gap-2.5 text-[12px] font-medium text-slate-600 xl:flex 2xl:gap-4 2xl:text-[13px]" aria-label="Navigasi landing page">
            <a
              href="#ga-units"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('ga-units');
              }}
              className="hover:text-[#14532D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              GA Units
            </a>
            <a
              href="#ga-manager"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('ga-manager');
              }}
              className="hover:text-[#14532D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              GA Manager
            </a>
            <a
              href="#org-structure"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('org-structure');
              }}
              className="hover:text-[#14532D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Struktur
            </a>
            <a
              href="https://apbs-tracker-2026-2027.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#14532D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Budgeting GA</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#14532D]" aria-hidden="true" />
            </a>
            <a
              href="#reporting-ga"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('reporting-ga');
              }}
              className="hover:text-[#14532D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Reporting GA
            </a>
            <a
              href="#achievement"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('achievement');
              }}
              className="hover:text-[#14532D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Achievement
            </a>
            <a
              href="#strategic-plan"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('strategic-plan');
              }}
              className="hover:text-[#14532D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Strategic Plan
            </a>
            <a
              href="https://drive.google.com/drive/folders/1x9koGWDAgD49Bp9bAr9p4udgiCWHQJVr?usp=sharing"
              target="_blank"
              rel="noopener noreferrer"
              title="Folder Dokumen Kerja TA 2026–2027 (Google Drive)"
              className="inline-flex items-center gap-1 hover:text-[#14532D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Document</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#14532D]" aria-hidden="true" />
            </a>
            <a
              href="#staff-portfolio"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('staff-portfolio');
              }}
              className="hover:text-[#14532D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Portofolio Staff
            </a>
            <a
              href="#contact"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('contact');
              }}
              className="hover:text-[#14532D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onNavigateLogin}
              className="rounded-lg bg-[#14532D] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#166534] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] whitespace-nowrap shrink-0"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 xl:hidden"
              aria-label="Toggle menu navigasi"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Nav */}
        {mobileNavOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 xl:hidden">
            <div className="flex flex-col space-y-1">
              {[
                { label: 'GA Units', id: 'ga-units' },
                { label: 'GA Manager', id: 'ga-manager' },
                { label: 'Struktur', id: 'org-structure' },
              ].map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => scrollToSection(link.id)}
                  className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-[#14532D]"
                >
                  {link.label}
                </button>
              ))}
              <a
                href="https://apbs-tracker-2026-2027.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileNavOpen(false)}
                className="flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-[#14532D]"
              >
                <span>Budgeting GA</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#14532D]" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => scrollToSection('reporting-ga')}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-[#14532D]"
              >
                Reporting GA
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('achievement')}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-[#14532D]"
              >
                Achievement
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('strategic-plan')}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-[#14532D]"
              >
                Strategic Plan
              </button>
              <a
                href="https://drive.google.com/drive/folders/1x9koGWDAgD49Bp9bAr9p4udgiCWHQJVr?usp=sharing"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileNavOpen(false)}
                className="flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-[#14532D]"
              >
                <span>Document (Folder Kerja 2026–2027)</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#14532D]" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => scrollToSection('staff-portfolio')}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-[#14532D]"
              >
                Portofolio Staff GA
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('contact')}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-[#14532D]"
              >
                Contact
              </button>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* 3. Hero Section */}
        <section id="home" className="border-b border-slate-200 bg-[#F4F6F5]">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-stretch lg:px-8 lg:py-20">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
                Integrated General Affairs Process Management System
              </p>
              <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl [text-wrap:balance]">
                LAZUARDI GA PROCESSFOLIO
              </h1>
              <p className="mt-3 font-display text-lg font-semibold text-[#14532D]">
                “One System. One Standard. Better Service.”
              </p>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                A unified digital platform to manage, monitor, and improve all General Affairs
                operations at Lazuardi School.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => scrollToSection('about')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#166534] whitespace-nowrap shrink-0"
                >
                  <span>Explore Processfolio</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <span>Login to System</span>
                </button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>6 GA Units</span>
                <span aria-hidden="true">·</span>
                <span>Google Sheets &amp; Drive Native</span>
                <span aria-hidden="true">·</span>
                <span>PDCA Cycle Driven</span>
              </div>
            </div>

            {/* Hero Right Column: Synchronized Portal Dashboard Card */}
            <div className="flex flex-col justify-center lg:col-span-6">
              <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      GA Executive Control Tower
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {portalSummary.source === 'live'
                        ? 'Data Sinkron Portal Processfolio · Live'
                        : 'Data Standar Awal Portal Processfolio'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#14532D] tabular-nums">
                    KPI {m.avg_kpi_pct}%
                  </span>
                </div>

                {/* Top Summary Numbers */}
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3">
                    <p className="text-[11px] text-slate-500">Unit &amp; Personel</p>
                    <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {m.total_units}{' '}
                      <span className="text-xs font-medium text-slate-500">
                        ({m.total_employees} staf)
                      </span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3">
                    <p className="text-[11px] text-slate-500">Business Process</p>
                    <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {m.total_processes}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3">
                    <p className="text-[11px] text-slate-500">SOP Published</p>
                    <p className="mt-1 font-mono text-lg font-bold text-[#14532D] tabular-nums">
                      {m.sops_published}/{m.total_sops}
                    </p>
                  </div>
                </div>

                {/* Mini SVG KPI Chart + Workflow & Document Status */}
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                      <span>Tren KPI Bulanan</span>
                      <span className="font-mono text-[11px] text-[#14532D] tabular-nums">
                        {m.avg_kpi_pct}%
                      </span>
                    </div>
                    {portalSummary.monthly_kpi_trend.length === 0 ? (
                      <div className="mt-3 flex h-20 items-center justify-center rounded-md border border-dashed border-slate-200 px-3 text-center text-[11px] text-slate-500">
                        Belum ada realisasi KPI bulanan · Target standar 100%
                      </div>
                    ) : (
                      <svg viewBox="0 0 220 84" className="mt-3 h-20 w-full">
                        {portalSummary.monthly_kpi_trend.slice(-6).map((pt, i, arr) => {
                          const clamped = Math.max(0, Math.min(120, pt.actual));
                          const h = Math.max(3, (clamped / 120) * 62);
                          const slot = 200 / Math.max(1, arr.length);
                          const barW = Math.min(22, slot * 0.58);
                          const x = 10 + i * slot + (slot - barW) / 2;
                          const y = 72 - h;
                          return (
                            <g key={pt.month}>
                              <rect
                                x={x}
                                y={y}
                                width={barW}
                                height={h}
                                rx="3"
                                fill={i === arr.length - 1 ? '#14532D' : '#86EFAC'}
                              />
                            </g>
                          );
                        })}
                        <line x1="6" y1="74" x2="214" y2="74" stroke="#E2E8F0" strokeWidth="1" />
                      </svg>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <p className="text-xs font-semibold text-slate-800">Status Dokumen &amp; Kerja</p>
                    <div className="mt-3 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">SOP Draft / Review</span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {m.sops_draft} / {m.sops_pending_approval}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Instruksi Kerja &amp; Dok</span>
                        <span className="font-mono font-semibold text-[#14532D] tabular-nums">
                          {m.total_work_instructions} IK · {m.total_documents} Dok
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Tugas Open / PDCA</span>
                        <span className="font-mono font-semibold text-amber-700 tabular-nums">
                          {m.overdue_tasks} / {m.open_improvements}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Unit Monitoring Compact Rows */}
                <div className="mt-4 border-t border-slate-100 pt-3.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span>Unit Monitoring</span>
                    <span>Proses · SOP Pub · KPI</span>
                  </div>
                  <div className="mt-2 space-y-2 text-xs">
                    {portalSummary.unit_breakdown.slice(0, 3).map((u) => (
                      <div key={u.unit_id} className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800 truncate">{u.unit_name}</span>
                        <span className="font-mono font-semibold text-[#14532D] tabular-nums whitespace-nowrap">
                          {u.process_count} BP · {u.sop_published_count}/{u.sop_count} SOP · {u.kpi_avg_pct}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. About Section */}
        <section id="about" className="border-b border-slate-200 bg-white py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
                  About the Platform
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  One Integrated System for General Affairs
                </h2>
                <p className="mt-4 text-base leading-relaxed text-slate-600">
                  Lazuardi GA Processfolio merupakan platform digital terintegrasi untuk mengelola
                  seluruh proses kerja General Affairs, memastikan setiap aktivitas memiliki
                  standar, tanggung jawab, target, dan evaluasi yang terukur.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
                <div className="rounded-xl border border-slate-200 bg-[#F4F6F5] p-6">
                  <p className="font-mono text-xs font-semibold text-[#14532D]">01</p>
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                    Standardized Process
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    Setiap jabatan terhubung langsung dengan peta proses bisnis, SOP resmi, dan
                    instruksi kerja harian yang seragam.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-[#F4F6F5] p-6">
                  <p className="font-mono text-xs font-semibold text-[#14532D]">02</p>
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                    Measurable Performance
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    Pelaksanaan tugas harian dan bukti kerja terhubung otomatis ke indikator KPI
                    unit maupun individu.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-[#F4F6F5] p-6">
                  <p className="font-mono text-xs font-semibold text-[#14532D]">03</p>
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                    Continuous Improvement
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    Temuan lapangan dan evaluasi berkala ditindaklanjuti secara sistematis melalui
                    siklus PDCA yang terpantau.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. GA Units Section */}
        <section id="ga-units" className="border-b border-slate-200 bg-[#F4F6F5] py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
                Organizational Scope
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Our General Affairs Units
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Enam unit layanan operasional Sekolah Lazuardi yang terstandarisasi dalam satu
                ekosistem proses dan kinerja.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {GA_UNITS.map((unit) => {
                const Icon = unit.icon;
                return (
                  <div
                    key={unit.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-[#14532D]/40"
                  >
                    <div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-[#14532D]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="mt-4 font-display text-base font-bold text-slate-900">
                        {unit.name}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {unit.shortDesc}
                      </p>
                    </div>

                    <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                      <button
                        type="button"
                        onClick={() => setSelectedUnit(unit)}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14532D] hover:text-[#166534] hover:underline underline-offset-4 whitespace-nowrap"
                      >
                        <span>View Details</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>

                      <a
                        href={unit.portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#14532D] hover:underline underline-offset-4 whitespace-nowrap"
                      >
                        <span>Buka Portal</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Unit Web Portals Directory */}
            <div id="unit-portals" className="mt-14 border-t border-slate-200 pt-12">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
                    Live Operational Systems
                  </p>
                  <h3 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                    Portal Web Unit yang Sudah Berjalan
                  </h3>
                  <p className="mt-2 max-w-2xl text-sm text-slate-600">
                    Akses langsung sistem operasional masing-masing unit General Affairs Sekolah
                    Lazuardi yang telah aktif digunakan.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#14532D] tabular-nums">
                  {RUNNING_UNIT_PORTALS.length} Portal Aktif
                </span>
              </div>

              <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                {RUNNING_UNIT_PORTALS.map((portal) => {
                  const Icon = portal.icon;
                  return (
                    <div
                      key={portal.code}
                      className="flex flex-col gap-4 p-5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-4">
                        <span className="mt-0.5 font-mono text-xs font-semibold text-slate-400 tabular-nums">
                          {portal.code}
                        </span>
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#14532D]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <h4 className="font-display text-base font-bold text-slate-900">
                              {portal.unitName}
                            </h4>
                            <span className="text-xs text-slate-400" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-xs font-medium text-[#14532D]">
                              {portal.portalLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            {portal.description}
                          </p>
                          <p className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-slate-500 break-all">
                            <Globe className="h-3 w-3 shrink-0 text-slate-400" />
                            <span>{portal.url}</span>
                          </p>
                        </div>
                      </div>

                      <a
                        href={portal.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 self-start rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#166534] sm:self-center whitespace-nowrap shrink-0"
                      >
                        <span>Buka Portal</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 6. Integrated Process Section */}
        <section id="process" className="border-b border-slate-200 bg-white py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
                End-to-End Architecture
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                From Process to Performance
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Rantai keterhubungan utuh dari definisi peran hingga perbaikan berkelanjutan.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-7">
              {INTEGRATED_FLOW.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.step}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.25, delay: idx * 0.04 }}
                    className="relative flex flex-col rounded-xl border border-slate-200 bg-[#F4F6F5] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-[#14532D]">
                        {item.step}
                      </span>
                      <Icon className="h-4 w-4 text-[#14532D]" />
                    </div>
                    <h3 className="mt-3 font-display text-xs font-bold tracking-tight text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                    {idx < INTEGRATED_FLOW.length - 1 && (
                      <ArrowRight
                        className="mt-3 hidden h-3.5 w-3.5 text-[#166534] lg:block"
                        aria-hidden="true"
                      />
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. Key Features Section */}
        <section id="features" className="border-b border-slate-200 bg-[#F4F6F5] py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
                Platform Capabilities
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Everything in One Platform
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Sembilan modul terpadu yang dirancang untuk kebutuhan operasional sekolah secara
                menyeluruh.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {KEY_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-xl border border-slate-200 bg-white p-6"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#14532D]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {feat.title}
                      </h3>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 8. Dashboard Preview Section (Synchronized with Portal) */}
        <section id="dashboard-preview" className="border-b border-slate-200 bg-white py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
                  {portalSummary.source === 'live'
                    ? 'Sinkronisasi Data Live · Portal Processfolio'
                    : 'Data Standar Awal · Portal Processfolio'}
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  Operational Performance at a Glance
                </h2>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setPreviewScope('ALL')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    previewScope === 'ALL'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua Unit ({portalSummary.unit_breakdown.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewScope('DOCUMENTED')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    previewScope === 'DOCUMENTED'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ada Dokumen / KPI ({documentedUnitsCount})
                </button>
              </div>
            </div>

            <div className="mt-8 rounded-xl border border-slate-200 bg-[#F4F6F5] p-5 sm:p-6">
              {/* Primary Metric Strip (Matches DashboardView) */}
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Total Unit &amp; Personel</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {m.total_units}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      ({m.total_employees} staf)
                    </span>
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Business Processes</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {m.total_processes}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">SOP (Pub / Total)</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {m.sops_published}/{m.total_sops}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Instruksi Kerja (IK)</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {m.total_work_instructions}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Document Center</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {m.total_documents}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Rata-rata KPI</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-[#14532D] tabular-nums">
                    {m.avg_kpi_pct}%
                  </p>
                </div>
              </div>

              {/* Phase 3 Document & PDCA Governance Sub-strip */}
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <p className="text-[11px] text-slate-500">SOP Draft / Revisi</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-slate-800 tabular-nums">
                    {m.sops_draft}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <p className="text-[11px] text-slate-500">SOP Menunggu Approval</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-amber-700 tabular-nums">
                    {m.sops_pending_approval}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <p className="text-[11px] text-slate-500">Mendekati / Lewat Review</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-slate-800 tabular-nums">
                    {m.docs_due_review} / {m.docs_overdue_review}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <p className="text-[11px] text-slate-500">Tugas Tertunda / PDCA</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-slate-800 tabular-nums">
                    {m.overdue_tasks} / {m.open_improvements}
                  </p>
                </div>
              </div>

              {/* Unit Breakdown Table (Matches Portal Rekapitulasi 6 Unit) */}
              <div className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Rekapitulasi {portalSummary.unit_breakdown.length} Unit General Affairs
                  </h3>
                  <span className="text-xs text-slate-500">
                    {portalSummary.source === 'live' && portalSummary.updated_at
                      ? `Diperbarui ${new Date(portalSummary.updated_at).toLocaleString('id-ID')}`
                      : 'Data Baseline Portal Processfolio'}
                  </span>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-4">Unit</th>
                        <th className="py-2.5 pr-4 text-right">Personel</th>
                        <th className="py-2.5 pr-4 text-right">Proses</th>
                        <th className="py-2.5 pr-4 text-right">SOP Pub/Total</th>
                        <th className="py-2.5 pr-4 text-right">IK</th>
                        <th className="py-2.5 pr-4 text-right">Dokumen</th>
                        <th className="py-2.5 pr-4 text-right">KPI Avg</th>
                        <th className="py-2.5 text-right">Work Open</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visiblePreviewUnits.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-6 text-center text-xs text-slate-500">
                            Belum ada unit yang memenuhi filter ini.
                          </td>
                        </tr>
                      ) : (
                        visiblePreviewUnits.map((u) => (
                          <tr key={u.unit_id} className="hover:bg-slate-50/60">
                            <td className="py-3 pr-4">
                              <p className="font-semibold text-slate-900">{u.unit_name}</p>
                              <p className="font-mono text-[11px] text-slate-500">
                                {u.unit_code} · {u.unit_id}
                              </p>
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                              {u.staff_count}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                              {u.process_count}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                              {u.sop_published_count}/{u.sop_count}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                              {u.wi_count}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                              {u.doc_count}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono font-bold text-[#14532D] tabular-nums">
                              {u.kpi_avg_pct}%
                            </td>
                            <td className="py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                              {u.work_open_count}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 9. PDCA Section */}
        <section id="pdca" className="border-b border-slate-200 bg-[#F4F6F5] py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
                Operational Methodology
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Continuous Improvement Culture
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {PDCA_ITEMS.map((item) => (
                <div
                  key={item.phase}
                  className="rounded-xl border border-slate-200 bg-white p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xl font-bold text-[#14532D]">
                      {item.phase}
                    </span>
                    <span className="font-mono text-xs text-slate-400">{item.step}</span>
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 10. GA Manager Curriculum Vitae */}
        <GaManagerCvSection />

        {/* 11. Struktur Organisasi General Affairs 2026-2027 */}
        <OrgStructureLandingSection />

        {/* 12. Reporting General Affairs TA 26/27 Semester 1 */}
        <GaReportingLandingSection />

        {/* 13. Achievement: Surat Penghargaan & Training */}
        <GaAchievementLandingSection onNavigateLogin={onNavigateLogin} />

        {/* 14. Strategic Plan & Implementasi TA 2026/2027 */}
        <GaStrategicPlanLandingSection />

        {/* 15. Portal Portofolio Staff GA */}
        <StaffPortfolioLandingSection onNavigateLogin={onNavigateLogin} />

        {/* 16. Call To Action + Contact Section */}
        <section id="contact" className="bg-white py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
              {/* CTA Block */}
              <div className="flex flex-col justify-between rounded-xl bg-[#14532D] p-8 text-white sm:p-10 lg:col-span-6">
                <div>
                  <Compass className="h-7 w-7 text-emerald-200" />
                  <h2 className="mt-5 font-display text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                    Let&apos;s Build Better Operational Excellence
                  </h2>
                  <p className="mt-4 max-w-lg text-base leading-relaxed text-emerald-100">
                    A unified system for a more organized, accountable, and continuously improving
                    General Affairs team.
                  </p>
                </div>

                <div className="mt-8">
                  <button
                    type="button"
                    onClick={onNavigateLogin}
                    className="inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-bold text-[#14532D] transition-colors hover:bg-emerald-50 whitespace-nowrap shrink-0"
                  >
                    <span>Access GA Processfolio</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <p className="mt-4 text-xs text-emerald-200">
                    Gunakan akun Google Workspace @lazuardi.sch.id untuk masuk sesuai peran Anda.
                  </p>
                </div>
              </div>

              {/* Contact / Access Inquiry Form */}
              <div className="rounded-xl border border-slate-200 bg-[#F4F6F5] p-8 lg:col-span-6">
                <div className="flex items-center gap-2.5">
                  <Mail className="h-5 w-5 text-[#14532D]" />
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Hubungi Tim General Affairs Lazuardi
                  </h3>
                </div>
                <p className="mt-1.5 text-sm text-slate-600">
                  Butuh aktivasi akses unit atau pertanyaan terkait standar proses? Kirim pesan ke
                  koordinator GA.
                </p>

                {contactSent ? (
                  <div className="mt-6 rounded-lg border border-emerald-200 bg-white p-5">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#14532D] shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Pesan Berhasil Dicatat
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          Terima kasih. Permintaan informasi atau aktivasi akses Anda telah
                          diteruskan ke administrator General Affairs Sekolah Lazuardi.
                        </p>
                        <button
                          type="button"
                          onClick={() => setContactSent(false)}
                          className="mt-3 text-xs font-semibold text-[#14532D] hover:underline"
                        >
                          Kirim pesan lain
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit} className="mt-5 space-y-4">
                    {contactError && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                        {contactError}
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">Nama</label>
                        <input
                          type="text"
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Nama lengkap"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">Email</label>
                        <input
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="nama@lazuardi.sch.id"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Unit Terkait
                      </label>
                      <select
                        value={contactUnit}
                        onChange={(e) => setContactUnit(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                      >
                        {GA_UNITS.map((u) => (
                          <option key={u.id} value={u.name}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Pesan</label>
                      <textarea
                        rows={3}
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        placeholder="Tuliskan kebutuhan akses atau pertanyaan operasional..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
                    >
                      Kirim Pesan
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 16. Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div>
            <img
              src={lazuardiLogo}
              alt="Lazuardi Global Compassionate School"
              referrerPolicy="no-referrer"
              className="h-9 w-auto object-contain"
            />
            <p className="mt-2.5 text-sm font-semibold text-slate-800">
              General Affairs Process Management System.
            </p>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              One System. One Standard. Better Service.
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 md:items-end">
            <button
              type="button"
              onClick={onNavigateLogin}
              className="text-xs font-semibold text-[#14532D] hover:underline"
            >
              Masuk ke Sistem →
            </button>
            <p className="text-xs text-slate-500">© Lazuardi School.</p>
          </div>
        </div>
      </footer>

      {/* Unit Details Modal */}
      {selectedUnit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unit-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-[#14532D]">
                  <selectedUnit.icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="unit-modal-title" className="font-display text-lg font-bold text-slate-900">
                    {selectedUnit.name}
                  </h3>
                  <p className="text-xs text-slate-500">{selectedUnit.shortDesc}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUnit(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Tutup detail unit"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">Ruang Lingkup Unit</p>
                <ul className="mt-2 space-y-1.5 text-slate-700">
                  {selectedUnit.scope.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-[#14532D] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">Proses Bisnis Utama</p>
                <ul className="mt-2 space-y-1 text-xs text-slate-700">
                  {selectedUnit.keyProcesses.map((bp) => (
                    <li key={bp}>· {bp}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 bg-[#F4F6F5] p-3.5">
                <p className="text-[11px] font-semibold text-slate-500 uppercase">Fokus KPI Unit</p>
                <p className="mt-1 text-xs font-semibold text-[#14532D]">{selectedUnit.kpiFocus}</p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-semibold text-slate-500 uppercase">
                  Portal Web Unit Berjalan
                </p>
                <a
                  href={selectedUnit.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#14532D] hover:underline break-all"
                >
                  <span>{selectedUnit.portalUrl}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedUnit(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
              <a
                href={selectedUnit.portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#14532D] px-4 py-2 text-sm font-semibold text-[#14532D] hover:bg-emerald-50"
              >
                <span>Buka Portal Unit</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setSelectedUnit(null);
                  onNavigateLogin();
                }}
                className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
              >
                Masuk untuk Kelola Unit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
