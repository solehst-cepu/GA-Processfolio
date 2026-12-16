import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Camera,
  CheckSquare,
  ClipboardList,
  Clock,
  Compass,
  Database,
  ExternalLink,
  FileCheck2,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Gauge,
  GitBranch,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  Target,
  Ticket,
  TrendingUp,
  Users,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import type { SessionInfo, WorkNotificationItem } from '../shared/schema';
import { AchievementView } from './components/AchievementView';
import { AuditLogsView } from './components/AuditLogsView';
import { BusinessProcessesView } from './components/BusinessProcessesView';
import { ChecklistsView } from './components/ChecklistsView';
import { DashboardView } from './components/DashboardView';
import { DatabaseSetupPanel } from './components/DatabaseSetupPanel';
import { DeliverablesView } from './components/DeliverablesView';
import { DocumentCenterView } from './components/DocumentCenterView';
import { DocumentControlView } from './components/DocumentControlView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EvidenceManagementView } from './components/EvidenceManagementView';
import { GaStrategicPlanLandingSection } from './components/GaStrategicPlanLandingSection';
import { JobDescriptionsView } from './components/JobDescriptionsView';
import { KpiAssignmentsView } from './components/KpiAssignmentsView';
import { KpiMasterView } from './components/KpiMasterView';
import { KpiRealizationsView } from './components/KpiRealizationsView';
import { LandingPage } from './components/LandingPage';
import { LoginScreen } from './components/LoginScreen';
import { OrganizationView } from './components/OrganizationView';
import { PerformanceDashboardView } from './components/PerformanceDashboardView';
import { PerformanceReportsView } from './components/PerformanceReportsView';
import { PerformanceReviewView } from './components/PerformanceReviewView';
import { ProcessFlowchartView } from './components/ProcessFlowchartView';
import { SopManagementView } from './components/SopManagementView';
import { StaffPortfolioView } from './components/StaffPortfolioView';
import { UsersView } from './components/UsersView';
import { WorkAssignmentsView } from './components/WorkAssignmentsView';
import { WorkInstructionsView } from './components/WorkInstructionsView';
import { WorkLogsView } from './components/WorkLogsView';
import { WorkMonitoringView } from './components/WorkMonitoringView';
import { WorkOrdersView } from './components/WorkOrdersView';
import { WorkVerificationView } from './components/WorkVerificationView';
import lazuardiLogo from './assets/images/lazuardi-logo.png';
import { api, setClientSpreadsheetId, setTokenExpiredHandler } from './lib/api';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  isTokenNearExpiry,
  logout,
  refreshGoogleToken,
} from './lib/auth';

export type NavTab =
  | 'dashboard'
  | 'strategic_plan'
  | 'units'
  | 'staff_portfolios'
  | 'job_descriptions'
  | 'business_processes'
  | 'flowcharts'
  | 'sops'
  | 'work_instructions'
  | 'document_center'
  | 'document_control'
  | 'work_assignments'
  | 'work_orders'
  | 'work_logs'
  | 'checklists'
  | 'evidence'
  | 'work_verification'
  | 'work_monitoring'
  | 'kpi_master'
  | 'unit_kpi'
  | 'individual_kpi'
  | 'kpi_realization'
  | 'performance_dashboard'
  | 'performance_review'
  | 'performance_reports'
  | 'achievement'
  | 'users'
  | 'setup'
  | 'audit'
  | 'deliverables';

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

const ROLE_DISPLAY: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  GA_MANAGER: 'GA Manager',
  UNIT_HEAD: 'Unit Head',
  STAFF: 'Staff',
};

