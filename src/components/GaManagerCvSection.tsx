import React, { useState } from 'react';
import { ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
import solehPortrait from '../assets/images/soleh_sohibudin.jpg';

type CvTab = 'experience' | 'education' | 'roadmap' | 'all';

interface ExperienceItem {
  period: string;
  role: string;
  organization: string;
  description: string;
}

interface EducationItem {
  period: string;
  institution: string;
  detail: string;
}

const EXPERIENCE_ITEMS: ExperienceItem[] = [
  {
    period: '2018 – 2026',
    role: 'Operations / General Affairs Manager',
    organization: 'Lazuardi Global Compassionate School & Millennia World School',
    description:
      'Memimpin operasional dan layanan General Affairs lintas unit pada Lazuardi Global Compassionate School dan Millennia World School.',
  },
  {
    period: '2016 – 2018',
    role: 'Kepala Bagian Operasional',
    organization: 'Millennia World School',
    description:
      'Mengelola operasional harian sekolah, koordinasi tim layanan umum, dan kesiapan fasilitas pembelajaran di Millennia World School.',
  },
  {
    period: '2006 – 2016',
    role: 'Kepala Bagian Umum',
    organization: 'Lazuardi Global Compassionate School',
    description:
      'Bertanggung jawab atas tata kelola sarana prasarana, logistik, transportasi, keamanan, dan dukungan operasional sekolah.',
  },
  {
    period: '2003 – 2006',
    role: 'Kepala Divisi Maintenance',
    organization: 'Lazuardi Global Compassionate School',
    description:
      'Memimpin tim pemeliharaan gedung, utilitas kelistrikan, peralatan teknis, serta perbaikan preventif lingkungan sekolah.',
  },
  {
    period: '2002 – 2003',
    role: 'IT Staff',
    organization: 'Lazuardi Global Compassionate School',
    description:
      'Mendukung operasional infrastruktur teknologi informasi, jaringan komputer, dan perangkat pendukung kegiatan belajar.',
  },
  {
    period: '1999 – 2002',
    role: 'IT Technical Support',
    organization: 'Blink Computer',
    description:
      'Menangani instalasi perangkat keras, troubleshooting sistem, serta layanan dukungan teknis teknologi informasi.',
  },
  {
    period: '1996 – 1999',
    role: 'IT Technical Support',
    organization: 'TM Computer',
    description:
      'Memberikan layanan perakitan, pemeliharaan komputer, dan dukungan teknis operasional bagi pengguna.',
  },
];

const FORMAL_EDUCATION: EducationItem[] = [
  {
    period: '1996 – 2002',
    institution: 'Universitas Pakuan, Bogor',
    detail: 'Sarjana Teknik (S1) · Fakultas Teknik, Jurusan Teknik Elektro',
  },
  {
    period: '1993 – 1996',
    institution: 'STM Negeri Bogor',
    detail: 'Sekolah Teknologi Menengah · Jurusan Elektronika',
  },
  {
    period: '1990 – 1993',
    institution: 'SMP Negeri Batujajar',
    detail: 'Pendidikan Menengah Pertama · Kab. Bandung',
  },
  {
    period: '1984 – 1990',
    institution: 'SD Negeri Sinarjaya I Batujajar',
    detail: 'Pendidikan Dasar · Kab. Bandung',
  },
];

const INFORMAL_EDUCATION: EducationItem[] = [
  {
    period: '2002',
    institution: 'Gage Art Bogor',
    detail: 'Pelatihan Pemrograman Visual Basic (Computer Course)',
  },
  {
    period: '1997',
    institution: 'Pakuan Computer Course',
    detail: 'MS Windows, MS Office, QBasic, Fortran & IT Hardware',
  },
  {
    period: '1996',
    institution: 'Pakuan English Course',
    detail: 'Program Pelatihan Bahasa Inggris',
  },
  {
    period: '1995',
    institution: 'STM Computer Soft Course',
    detail: 'Sistem Operasi Komputer, WordStar, Lotus 123 R24 & AutoCAD R12',
  },
];

const RESEARCH_AND_INTERNSHIPS = [
  {
    period: '2002',
    category: 'Riset Akademik',
    title:
      'Kalkulasi Link Sistem Komunikasi Satelit VSAT (Very Small Aperture Terminal) Dengan Menggunakan Program Visual Basic',
    org: 'Program Studi Teknik Elektro · Universitas Pakuan',
  },
  {
    period: '2001',
    category: 'Magang Industri · 3 Bulan',
    title: 'Satelit Pengendali Utama (SPU) Cibinong — Divisi Network',
    org: 'PT Telekomunikasi Indonesia Tbk.',
  },
  {
    period: '1995',
    category: 'Magang Industri · 3 Bulan',
    title: 'Praktik Kerja Lapangan Bidang Telekomunikasi & Elektronika',
    org: 'PT Telekomunikasi Indonesia Tbk., Bogor',
  },
];

const SKILLS_LIST = [
  { label: 'Management Skill', pct: 90 },
  { label: 'Hard Skill', pct: 88 },
  { label: 'Soft Skill', pct: 88 },
  { label: 'Design Skill', pct: 68 },
];

const AWARDS_LIST = [
  {
    title: 'Karyawan Terbaik — Penghargaan Umroh',
    org: 'Lazuardi Global Compassionate School',
  },
  {
    title: 'Karyawan Terbaik — Forentriv',
    org: 'Lazuardi Global Compassionate School',
  },
];

const STRATEGIC_PLAN_2025_2026 = [
  {
    step: '01',
    title: 'Realisasi Program APBS 2025–2026',
    detail:
      'Merealisasikan seluruh rencana kerja dan anggaran operasional yang telah ditetapkan dalam APBS tahun 2025–2026 secara akuntabel.',
  },
  {
    step: '02',
    title: 'Penataan Struktur & Koordinasi Tim',
    detail:
      'Merapikan struktur organisasi, pembagian peran, dan jalur koordinasi lintas seluruh tim operasional dan enam unit General Affairs.',
  },
  {
    step: '03',
    title: 'Perbaikan Sistem & Pola Kerja',
    detail:
      'Memperbaiki sistem kerja, alur proses bisnis, dan pola eksekusi harian di semua tim operasional agar terukur dan konsisten.',
  },
  {
    step: '04',
    title: 'Penyusunan Buku Panduan Operasional Sekolah',
    detail:
      'Menyusun dan mengimplementasikan buku panduan operasional sekolah terintegrasi sebagai standar rujukan bersama melalui GA Processfolio.',
  },
];

const EXECUTION_PILLARS = [
  { label: 'Plan', pct: 92 },
  { label: 'Design Plan', pct: 90 },
  { label: 'Action Plan', pct: 94 },
  { label: 'Actual Plan', pct: 89 },
];

export const GaManagerCvSection: React.FC = () => {
  const [activeTab, setActiveTab] = useState<CvTab>('experience');
  const [imgError, setImgError] = useState(false);

  const showExperience = activeTab === 'experience' || activeTab === 'all';
  const showEducation = activeTab === 'education' || activeTab === 'all';
  const showRoadmap = activeTab === 'roadmap' || activeTab === 'all';

  return (
    <section id="ga-manager" className="border-b border-slate-200 bg-white py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
              Leadership &amp; Profile
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Curriculum Vitae General Affairs Manager
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Profil kepemimpinan operasional, rekam jejak karier di lingkungan Sekolah Lazuardi,
              latar belakang teknik elektro, serta peta rencana kerja operasional 2025–2026.
            </p>
          </div>

          <a
            href="https://canva.link/4xkjira38s5a21h"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 md:self-auto whitespace-nowrap shrink-0"
          >
            <span>Lihat Dokumen CV Lengkap</span>
            <ExternalLink className="h-3.5 w-3.5 text-[#14532D]" />
          </a>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left Identity & Competency Column */}
          <aside className="rounded-xl border border-slate-200 bg-[#F4F6F5] p-6 lg:col-span-4">
            <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-lg border border-slate-200 bg-slate-200 aspect-[3/4] lg:max-w-none">
              {imgError ? (
                <div className="flex h-full w-full flex-col items-center justify-center bg-[#14532D] text-white">
                  <span className="font-display text-4xl font-bold tracking-tight">SS</span>
                  <span className="mt-2 text-xs text-emerald-100">General Affairs Manager</span>
                </div>
              ) : (
                <img
                  src={solehPortrait}
                  alt="Soleh Sohibudin, ST — General Affairs Manager Sekolah Lazuardi"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover object-top"
                />
              )}
            </div>

            <div className="mt-5">
              <h3 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                Soleh Sohibudin, ST
              </h3>
              <p className="mt-1 text-sm font-semibold text-[#14532D]">
                General Affairs Manager · Operations Manager
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Lazuardi GCS &amp; Millennia WS · 30 Tahun Pengalaman Teknis &amp; Operasional
              </p>
            </div>

            {/* Contact Links */}
            <div className="mt-5 space-y-2.5 border-t border-slate-200 pt-5 text-xs text-slate-700">
              <a
                href="tel:+628989968078"
                className="flex items-center gap-2.5 transition-colors hover:text-[#14532D]"
              >
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#14532D]" />
                <span className="font-mono tabular-nums">+62 8989968078</span>
              </a>
              <a
                href="mailto:soleh.st@lazuardi.sch.id"
                className="flex items-center gap-2.5 transition-colors hover:text-[#14532D]"
              >
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#14532D]" />
                <span className="break-all">soleh.st@lazuardi.sch.id</span>
              </a>
              <a
                href="mailto:soleh.sohibudin@gmail.com"
                className="flex items-center gap-2.5 transition-colors hover:text-[#14532D]"
              >
                <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="break-all">soleh.sohibudin@gmail.com</span>
              </a>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#14532D]" />
                <span>Cimanggu Permai 1, Jl. Portibi M2 No. 4, Bogor</span>
              </div>
              <a
                href="https://sites.google.com/lazuardi.sch.id/operations-lazuardi-gcs/home"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 font-medium text-[#14532D] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                <span>Portal Operations Lazuardi GCS</span>
              </a>
            </div>

            {/* Philosophy / Motto */}
            <div className="mt-5 border-t border-slate-200 pt-5">
              <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Prinsip Kerja
              </p>
              <blockquote className="mt-2 text-xs leading-relaxed text-slate-700">
                “Bermimpi setinggi langit, berimajinasi bahwa mimpi itu menjadi kenyataan, membuat
                desain dan rencana, lalu melaksanakan satu persatu rencana. Mimpi = Kenyataan.”
              </blockquote>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                “Bermimpi adalah awal dari rencana, sementara itu keberhasilan akan didapat jika
                semua rencana bisa dilaksanakan dengan baik.”
              </p>
            </div>

            {/* Skills */}
            <div className="mt-5 border-t border-slate-200 pt-5">
              <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Kompetensi Inti
              </p>
              <div className="mt-3 space-y-3">
                {SKILLS_LIST.map((skill) => (
                  <div key={skill.label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{skill.label}</span>
                      <span className="font-mono text-[11px] font-semibold text-[#14532D] tabular-nums">
                        {skill.pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-[#14532D]"
                        style={{ width: `${skill.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">Bahasa:</span>
                <span>Indonesia (Fasih)</span>
                <span aria-hidden="true">·</span>
                <span>English (Profesional)</span>
              </div>
            </div>

            {/* Awards */}
            <div className="mt-5 border-t border-slate-200 pt-5">
              <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Penghargaan
              </p>
              <ul className="mt-2.5 space-y-2.5">
                {AWARDS_LIST.map((award) => (
                  <li key={award.title}>
                    <p className="text-xs font-semibold text-slate-900">{award.title}</p>
                    <p className="text-[11px] text-slate-500">{award.org}</p>
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          {/* Right Detailed CV Column */}
          <div className="lg:col-span-8">
            {/* Segmented Tab Controls */}
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
              role="tablist"
              aria-label="Bagian Curriculum Vitae"
            >
              {[
                { id: 'experience', label: 'Pengalaman Kerja' },
                { id: 'education', label: 'Pendidikan & Riset' },
                { id: 'roadmap', label: 'Rencana 2025–2026' },
                { id: 'all', label: 'Tampilkan Semua' },
              ].map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id as CvTab)}
                    className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Single-elevation container separating sections cleanly with hairline dividers */}
            <div className="mt-5 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
              {/* Experience Section */}
              {showExperience && (
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Riwayat Pengalaman Kerja
                    </h3>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      1996 – 2026 · 7 Posisi
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {EXPERIENCE_ITEMS.map((item) => (
                      <div
                        key={`${item.period}-${item.role}`}
                        className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-12 sm:gap-4"
                      >
                        <div className="sm:col-span-3">
                          <span className="font-mono text-xs font-semibold text-[#14532D] tabular-nums">
                            {item.period}
                          </span>
                        </div>
                        <div className="sm:col-span-9">
                          <p className="font-display text-sm font-bold text-slate-900">
                            {item.role}
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-slate-500">
                            {item.organization}
                          </p>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Education, Research & Internships */}
              {showEducation && (
                <div className={showExperience ? 'mt-8 border-t border-slate-200 pt-8' : ''}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Pendidikan Formal &amp; Pelatihan
                    </h3>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      1984 – 2002
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-8 md:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Pendidikan Formal
                      </p>
                      <div className="mt-3 divide-y divide-slate-100">
                        {FORMAL_EDUCATION.map((edu) => (
                          <div key={edu.institution} className="py-3 first:pt-0 last:pb-0">
                            <p className="font-mono text-[11px] font-semibold text-[#14532D] tabular-nums">
                              {edu.period}
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-slate-900">
                              {edu.institution}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600">{edu.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Pendidikan Non-Formal &amp; Kursus
                      </p>
                      <div className="mt-3 divide-y divide-slate-100">
                        {INFORMAL_EDUCATION.map((course) => (
                          <div key={course.institution + course.period} className="py-3 first:pt-0 last:pb-0">
                            <p className="font-mono text-[11px] font-semibold text-[#14532D] tabular-nums">
                              {course.period}
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-slate-900">
                              {course.institution}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600">{course.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-8 border-t border-slate-200 pt-6">
                    <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Riset &amp; Pengalaman Magang
                    </p>
                    <div className="mt-3 divide-y divide-slate-100">
                      {RESEARCH_AND_INTERNSHIPS.map((rec) => (
                        <div
                          key={rec.title}
                          className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:gap-4"
                        >
                          <div className="sm:col-span-3">
                            <span className="font-mono text-xs font-semibold text-[#14532D] tabular-nums">
                              {rec.period}
                            </span>
                            <p className="text-[11px] text-slate-500">{rec.category}</p>
                          </div>
                          <div className="sm:col-span-9">
                            <p className="text-xs font-semibold leading-relaxed text-slate-900">
                              {rec.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">{rec.org}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Strategic Roadmap 2025-2026 */}
              {showRoadmap && (
                <div
                  className={
                    showExperience || showEducation ? 'mt-8 border-t border-slate-200 pt-8' : ''
                  }
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        Rencana Jangka Pendek Sebagai Manager Operasional
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Fokus eksekusi dan penguatan tata kelola operasional sekolah
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#14532D] tabular-nums">
                      Periode 2025 – 2026
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                    {STRATEGIC_PLAN_2025_2026.map((plan) => (
                      <div key={plan.step} className="border-b border-slate-100 pb-4 sm:border-b-0">
                        <p className="font-mono text-xs font-semibold text-[#14532D] tabular-nums">
                          {plan.step}
                        </p>
                        <p className="mt-1 font-display text-sm font-bold text-slate-900">
                          {plan.title}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {plan.detail}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 border-t border-slate-200 pt-6">
                    <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Siklus Eksekusi &amp; Pencapaian Kerja
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
                      {EXECUTION_PILLARS.map((pillar) => (
                        <div key={pillar.label}>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-800">{pillar.label}</span>
                            <span className="font-mono text-[11px] font-semibold text-[#14532D] tabular-nums">
                              {pillar.pct}%
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#14532D]"
                              style={{ width: `${pillar.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
