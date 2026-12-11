import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Database,
  FileCode2,
  FileText,
  GitBranch,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import type { SessionInfo } from '../shared/schema';
import { AuditLogsView } from './components/AuditLogsView';
import { BusinessProcessesView } from './components/BusinessProcessesView';
import { DashboardView } from './components/DashboardView';
import { DatabaseSetupPanel } from './components/DatabaseSetupPanel';
import { DeliverablesView } from './components/DeliverablesView';
import { JobDescriptionsView } from './components/JobDescriptionsView';
import { LandingPage } from './components/LandingPage';
import { LoginScreen } from './components/LoginScreen';
import { OrganizationView } from './components/OrganizationView';
import { ProcessFlowchartView } from './components/ProcessFlowchartView';
import { UsersView } from './components/UsersView';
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

type NavTab =
  | 'dashboard'
  | 'units'
  | 'job_descriptions'
  | 'business_processes'
  | 'flowcharts'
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

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: string[];
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'units', label: 'Organisasi & Jabatan', icon: Building2 },
  { id: 'job_descriptions', label: 'Job Description', icon: FileText },
  { id: 'business_processes', label: 'Business Process', icon: GitBranch },
  { id: 'flowcharts', label: 'Process Flowchart', icon: Workflow },
  { id: 'users', label: 'Pengguna & RBAC', icon: Users },
  { id: 'setup', label: 'Database & Drive', icon: Database, roles: ['SUPER_ADMIN', 'GA_MANAGER'] },
  { id: 'audit', label: 'Log Audit', icon: History },
  {
    id: 'deliverables',
    label: 'Apps Script & Panduan',
    icon: FileCode2,
    roles: ['SUPER_ADMIN', 'GA_MANAGER'],
  },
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
            <span className="font-display text-lg font-bold tracking-tight text-[#14532D] whitespace-nowrap shrink-0">
              Lazuardi GA Processfolio
            </span>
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
          <span className="font-display text-base font-bold tracking-tight text-[#14532D] whitespace-nowrap">
            Lazuardi GA Processfolio
          </span>
          <p className="mt-0.5 text-xs text-slate-500">General Affairs · Phase 2</p>
        </div>

        <nav className="flex-1 space-y-1 p-4" aria-label="Navigasi utama">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFocusedJdId(null);
                  setFocusedProcessId(null);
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
              <span className="font-display text-base font-bold text-[#14532D]">
                Lazuardi GA Processfolio
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-4">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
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
          {activeTab === 'dashboard' && (
            <DashboardView session={session} onNavigate={(tab) => setActiveTab(tab)} />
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
            />
          )}
          {activeTab === 'flowcharts' && (
            <ProcessFlowchartView
              session={session}
              onToast={showToast}
              initialProcessId={focusedFlowchartProcessId}
            />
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