type NavSectionName =
  | 'ORGANISASI & PROSES'
  | 'DOCUMENT MANAGEMENT'
  | 'WORK MANAGEMENT'
  | 'KPI & PERFORMANCE'
  | 'SISTEM & KONTROL';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  section: NavSectionName;
  icon: React.ComponentType<{ className?: string }>;
  roles?: string[];
}> = [
  { id: 'dashboard', label: 'Dashboard', section: 'ORGANISASI & PROSES', icon: LayoutDashboard },
  { id: 'strategic_plan', label: 'Strategic Plan 26/27', section: 'ORGANISASI & PROSES', icon: Compass },
  { id: 'units', label: 'Organisasi & Jabatan', section: 'ORGANISASI & PROSES', icon: Building2 },
  { id: 'staff_portfolios', label: 'Portofolio Staff GA', section: 'ORGANISASI & PROSES', icon: Briefcase },
  { id: 'job_descriptions', label: 'Job Description', section: 'ORGANISASI & PROSES', icon: FileText },
  { id: 'business_processes', label: 'Business Process', section: 'ORGANISASI & PROSES', icon: GitBranch },
  { id: 'flowcharts', label: 'Process Flowchart', section: 'ORGANISASI & PROSES', icon: Workflow },
  { id: 'sops', label: 'SOP Management', section: 'DOCUMENT MANAGEMENT', icon: FileCheck2 },
  { id: 'work_instructions', label: 'Instruksi Kerja', section: 'DOCUMENT MANAGEMENT', icon: Wrench },
  { id: 'document_center', label: 'Document Center', section: 'DOCUMENT MANAGEMENT', icon: FolderOpen },
  { id: 'document_control', label: 'Document Control', section: 'DOCUMENT MANAGEMENT', icon: ShieldCheck },
  { id: 'work_assignments', label: 'Work Assignment', section: 'WORK MANAGEMENT', icon: ClipboardList },
  { id: 'work_orders', label: 'Work Order', section: 'WORK MANAGEMENT', icon: Ticket },
  { id: 'work_logs', label: 'Work Logs', section: 'WORK MANAGEMENT', icon: Clock },
  { id: 'checklists', label: 'Checklist', section: 'WORK MANAGEMENT', icon: CheckSquare },
  { id: 'evidence', label: 'Evidence Management', section: 'WORK MANAGEMENT', icon: Camera },
  {
    id: 'work_verification',
    label: 'Work Verification',
    section: 'WORK MANAGEMENT',
    icon: ShieldCheck,
    roles: ['SUPER_ADMIN', 'GA_MANAGER', 'UNIT_HEAD'],
  },
  { id: 'work_monitoring', label: 'Work Monitoring', section: 'WORK MANAGEMENT', icon: Activity },
  { id: 'kpi_master', label: 'KPI Master', section: 'KPI & PERFORMANCE', icon: Layers },
  {
    id: 'unit_kpi',
    label: 'Unit KPI',
    section: 'KPI & PERFORMANCE',
    icon: Target,
    roles: ['SUPER_ADMIN', 'GA_MANAGER', 'UNIT_HEAD'],
  },
  { id: 'individual_kpi', label: 'Individual KPI', section: 'KPI & PERFORMANCE', icon: Award },
  { id: 'kpi_realization', label: 'KPI Realization', section: 'KPI & PERFORMANCE', icon: TrendingUp },
  {
    id: 'performance_dashboard',
    label: 'Performance Dashboard',
    section: 'KPI & PERFORMANCE',
    icon: BarChart3,
  },
  {
    id: 'performance_review',
    label: 'Performance Review',
    section: 'KPI & PERFORMANCE',
    icon: Gauge,
    roles: ['SUPER_ADMIN', 'GA_MANAGER', 'UNIT_HEAD'],
  },
  {
    id: 'performance_reports',
    label: 'Performance Reports',
    section: 'KPI & PERFORMANCE',
    icon: FileSpreadsheet,
  },
  {
    id: 'achievement',
    label: 'Achievement & Sertifikat',
    section: 'KPI & PERFORMANCE',
    icon: Award,
  },
  { id: 'users', label: 'Pengguna & RBAC', section: 'SISTEM & KONTROL', icon: Users },
  { id: 'setup', label: 'Database & Drive', section: 'SISTEM & KONTROL', icon: Database, roles: ['SUPER_ADMIN', 'GA_MANAGER'] },
  { id: 'audit', label: 'Log Audit', section: 'SISTEM & KONTROL', icon: History },
  {
    id: 'deliverables',
    label: 'Apps Script & Panduan',
    section: 'SISTEM & KONTROL',
    icon: FileCode2,
    roles: ['SUPER_ADMIN', 'GA_MANAGER'],
  },
];

