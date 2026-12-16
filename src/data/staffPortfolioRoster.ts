import type { PublicStaffPortfolioItem } from '../../shared/schema';

export interface GaStaffRosterSeed {
  staff_key: string;
  staff_name: string;
  unit_name: 'GA Manager' | 'LAZMART' | 'DRIVER' | 'RESOURCES' | 'IT' | 'SECURITY';
  position_title: string;
  unit_portal_url?: string;
  default_portfolio?: {
    portfolio_title: string;
    platform: string;
    portfolio_url: string;
    bio: string;
  };
}

export const GA_STAFF_ROSTER_2026_2027: GaStaffRosterSeed[] = [
  {
    staff_key: 'STF-MGR-01',
    staff_name: 'Soleh Sohibudin',
    unit_name: 'GA Manager',
    position_title: 'General Affairs Manager',
    default_portfolio: {
      portfolio_title: 'Curriculum Vitae & Portofolio GA Manager',
      platform: 'Canva Portfolio',
      portfolio_url: 'https://canva.link/4xkjira38s5a21h',
      bio: 'Profil profesional, pengalaman kepemimpinan operasional General Affairs, dan portofolio tata kelola fasilitas Sekolah Lazuardi.',
    },
  },
  // LAZMART
  {
    staff_key: 'STF-KLM-01',
    staff_name: 'Irwan Setiawan',
    unit_name: 'LAZMART',
    position_title: 'Staff Unit Lazmart, Kantin & Antar Jemput',
    unit_portal_url: 'https://lazmart.vercel.app/',
  },
  {
    staff_key: 'STF-KLM-02',
    staff_name: 'Rita Rosita',
    unit_name: 'LAZMART',
    position_title: 'Staff Unit Lazmart, Kantin & Antar Jemput',
    unit_portal_url: 'https://lazmart.vercel.app/',
  },
  // DRIVER
  {
    staff_key: 'STF-DRV-01',
    staff_name: 'Kardi H',
    unit_name: 'DRIVER',
    position_title: 'Driver & Operasional Transportasi',
    unit_portal_url: 'https://transportation-management-system-beta.vercel.app',
  },
  {
    staff_key: 'STF-DRV-02',
    staff_name: 'Andrean N',
    unit_name: 'DRIVER',
    position_title: 'Driver & Operasional Transportasi',
    unit_portal_url: 'https://transportation-management-system-beta.vercel.app',
  },
  {
    staff_key: 'STF-DRV-03',
    staff_name: 'Nur Hidayat',
    unit_name: 'DRIVER',
    position_title: 'Driver & Operasional Transportasi',
    unit_portal_url: 'https://transportation-management-system-beta.vercel.app',
  },
  {
    staff_key: 'STF-DRV-04',
    staff_name: 'Hendar',
    unit_name: 'DRIVER',
    position_title: 'Driver & Operasional Transportasi',
    unit_portal_url: 'https://transportation-management-system-beta.vercel.app',
  },
  {
    staff_key: 'STF-DRV-05',
    staff_name: 'Ratmo',
    unit_name: 'DRIVER',
    position_title: 'Driver & Operasional Transportasi',
    unit_portal_url: 'https://transportation-management-system-beta.vercel.app',
  },
  {
    staff_key: 'STF-DRV-06',
    staff_name: 'Endru',
    unit_name: 'DRIVER',
    position_title: 'Driver & Operasional Transportasi',
    unit_portal_url: 'https://transportation-management-system-beta.vercel.app',
  },
  // RESOURCES
  {
    staff_key: 'STF-RES-01',
    staff_name: 'Slamet A',
    unit_name: 'RESOURCES',
    position_title: 'Staff Resources & Pemeliharaan Sarpras',
    unit_portal_url: 'https://resources-system-new.vercel.app/',
  },
  {
    staff_key: 'STF-RES-02',
    staff_name: 'Aliyas',
    unit_name: 'RESOURCES',
    position_title: 'Staff Resources & Pemeliharaan Sarpras',
    unit_portal_url: 'https://resources-system-new.vercel.app/',
  },
  {
    staff_key: 'STF-RES-03',
    staff_name: 'Harri L',
    unit_name: 'RESOURCES',
    position_title: 'Staff Resources & Pemeliharaan Sarpras',
    unit_portal_url: 'https://resources-system-new.vercel.app/',
  },
  // IT
  {
    staff_key: 'STF-IT-01',
    staff_name: 'Wahyu',
    unit_name: 'IT',
    position_title: 'Staff Information Technology (IT)',
    unit_portal_url: 'https://lazdesk.site/login.php',
  },
  {
    staff_key: 'STF-IT-02',
    staff_name: 'Joko M',
    unit_name: 'IT',
    position_title: 'Staff Information Technology (IT)',
    unit_portal_url: 'https://lazdesk.site/login.php',
  },
  // SECURITY
  {
    staff_key: 'STF-SEC-01',
    staff_name: 'Ismail',
    unit_name: 'SECURITY',
    position_title: 'Personel Security Kampus',
    unit_portal_url: 'https://lsms-lazuardi.vercel.app/',
  },
  {
    staff_key: 'STF-SEC-02',
    staff_name: 'M. Soleh',
    unit_name: 'SECURITY',
    position_title: 'Personel Security Kampus',
    unit_portal_url: 'https://lsms-lazuardi.vercel.app/',
  },
  {
    staff_key: 'STF-SEC-03',
    staff_name: 'Sarmidi',
    unit_name: 'SECURITY',
    position_title: 'Personel Security Kampus',
    unit_portal_url: 'https://lsms-lazuardi.vercel.app/',
  },
  {
    staff_key: 'STF-SEC-04',
    staff_name: 'Sapurohman',
    unit_name: 'SECURITY',
    position_title: 'Personel Security Kampus',
    unit_portal_url: 'https://lsms-lazuardi.vercel.app/',
  },
  {
    staff_key: 'STF-SEC-05',
    staff_name: 'Nurdin',
    unit_name: 'SECURITY',
    position_title: 'Personel Security Kampus',
    unit_portal_url: 'https://lsms-lazuardi.vercel.app/',
  },
  {
    staff_key: 'STF-SEC-06',
    staff_name: 'Andika',
    unit_name: 'SECURITY',
    position_title: 'Personel Security Kampus',
    unit_portal_url: 'https://lsms-lazuardi.vercel.app/',
  },
  {
    staff_key: 'STF-SEC-07',
    staff_name: 'Andreas',
    unit_name: 'SECURITY',
    position_title: 'Personel Security Kampus',
    unit_portal_url: 'https://lsms-lazuardi.vercel.app/',
  },
  {
    staff_key: 'STF-SEC-08',
    staff_name: 'Aditya',
    unit_name: 'SECURITY',
    position_title: 'Personel Security Kampus',
    unit_portal_url: 'https://lsms-lazuardi.vercel.app/',
  },
  {
    staff_key: 'STF-SEC-09',
    staff_name: 'Rizki M',
    unit_name: 'SECURITY',
    position_title: 'Personel Security Kampus',
    unit_portal_url: 'https://lsms-lazuardi.vercel.app/',
  },
  {
    staff_key: 'STF-SEC-10',
    staff_name: 'Cholil F',
    unit_name: 'SECURITY',
    position_title: 'Personel Security Kampus',
    unit_portal_url: 'https://lsms-lazuardi.vercel.app/',
  },
];

