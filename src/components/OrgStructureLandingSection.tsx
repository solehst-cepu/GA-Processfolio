import React, { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';

interface ExecutiveNode {
  id: string;
  role?: string;
  name: string;
  highlight?: 'primary' | 'coordinator';
}

interface OrgUnitCardData {
  id: string;
  name: string;
  members: string[];
  subServices?: string[];
  portalUrl: string;
}

const LEADERSHIP_SPINE: ExecutiveNode[] = [
  { id: 'exec-1', name: 'Haidar Bagir' },
  { id: 'exec-2', role: 'Kepala Bidang Pendidikan', name: 'Lubna Assagaf' },
  { id: 'exec-3', role: 'Wakil Kabid Pendidikan', name: 'Sayed Hyder' },
  { id: 'exec-4', role: 'Direktur', name: 'Mustafa Kamil' },
  { id: 'exec-5', role: 'Deputy General Manager', name: 'Andini Fitriani' },
  { id: 'exec-6', role: 'GA Manager', name: 'Soleh Sohibudin', highlight: 'primary' },
  { id: 'exec-7', name: 'Team Operasional', highlight: 'coordinator' },
];

const ORG_UNITS_2026_2027: OrgUnitCardData[] = [
  {
    id: 'lazmart',
    name: 'LAZMART',
    members: ['Irwan Setiawan', 'Rita Rosita'],
    subServices: ['Kantin', 'Antar Jemput'],
    portalUrl: 'https://lazmart.vercel.app/',
  },
  {
    id: 'driver',
    name: 'DRIVER',
    members: ['Kardi H', 'Andrean N', 'Nur Hidayat', 'Hendar', 'Ratmo', 'Endru'],
    portalUrl: 'https://transportation-management-system-beta.vercel.app',
  },
  {
    id: 'resources',
    name: 'RESOURCES',
    members: ['Slamet A', 'Aliyas', 'Harri L'],
    portalUrl: 'https://resources-system-new.vercel.app/',
  },
  {
    id: 'it',
    name: 'IT',
    members: ['Wahyu', 'Joko M'],
    portalUrl: 'https://lazdesk.site/login.php',
  },
  {
    id: 'security',
    name: 'SECURITY',
    members: [
      'Ismail',
      'M. Soleh',
      'Sarmidi',
      'Sapurohman',
      'Nurdin',
      'Andika',
      'Andreas',
      'Aditya',
      'Rizki M',
      'Cholil F',
    ],
    portalUrl: 'https://lsms-lazuardi.vercel.app/',
  },
];

export const OrgStructureLandingSection: React.FC = () => {
  const [selectedUnitId, setSelectedUnitId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const totalPersonnel = useMemo(
    () => ORG_UNITS_2026_2027.reduce((sum, u) => sum + u.members.length, 0),
    []
  );

  const visibleUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ORG_UNITS_2026_2027.filter((unit) => {
      if (selectedUnitId !== 'ALL' && unit.id !== selectedUnitId) return false;
      if (!q) return true;
      const inUnit = unit.name.toLowerCase().includes(q);
      const inMembers = unit.members.some((m) => m.toLowerCase().includes(q));
      const inSub = unit.subServices?.some((s) => s.toLowerCase().includes(q)) ?? false;
      return inUnit || inMembers || inSub;
    });
  }, [selectedUnitId, searchQuery]);

  return (
    <section id="org-structure" className="border-b border-slate-200 bg-[#F4F6F5] py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#166534] uppercase">
              Organizational Governance · 2026–2027
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Struktur Organisasi General Affairs 2026–2027
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Lazuardi — Tata kelola unit operasional sekolah yang membawahi 5 unit utama beserta{' '}
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                {totalPersonnel}
              </span>{' '}
              personel operasional.
            </p>
          </div>

          <a
            href="https://canva.link/f1opeig9cxq246v"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 md:self-auto whitespace-nowrap shrink-0"
          >
            <span>Lihat Bagan di Canva</span>
            <ExternalLink className="h-3.5 w-3.5 text-[#14532D]" />
          </a>
        </div>

        {/* Interactive Filter & Search Bar */}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
            role="tablist"
            aria-label="Filter unit struktur organisasi"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedUnitId === 'ALL'}
              onClick={() => setSelectedUnitId('ALL')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedUnitId === 'ALL'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              5 Unit Utama
            </button>
            {ORG_UNITS_2026_2027.map((unit) => {
              const active = selectedUnitId === unit.id;
              return (
                <button
                  key={unit.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedUnitId(unit.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {unit.name}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama personel atau unit..."
              aria-label="Cari nama personel atau unit"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
            />
          </div>
        </div>

        {/* Vertical Leadership Hierarchy Spine */}
        <div className="mt-10 flex flex-col items-center">
          {LEADERSHIP_SPINE.map((node, index) => {
            const isPrimary = node.highlight === 'primary';
            const isCoordinator = node.highlight === 'coordinator';
            return (
              <React.Fragment key={node.id}>
                <div
                  className={`w-full max-w-sm rounded-xl border px-5 py-3.5 text-center ${
                    isCoordinator
                      ? 'border-[#14532D] bg-[#14532D] text-white'
                      : isPrimary
                      ? 'border-[#14532D]/40 bg-emerald-50 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-900'
                  }`}
                >
                  {node.role && (
                    <p
                      className={`text-[11px] font-semibold tracking-wide uppercase ${
                        isPrimary ? 'text-[#14532D]' : 'text-slate-500'
                      }`}
                    >
                      {node.role}
                    </p>
                  )}
                  <p
                    className={`font-display text-base font-bold ${
                      node.role ? 'mt-0.5' : ''
                    } ${isCoordinator ? 'text-white' : 'text-slate-900'}`}
                  >
                    {node.name}
                  </p>
                </div>

                {index < LEADERSHIP_SPINE.length - 1 && (
                  <div className="h-4 w-px bg-slate-300" aria-hidden="true" />
                )}
              </React.Fragment>
            );
          })}

          {/* Horizontal Branching Connector into 5 Units (Desktop) */}
          <div className="hidden w-full max-w-6xl lg:block" aria-hidden="true">
            <div className="mx-auto h-5 w-px bg-slate-300" />
            <div className="mx-[10%] h-px bg-slate-300" />
            <div className="grid grid-cols-5">
              {ORG_UNITS_2026_2027.map((u) => (
                <div key={u.id} className="flex justify-center">
                  <div className="h-5 w-px bg-slate-300" />
                </div>
              ))}
            </div>
          </div>
          <div className="h-5 w-px bg-slate-300 lg:hidden" aria-hidden="true" />
        </div>

        {/* 5 Operational Unit Columns */}
        {visibleUnits.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              Tidak ada unit atau personel yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedUnitId('ALL');
                setSearchQuery('');
              }}
              className="mt-3 text-xs font-semibold text-[#14532D] hover:underline"
            >
              Reset filter tampilan
            </button>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
              visibleUnits.length === 1
                ? 'mx-auto max-w-md lg:grid-cols-1'
                : visibleUnits.length <= 3
                ? 'lg:grid-cols-3'
                : 'lg:grid-cols-5'
            }`}
          >
            {visibleUnits.map((unit) => {
              const q = searchQuery.trim().toLowerCase();
              return (
                <div
                  key={unit.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
                      <h3 className="font-display text-sm font-bold tracking-tight text-slate-900">
                        {unit.name}
                      </h3>
                      <span className="font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                        {unit.members.length} orang
                      </span>
                    </div>

                    <ol className="mt-3.5 space-y-2">
                      {unit.members.map((member, idx) => {
                        const matched = Boolean(q && member.toLowerCase().includes(q));
                        return (
                          <li
                            key={member}
                            className={`flex items-baseline gap-2.5 text-xs ${
                              matched ? 'font-bold text-[#14532D]' : 'text-slate-700'
                            }`}
                          >
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span>{member}</span>
                          </li>
                        );
                      })}
                    </ol>
                  </div>

                  <div className="mt-5 space-y-3 border-t border-slate-100 pt-3">
                    {unit.subServices && unit.subServices.length > 0 && (
                      <div>
                        <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                          Sub-Layanan
                        </p>
                        <p className="mt-1 text-xs font-medium text-[#14532D]">
                          {unit.subServices.join(' · ')}
                        </p>
                      </div>
                    )}
                    <a
                      href={unit.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline underline-offset-4"
                    >
                      <span>Buka Portal Unit</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="mt-6 text-xs text-slate-500">
          Catatan: nama dan jabatan mengikuti struktur organisasi operasional asli periode 2026–2027.
        </p>
      </div>
    </section>
  );
};