const NAV_SECTIONS: NavSectionName[] = [
  'ORGANISASI & PROSES',
  'DOCUMENT MANAGEMENT',
  'WORK MANAGEMENT',
  'KPI & PERFORMANCE',
  'SISTEM & KONTROL',
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [publicView, setPublicView] = useState<'landing' | 'login'>(() =>
    typeof window !== 'undefined' && window.location.hash === '#login' ? 'login' : 'landing'
  );
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [focusedJdId, setFocusedJdId] = useState<string | null>(null);
  const [focusedProcessId, setFocusedProcessId] = useState<string | null>(null);
  const [focusedFlowchartProcessId, setFocusedFlowchartProcessId] = useState<string | null>(null);
  const [focusedSopId, setFocusedSopId] = useState<string | null>(null);
  const [createSopForProcessId, setCreateSopForProcessId] = useState<string | null>(null);
  const [focusedWiId, setFocusedWiId] = useState<string | null>(null);
  const [createWiForSopId, setCreateWiForSopId] = useState<string | null>(null);
  const [focusedWorkId, setFocusedWorkId] = useState<string | null>(null);
  const [focusedWoId, setFocusedWoId] = useState<string | null>(null);
  const [focusedSubmissionId, setFocusedSubmissionId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<WorkNotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [tokenNearExpiry, setTokenNearExpiry] = useState(false);
  const [sessionRenewalOpen, setSessionRenewalOpen] = useState(false);
  const [renewingSession, setRenewingSession] = useState(false);
  const [sessionRenewalError, setSessionRenewalError] = useState<string | null>(null);

  const renewalPromiseRef = useRef<Promise<string | null> | null>(null);
  const renewalResolverRef = useRef<((token: string | null) => void) | null>(null);

  const navigatePublic = useCallback((view: 'landing' | 'login') => {
    setPublicView(view);
    if (typeof window !== 'undefined') {
      if (view === 'login') {
        window.history.replaceState(null, '', '#login');
      } else {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const refreshSession = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      setSession(null);
      return;
    }

    try {
      const s = await api.getSession();
      if (s.spreadsheetId) {
        setClientSpreadsheetId(s.spreadsheetId);
      }
      setSession(s);
      setNeedsAuth(false);
      setAuthError(null);
      setTokenNearExpiry(isTokenNearExpiry());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memverifikasi akun.';
      setAuthError(msg);
      setSession(null);
      setNeedsAuth(true);
    }
  }, []);

  useEffect(() => {
    setTokenExpiredHandler(async () => {
      if (renewalPromiseRef.current) {
        return renewalPromiseRef.current;
      }

      const promise = (async (): Promise<string | null> => {
        clearAccessToken();
        try {
          const fresh = await refreshGoogleToken();
          setTokenNearExpiry(false);
          setSessionRenewalOpen(false);
          setSessionRenewalError(null);
          return fresh;
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Token Google Workspace telah kedaluwarsa. Klik tombol di bawah untuk memperpanjang sesi.';
          setSessionRenewalError(msg);
          setSessionRenewalOpen(true);

          return new Promise<string | null>((resolve) => {
            renewalResolverRef.current = resolve;
          });
        } finally {
          renewalPromiseRef.current = null;
        }
      })();

      renewalPromiseRef.current = promise;
      return promise;
    });

    return () => {
      setTokenExpiredHandler(null);
    };
  }, []);

  useEffect(() => {
    if (needsAuth || !session) return;
    const timer = window.setInterval(() => {
      setTokenNearExpiry(isTokenNearExpiry());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [needsAuth, session]);

  useEffect(() => {
    const unsub = initAuth(
      () => {
        setAuthReady(true);
        void refreshSession();
      },
      () => {
        setAuthReady(true);
        setNeedsAuth(true);
        setSession(null);
      }
    );
    return () => unsub();
  }, [refreshSession]);

  const loadNotifications = useCallback(async () => {
    if (!session || session.needsSetup || !session.user) return;
    try {
      const res = await api.getWorkNotifications();
      setNotifications(res.notifications || []);
    } catch {
      // Ignore silent notification background fetch errors
    }
  }, [session]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, activeTab]);

  const resetFocusStates = useCallback(() => {
    setFocusedJdId(null);
    setFocusedProcessId(null);
    setFocusedSopId(null);
    setCreateSopForProcessId(null);
    setFocusedWiId(null);
    setCreateWiForSopId(null);
    setFocusedWorkId(null);
    setFocusedWoId(null);
    setFocusedSubmissionId(null);
  }, []);

  const handleLogin = async () => {
    setLoggingIn(true);
    setAuthError(null);
    try {
      await googleSignIn();
      await refreshSession();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      setAuthError(msg);
      await logout().catch(() => undefined);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    if (renewalResolverRef.current) {
      renewalResolverRef.current(null);
      renewalResolverRef.current = null;
    }
    setSessionRenewalOpen(false);
    setSessionRenewalError(null);
    setTokenNearExpiry(false);
    setClientSpreadsheetId(null);
    await logout();
    setSession(null);
    setNeedsAuth(true);
    setActiveTab('dashboard');
    navigatePublic('landing');
  };

  const handleManualSessionRenewal = async () => {
    setRenewingSession(true);
    setSessionRenewalError(null);
    try {
      const freshToken = await refreshGoogleToken();
      setTokenNearExpiry(false);
      setSessionRenewalOpen(false);
      if (renewalResolverRef.current) {
        const resolve = renewalResolverRef.current;
        renewalResolverRef.current = null;
        resolve(freshToken);
      }
      showToast('Sesi Google Workspace berhasil diperpanjang.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperpanjang sesi Google.';
      setSessionRenewalError(msg);
      showToast(msg, 'error');
    } finally {
      setRenewingSession(false);
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F5]">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-4 text-sm text-slate-600">
          Memeriksa sesi Google Workspace...
        </div>
      </div>
    );
  }

  if (needsAuth || !session) {
    if (publicView === 'landing') {
      return <LandingPage onNavigateLogin={() => navigatePublic('login')} />;
    }
    return (
      <LoginScreen
        onLogin={() => void handleLogin()}
        onBackHome={() => navigatePublic('landing')}
        loading={loggingIn}
        errorMessage={authError}
      />
    );
  }

  // Needs initial database setup or awaiting Super Admin user registration
  if (session.needsSetup || !session.user) {
    return (
      <div className="min-h-screen bg-[#F4F6F5]">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
            <img
              src={lazuardiLogo}
              alt="Lazuardi Global Compassionate School"
              referrerPolicy="no-referrer"
              className="h-8 w-auto object-contain sm:h-9 shrink-0"
            />
            <div className="flex items-center gap-4">
              <span className="hidden text-xs text-slate-600 sm:inline">{session.email}</span>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-6 py-8">
          {!session.needsSetup && !session.user ? (
            <div className="rounded-xl border border-amber-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900">Akun Belum Terdaftar pada Database</h2>
              <p className="mt-2 text-sm text-slate-600">
                Email <span className="font-mono font-semibold text-slate-800">{session.email}</span> telah
                berhasil diverifikasi oleh Google Workspace, namun belum ditambahkan ke worksheet{' '}
                <span className="font-mono">USERS</span> pada spreadsheet{' '}
                <span className="font-mono">{session.spreadsheetId}</span>.
              </p>
              <p className="mt-2 text-sm text-slate-600">
                Hubungi Super Admin GA Lazuardi untuk mendaftarkan email Anda beserta role dan unit kerja.
              </p>
            </div>
          ) : (
            <DatabaseSetupPanel
              session={session}
              onRefreshSession={refreshSession}
              onToast={showToast}
              isOnboardingMode
            />
          )}
        </main>

        {toast && (
          <div className="fixed right-5 bottom-5 z-50 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium shadow-lg">
            <span className={toast.tone === 'error' ? 'text-red-700' : 'text-[#14532D]'}>
              {toast.message}
            </span>
          </div>
        )}
      </div>
    );
  }

  const userRole = session.user.role_code;
  const visibleNav = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(userRole));
  const currentNavLabel = visibleNav.find((n) => n.id === activeTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-[#F4F6F5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="border-b border-slate-200 px-6 py-5">
          <img
            src={lazuardiLogo}
            alt="Lazuardi Global Compassionate School"
            referrerPolicy="no-referrer"
            className="h-8 w-auto object-contain"
          />
          <p className="mt-1.5 text-xs text-slate-500">General Affairs · Integrated System</p>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto p-4" aria-label="Navigasi utama">
          {NAV_SECTIONS.map((section) => {
            const items = visibleNav.filter((item) => item.section === section);
            if (items.length === 0) return null;
            return (
              <div key={section}>
                <p className="mb-1.5 px-3 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  {section}
                </p>
                <div className="space-y-1">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          resetFocusStates();
                          setActiveTab(item.id);
                        }}
                        className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#14532D] text-white'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                  {section === 'DOCUMENT MANAGEMENT' && (
                    <a
                      href="https://drive.google.com/drive/folders/1x9koGWDAgD49Bp9bAr9p4udgiCWHQJVr?usp=sharing"
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Folder Dokumen Kerja TA 2026–2027 (Google Drive)"
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#14532D] whitespace-nowrap"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <FolderOpen className="h-4 w-4 shrink-0 text-slate-500" />
                        <span className="truncate">Document (Kerja 26/27)</span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#14532D]" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="rounded-lg bg-[#F4F6F5] p-3">
            <p className="truncate text-xs font-semibold text-slate-900">{session.user.full_name}</p>
            <p className="mt-0.5 truncate text-[11px] text-slate-600">
              {ROLE_DISPLAY[userRole]} · {session.unit?.unit_code || 'GA'}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">{session.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <img
                src={lazuardiLogo}
                alt="Lazuardi Global Compassionate School"
                referrerPolicy="no-referrer"
                className="h-7 w-auto object-contain"
              />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-4 overflow-y-auto p-4">
              {NAV_SECTIONS.map((section) => {
                const items = visibleNav.filter((item) => item.section === section);
                if (items.length === 0) return null;
                return (
                  <div key={section}>
                    <p className="mb-1.5 px-3 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      {section}
                    </p>
                    <div className="space-y-1">
                      {items.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              resetFocusStates();
                              setActiveTab(item.id);
                              setMobileMenuOpen(false);
                            }}
                            className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-3 text-sm font-medium ${
                              active ? 'bg-[#14532D] text-white' : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                      {section === 'DOCUMENT MANAGEMENT' && (
                        <a
                          href="https://drive.google.com/drive/folders/1x9koGWDAgD49Bp9bAr9p4udgiCWHQJVr?usp=sharing"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-3.5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-[#14532D]"
                        >
                          <span className="flex items-center gap-3">
                            <FolderOpen className="h-4 w-4 shrink-0" />
                            <span>Document (Kerja 26/27)</span>
                          </span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#14532D]" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 p-4">
              <p className="text-xs font-semibold text-slate-900">{session.user.full_name}</p>
              <p className="text-[11px] text-slate-500">{ROLE_DISPLAY[userRole]}</p>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
                aria-label="Buka menu navigasi"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="hidden text-slate-400 sm:inline">GA Processfolio</span>
                <span className="hidden text-slate-300 sm:inline">/</span>
                <h1 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                  {currentNavLabel}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {tokenNearExpiry && (
                <button
                  type="button"
                  onClick={() => void handleManualSessionRenewal()}
                  disabled={renewingSession}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                  title="Token Google Workspace berlaku 1 jam. Klik untuk memperpanjang tanpa keluar dari halaman."
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${renewingSession ? 'animate-spin' : ''}`} />
                  <span className="hidden md:inline">
                    {renewingSession ? 'Memperbarui...' : 'Perpanjang Sesi Google'}
                  </span>
                  <span className="md:hidden">Perpanjang</span>
                </button>
              )}

              {/* Operational Notifications Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    const next = !notifOpen;
                    setNotifOpen(next);
                    if (next) void loadNotifications();
                  }}
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  aria-label="Notifikasi Operasional"
                >
                  <Bell className="h-4 w-4" />
                  {notifications.length > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[10px] font-bold text-white">
                      {notifications.length > 9 ? '9+' : notifications.length}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setNotifOpen(false)}
                    />
                    <div className="absolute right-0 z-40 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-xs font-bold text-slate-900">
                          Notifikasi Operasional ({notifications.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => void loadNotifications()}
                          className="text-[11px] font-semibold text-[#14532D] hover:underline"
                        >
                          Segarkan
                        </button>
                      </div>
                      <div className="mt-2 max-h-80 space-y-1.5 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <p className="py-6 text-center text-xs text-slate-500">
                            Tidak ada notifikasi aktif saat ini.
                          </p>
                        ) : (
                          notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                resetFocusStates();
                                if (n.entity_type === 'WORK_ASSIGNMENT') {
                                  setFocusedWorkId(n.entity_id);
                                  setActiveTab('work_assignments');
                                } else if (n.entity_type === 'WORK_ORDER') {
                                  setFocusedWoId(n.entity_id);
                                  setActiveTab('work_orders');
                                } else if (n.entity_type === 'CHECKLIST') {
                                  setFocusedSubmissionId(n.entity_id);
                                  setActiveTab('checklists');
                                }
                              }}
                              className="w-full rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-left transition-colors hover:border-[#14532D]/40 hover:bg-emerald-50/40"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-[11px] font-bold ${
                                    n.severity === 'danger'
                                      ? 'text-red-700'
                                      : n.severity === 'warning'
                                        ? 'text-amber-700'
                                        : n.severity === 'success'
                                          ? 'text-emerald-700'
                                          : 'text-[#14532D]'
                                  }`}
                                >
                                  {n.title}
                                </span>
                                <span className="font-mono text-[10px] text-slate-400">
                                  {n.date.slice(0, 10)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600">{n.description}</p>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold text-slate-900">{session.user.full_name}</p>
                <p className="text-[11px] text-slate-500">
                  {ROLE_DISPLAY[userRole]} · {session.unit?.unit_name || 'General Affairs'}
                </p>
              </div>
              {session.picture ? (
                <img
                  src={session.picture}
                  alt={session.user.full_name}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#14532D] text-xs font-bold text-white">
                  {session.user.full_name.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          <ErrorBoundary
            key={activeTab}
            title="Gagal Memuat Modul"
            onReset={() => setActiveTab('dashboard')}
          >
            {activeTab === 'dashboard' && (
              <DashboardView session={session} onNavigate={(tab) => setActiveTab(tab)} />
            )}
            {activeTab === 'strategic_plan' && (
              <GaStrategicPlanLandingSection embeddedInPortal />
            )}
          {activeTab === 'units' && (
            <OrganizationView
              session={session}
              onToast={showToast}
              onOpenJobDescriptions={(jdId) => {
                setFocusedJdId(jdId || null);
                setActiveTab('job_descriptions');
              }}
              onOpenBusinessProcesses={(processId) => {
                setFocusedProcessId(processId || null);
                setActiveTab('business_processes');
              }}
            />
          )}
          {activeTab === 'staff_portfolios' && (
            <StaffPortfolioView session={session} onToast={showToast} />
          )}
          {activeTab === 'job_descriptions' && (
            <JobDescriptionsView
              session={session}
              onToast={showToast}
              initialSelectedJdId={focusedJdId}
              onOpenBusinessProcess={(processId) => {
                setFocusedProcessId(processId);
                setActiveTab('business_processes');
              }}
            />
          )}
          {activeTab === 'business_processes' && (
            <BusinessProcessesView
              session={session}
              onToast={showToast}
              initialSelectedProcessId={focusedProcessId}
              onOpenFlowchart={(processId) => {
                setFocusedFlowchartProcessId(processId);
                setActiveTab('flowcharts');
              }}
              onOpenJobDescription={(jdId) => {
                setFocusedJdId(jdId);
                setActiveTab('job_descriptions');
              }}
              onCreateSopForProcess={(processId) => {
                setFocusedSopId(null);
                setCreateSopForProcessId(processId);
                setActiveTab('sops');
              }}
            />
          )}
          {activeTab === 'flowcharts' && (
            <ProcessFlowchartView
              session={session}
              onToast={showToast}
              initialProcessId={focusedFlowchartProcessId}
            />
          )}
          {activeTab === 'sops' && (
            <SopManagementView
              session={session}
              onToast={showToast}
              initialSelectedSopId={focusedSopId}
              initialCreateForProcessId={createSopForProcessId}
              onOpenBusinessProcess={(processId) => {
                setFocusedProcessId(processId);
                setActiveTab('business_processes');
              }}
              onOpenWorkInstructions={(wiId, forSopId) => {
                setFocusedWiId(wiId || null);
                setCreateWiForSopId(forSopId || null);
                setActiveTab('work_instructions');
              }}
            />
          )}
          {activeTab === 'work_instructions' && (
            <WorkInstructionsView
              session={session}
              onToast={showToast}
              initialSelectedWiId={focusedWiId}
              initialCreateForSopId={createWiForSopId}
              onOpenSop={(sopId) => {
                setFocusedSopId(sopId);
                setCreateSopForProcessId(null);
                setActiveTab('sops');
              }}
            />
          )}
          {activeTab === 'document_center' && (
            <DocumentCenterView session={session} onToast={showToast} />
          )}
          {activeTab === 'document_control' && (
            <DocumentControlView
              session={session}
              onToast={showToast}
              onOpenSop={(sopId) => {
                setFocusedSopId(sopId);
                setCreateSopForProcessId(null);
                setActiveTab('sops');
              }}
              onOpenWorkInstruction={(wiId) => {
                setFocusedWiId(wiId);
                setCreateWiForSopId(null);
                setActiveTab('work_instructions');
              }}
              onOpenDocumentCenter={() => setActiveTab('document_center')}
            />
          )}
          {activeTab === 'work_assignments' && (
            <WorkAssignmentsView
              session={session}
              onToast={showToast}
              initialWorkId={focusedWorkId}
              onOpenBusinessProcess={(processId) => {
                setFocusedProcessId(processId);
                setActiveTab('business_processes');
              }}
              onOpenSop={(sopId) => {
                setFocusedSopId(sopId);
                setCreateSopForProcessId(null);
                setActiveTab('sops');
              }}
              onOpenWorkInstruction={(wiId) => {
                setFocusedWiId(wiId);
                setCreateWiForSopId(null);
                setActiveTab('work_instructions');
              }}
            />
          )}
          {activeTab === 'work_orders' && (
            <WorkOrdersView
              session={session}
              onToast={showToast}
              initialWorkOrderId={focusedWoId}
            />
          )}
          {activeTab === 'work_logs' && (
            <WorkLogsView session={session} onToast={showToast} />
          )}
          {activeTab === 'checklists' && (
            <ChecklistsView
              session={session}
              onToast={showToast}
              initialSubmissionId={focusedSubmissionId}
            />
          )}
          {activeTab === 'evidence' && (
            <EvidenceManagementView session={session} onToast={showToast} />
          )}
          {activeTab === 'work_verification' && (
            <WorkVerificationView
              session={session}
              onToast={showToast}
              onOpenWorkAssignment={(workId) => {
                setFocusedWorkId(workId);
                setActiveTab('work_assignments');
              }}
              onOpenWorkOrder={(woId) => {
                setFocusedWoId(woId);
                setActiveTab('work_orders');
              }}
              onOpenChecklistSubmission={(subId) => {
                setFocusedSubmissionId(subId);
                setActiveTab('checklists');
              }}
            />
          )}
          {activeTab === 'work_monitoring' && (
            <WorkMonitoringView
              session={session}
              onToast={showToast}
              onOpenWorkAssignment={(workId) => {
                setFocusedWorkId(workId);
                setActiveTab('work_assignments');
              }}
            />
          )}
          {activeTab === 'kpi_master' && (
            <KpiMasterView session={session} onToast={showToast} />
          )}
          {activeTab === 'unit_kpi' && (
            <KpiAssignmentsView level="UNIT" session={session} onToast={showToast} />
          )}
          {activeTab === 'individual_kpi' && (
            <KpiAssignmentsView level="INDIVIDUAL" session={session} onToast={showToast} />
          )}
          {activeTab === 'kpi_realization' && (
            <KpiRealizationsView session={session} onToast={showToast} />
          )}
          {activeTab === 'performance_dashboard' && (
            <PerformanceDashboardView session={session} onToast={showToast} />
          )}
          {activeTab === 'performance_review' && (
            <PerformanceReviewView session={session} onToast={showToast} />
          )}
          {activeTab === 'performance_reports' && (
            <PerformanceReportsView session={session} onToast={showToast} />
          )}
          {activeTab === 'achievement' && (
            <AchievementView session={session} onToast={showToast} />
          )}
          {activeTab === 'users' && <UsersView session={session} onToast={showToast} />}
          {activeTab === 'setup' && (
            <DatabaseSetupPanel
              session={session}
              onRefreshSession={refreshSession}
              onToast={showToast}
            />
          )}
          {activeTab === 'audit' && <AuditLogsView onToast={showToast} />}
          {activeTab === 'deliverables' && <DeliverablesView />}
          </ErrorBoundary>
        </main>
      </div>

      {sessionRenewalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="session-renewal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 id="session-renewal-title" className="text-base font-bold text-slate-900">
                  Sesi Google Workspace Berakhir
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Token akses Google berlaku selama 1 jam demi keamanan akun. Perpanjang sesi untuk
                  melanjutkan aktivitas Anda tanpa kehilangan data yang sedang dikerjakan.
                </p>
              </div>
            </div>

            {sessionRenewalError && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 whitespace-pre-line">
                {sessionRenewalError}
              </div>
            )}

            <div className="mt-5 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={renewingSession}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Keluar Akun
              </button>
              <button
                type="button"
                onClick={() => void handleManualSessionRenewal()}
                disabled={renewingSession}
                className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${renewingSession ? 'animate-spin' : ''}`} />
                <span>{renewingSession ? 'Memperpanjang Sesi...' : 'Perpanjang Sesi Google'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`fixed right-5 bottom-5 z-50 max-w-sm rounded-xl border bg-white px-4 py-3 text-sm font-medium shadow-lg ${
            toast.tone === 'error' ? 'border-red-200 text-red-700' : 'border-emerald-200 text-[#14532D]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