export interface MergedStaffPortfolioCard {
  staff_key: string;
  staff_name: string;
  unit_name: string;
  position_title: string;
  unit_portal_url?: string;
  portfolio: PublicStaffPortfolioItem | null;
  isCustomStaff: boolean;
}

export function buildInitialSeedPortfolios(): PublicStaffPortfolioItem[] {
  const items: PublicStaffPortfolioItem[] = [];
  for (const s of GA_STAFF_ROSTER_2026_2027) {
    if (s.default_portfolio) {
      items.push({
        portfolio_id: `PRT-SEED-${s.staff_key}`,
        staff_key: s.staff_key,
        staff_name: s.staff_name,
        unit_name: s.unit_name,
        position_title: s.position_title,
        portfolio_title: s.default_portfolio.portfolio_title,
        platform: s.default_portfolio.platform,
        portfolio_url: s.default_portfolio.portfolio_url,
        bio: s.default_portfolio.bio,
        updated_at: '2026-07-01T00:00:00.000Z',
        storage_scope: 'seed',
      });
    }
  }
  return items;
}

export function mergeStaffRosterWithPortfolios(
  uploadedItems: PublicStaffPortfolioItem[]
): MergedStaffPortfolioCard[] {
  const byKey = new Map<string, PublicStaffPortfolioItem>();
  const byName = new Map<string, PublicStaffPortfolioItem>();

  for (const item of uploadedItems) {
    if (!item.portfolio_url) continue;
    if (item.staff_key) {
      byKey.set(item.staff_key, item);
    }
    if (item.staff_name) {
      byName.set(item.staff_name.trim().toLowerCase(), item);
    }
  }

  const seedDefaults = buildInitialSeedPortfolios();
  for (const seed of seedDefaults) {
    if (!byKey.has(seed.staff_key) && !byName.has(seed.staff_name.trim().toLowerCase())) {
      byKey.set(seed.staff_key, seed);
    }
  }

  const matchedIds = new Set<string>();
  const cards: MergedStaffPortfolioCard[] = GA_STAFF_ROSTER_2026_2027.map((staff) => {
    const match =
      byKey.get(staff.staff_key) || byName.get(staff.staff_name.trim().toLowerCase()) || null;
    if (match) {
      matchedIds.add(match.portfolio_id);
    }
    return {
      staff_key: staff.staff_key,
      staff_name: staff.staff_name,
      unit_name: staff.unit_name,
      position_title: match?.position_title || staff.position_title,
      unit_portal_url: staff.unit_portal_url,
      portfolio: match,
      isCustomStaff: false,
    };
  });

  // Append any extra staff added via Upload Link beyond the base 24 roster
  for (const item of uploadedItems) {
    if (!item.portfolio_url) continue;
    if (matchedIds.has(item.portfolio_id)) continue;
    if (GA_STAFF_ROSTER_2026_2027.some((s) => s.staff_key === item.staff_key)) continue;
    cards.push({
      staff_key: item.staff_key || item.portfolio_id,
      staff_name: item.staff_name,
      unit_name: item.unit_name || 'General Affairs',
      position_title: item.position_title || 'Staff General Affairs',
      portfolio: item,
      isCustomStaff: true,
    });
  }

  return cards;
}

export function getStaffInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'GA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
