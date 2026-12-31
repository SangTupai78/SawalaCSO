import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarClock,
  FileText,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ApiError,
  clearAuthToken,
  fetchDashboard,
  getAuthStatus,
  seedDemoData,
  updateAdminCredentials,
} from './lib/apiClient';
import { navigatePortalRoute, parsePortalRoute } from './lib/portalRoutes';
import { normalizeUsername } from './lib/validation';
import type {
  AuthStatus,
  AuthUser,
  ConsultationAppointment,
  ConsultationTicket,
  CsoOfficer,
  MonitorAccount,
  NavTab,
  PortalRoute,
  Satker,
  WaTemplate,
} from './types/crm';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Avatar } from './components/Avatar';
import { OverviewPage } from './components/OverviewPage';
import { LiveChatPage } from './components/LiveChatPage';
import { SatkerPage } from './components/SatkerPage';
import { OfficersPage } from './components/OfficersPage';
import { TemplatesReportsPage } from './components/TemplatesReportsPage';
import { SatkerPortal } from './components/SatkerPortal';
import { PortalLinksModal } from './components/PortalLinksModal';
import { NewTicketModal } from './components/NewTicketModal';
import { SatkerWidgetModal } from './components/SatkerWidgetModal';
import { IntressEmblem } from './components/BrandMark';
import { WelcomeSplash } from './components/WelcomeSplash';
import { MonitoringAccountsPage } from './components/MonitoringAccountsPage';
import { MonitoringDashboard } from './components/MonitoringDashboard';
import { AppointmentsPage } from './components/AppointmentsPage';

interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'error';
}

const ALL_NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'monitoring', label: 'Statistik & Progres', icon: BarChart3 },
  { id: 'inbox', label: 'Antrean & Live Chat', icon: MessageSquare },
  { id: 'appointments', label: 'Agenda Temu Janji', icon: CalendarClock },
  { id: 'satker', label: 'Data Satuan Kerja', icon: Building2 },
  { id: 'officers', label: 'Petugas CSO & WA', icon: Users },
  { id: 'monitors', label: 'Monitoring & Pimpinan', icon: ShieldCheck },
  { id: 'templates', label: 'Template & Laporan', icon: FileText },
];

const PAGE_TITLES: Record<NavTab, string> = {
  overview: 'Ringkasan Layanan',
  monitoring: 'Monitoring & Statistik Penyelesaian',
  inbox: 'Antrean & Live Chat WhatsApp',
  appointments: 'Agenda Temu Janji Konsultasi Kantor',
  satker: 'Direktori Satuan Kerja',
  officers: 'Petugas CSO, WA, Teams & Hak Akses',
  monitors: 'Akun Monitoring Kepala Seksi & Kantor',
  templates: 'Template & Laporan',
};

function CrmWorkspace() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [bootSplashDone, setBootSplashDone] = useState(false);
  const [welcomeSplash, setWelcomeSplash] = useState<{
    userName: string;
    roleLabel: string;
  } | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [portalRoute, setPortalRoute] = useState<PortalRoute>(() => parsePortalRoute());
  const [previewSatkerMode, setPreviewSatkerMode] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [officers, setOfficers] = useState<CsoOfficer[]>([]);
  const [monitors, setMonitors] = useState<MonitorAccount[]>([]);
  const [satkers, setSatkers] = useState<Satker[]>([]);
  const [tickets, setTickets] = useState<ConsultationTicket[]>([]);
  const [appointments, setAppointments] = useState<ConsultationAppointment[]>([]);
  const [templates, setTemplates] = useState<WaTemplate[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [defaultTicketSatkerId, setDefaultTicketSatkerId] = useState<string | undefined>(undefined);
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [linksModalOpen, setLinksModalOpen] = useState(false);
  const [credsModalOpen, setCredsModalOpen] = useState(false);
  const [nextAdminUser, setNextAdminUser] = useState('');
  const [nextAdminPass, setNextAdminPass] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);

  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const goToRoute = useCallback((route: PortalRoute) => {
    setPortalRoute(route);
    navigatePortalRoute(route);
  }, []);

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3400);
  }, []);

  const loadAuthStatus = useCallback(async () => {
    try {
      const status = await getAuthStatus();
      setAuthStatus(status);
    } catch {
      setAuthStatus({ adminConfigured: true, needsAdminSetup: false, envControlled: false });
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    void loadAuthStatus();
    const onHashChange = () => {
      setPortalRoute(parsePortalRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [loadAuthStatus]);

  const handleSignOut = useCallback(() => {
    clearAuthToken();
    setAuthUser(null);
    setPreviewSatkerMode(false);
    setOfficers([]);
    setMonitors([]);
    setSatkers([]);
    setTickets([]);
    setAppointments([]);
    setTemplates([]);
    setSelectedTicketId(null);
    setActiveTab('overview');
    goToRoute('home');
  }, [goToRoute]);

  const refreshDashboard = useCallback(async () => {
    try {
      const data = await fetchDashboard();
      setOfficers(data.officers);
      setMonitors(data.monitors || []);
      setSatkers(data.satkers);
      setTickets(data.tickets);
      setAppointments(data.appointments || []);
      setTemplates(data.templates);
      setAuthUser((prev) => (prev ? { ...prev, permissions: data.permissions } : prev));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        notify('Sesi Anda telah berakhir. Silakan masuk kembali.', 'error');
        handleSignOut();
      } else {
        notify('Gagal memuat data ruang kerja.', 'error');
      }
    }
  }, [handleSignOut, notify]);

  useEffect(() => {
    if (!authUser) return;
    void refreshDashboard();
  }, [authUser?.uid, refreshDashboard]);

  const visibleNavItems = useMemo(() => {
    if (!authUser) return [];
    if (authUser.role === 'admin') return ALL_NAV_ITEMS;
    if (authUser.role === 'monitoring') {
      return ALL_NAV_ITEMS.filter(
        (item) => item.id === 'monitoring' || item.id === 'appointments'
      );
    }
    if (authUser.role === 'cso') {
      return ALL_NAV_ITEMS.filter((item) => {
        if (item.id === 'monitors') return false;
        if (item.id === 'monitoring') return authUser.permissions.exportReports;
        if (item.id === 'satker') return authUser.permissions.manageSatker;
        if (item.id === 'templates') {
          return authUser.permissions.manageTemplates || authUser.permissions.exportReports;
        }
        return true;
      });
    }
    return [];
  }, [authUser]);

  // Keep activeTab valid if role/permissions changed
  useEffect(() => {
    if (
      authUser &&
      (authUser.role === 'cso' || authUser.role === 'monitoring') &&
      !visibleNavItems.some((item) => item.id === activeTab)
    ) {
      setActiveTab(authUser.role === 'monitoring' ? 'monitoring' : 'inbox');
    }
  }, [authUser, visibleNavItems, activeTab]);

  const handleSeedDemo = async () => {
    if (!authUser || seeding) return;
    setSeeding(true);
    try {
      await seedDemoData();
      await refreshDashboard();
      notify('Data contoh CSO, satuan kerja, dan tiket berhasil dimuat.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal memuat data contoh.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleUpdateAdminCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = normalizeUsername(nextAdminUser);
    if (cleanUser.length < 3 || nextAdminPass.length < 6) {
      notify('Username minimal 3 karakter dan password minimal 6 karakter.', 'error');
      return;
    }
    setSavingCreds(true);
    try {
      await updateAdminCredentials(cleanUser, nextAdminPass);
      setCredsModalOpen(false);
      setNextAdminPass('');
      notify('Kredensial admin diperbarui. Gunakan kredensial baru saat masuk berikutnya.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal memperbarui kredensial.', 'error');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleSelectTicketFromAny = (ticketId: string) => {
    setSelectedTicketId(ticketId);
    setActiveTab('inbox');
    setMobileMenuOpen(false);
  };

  const handleOpenNewTicket = (satkerId?: string) => {
    if (!authUser || authUser.role === 'admin') return;
    setDefaultTicketSatkerId(satkerId);
    setNewTicketOpen(true);
  };

  if (!authReady || !bootSplashDone) {
    return (
      <WelcomeSplash
        mode="boot"
        onFinish={() => setBootSplashDone(true)}
      />
    );
  }

  if (welcomeSplash && authUser) {
    return (
      <WelcomeSplash
        mode="welcome"
        userName={welcomeSplash.userName}
        roleLabel={welcomeSplash.roleLabel}
        onFinish={() => setWelcomeSplash(null)}
      />
    );
  }

  if (!authUser) {
    return (
      <>
        <AuthGate
          route={portalRoute}
          authStatus={authStatus}
          onNavigateRoute={goToRoute}
          onRefreshAuthStatus={loadAuthStatus}
          onAuthenticated={(loggedInUser, message) => {
            const roleLabel =
              loggedInUser.role === 'admin'
                ? 'Administrator'
                : loggedInUser.role === 'monitoring'
                ? loggedInUser.title ||
                  (loggedInUser.monitoringScope === 'kepala_kantor'
                    ? 'Kepala Kantor'
                    : 'Kepala Seksi')
                : loggedInUser.role === 'cso'
                ? 'Petugas CSO'
                : 'Pengguna Satuan Kerja';
            setAuthUser(loggedInUser);
            setPreviewSatkerMode(false);
            setActiveTab(
              loggedInUser.role === 'monitoring'
                ? 'monitoring'
                : loggedInUser.role === 'cso'
                ? 'inbox'
                : 'overview'
            );
            setWelcomeSplash({
              userName: loggedInUser.displayName || loggedInUser.username,
              roleLabel,
            });
            goToRoute('home');
            notify(message, 'success');
          }}
        />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg text-xs font-medium border shadow-sm max-w-sm ${
              toast.tone === 'success'
                ? 'bg-emerald-900 text-white border-emerald-800'
                : toast.tone === 'error'
                ? 'bg-red-700 text-white border-red-800'
                : 'bg-slate-900 text-white border-slate-800'
            }`}
          >
            {toast.message}
          </div>
        )}
      </>
    );
  }

  const isAdmin = authUser.role === 'admin';
  const isMonitoring = authUser.role === 'monitoring';
  const showSatkerPortal = authUser.role === 'satker' || (isAdmin && previewSatkerMode);

  if (showSatkerPortal) {
    return (
      <>
        <SatkerPortal
          user={authUser}
          canSwitchToAdmin={isAdmin}
          satkers={satkers}
          officers={officers}
          tickets={tickets}
          appointments={appointments}
          onRefresh={refreshDashboard}
          onSwitchToAdmin={() => setPreviewSatkerMode(false)}
          onSignOut={handleSignOut}
          onNotify={notify}
        />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg text-xs font-medium border shadow-sm max-w-sm ${
              toast.tone === 'success'
                ? 'bg-emerald-900 text-white border-emerald-800'
                : toast.tone === 'error'
                ? 'bg-red-700 text-white border-red-800'
                : 'bg-slate-900 text-white border-slate-800'
            }`}
          >
            {toast.message}
          </div>
        )}
      </>
    );
  }

  const waitingCount = tickets.filter((t) => t.status === 'menunggu' || t.status === 'eskalasi').length;
  const pendingAptCount = appointments.filter((a) => a.status === 'menunggu').length;
  const pendingSatkerCount = satkers.filter((s) => s.approvalStatus === 'pending').length;

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-4 flex items-center gap-2.5 border-b border-slate-200">
          <IntressEmblem size="sm" className="h-6" />
          <span className="h-5 w-px bg-slate-200 shrink-0" aria-hidden="true" />
          <span className="font-display text-base font-bold tracking-tight text-[#102A4C] whitespace-nowrap truncate">
            SawalaCSO
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Menu utama">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badgeCount =
              item.id === 'inbox'
                ? waitingCount
                : item.id === 'appointments'
                ? pendingAptCount
                : item.id === 'satker' && isAdmin
                ? pendingSatkerCount
                : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'text-white/90' : 'text-amber-700 font-semibold'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setLinksModalOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#1E3A5F] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5" />
                Tautan & Registrasi Satker
              </button>

              <button
                type="button"
                onClick={() => setPreviewSatkerMode(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#12453B] bg-white hover:bg-emerald-50 border border-emerald-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Building2 className="w-3.5 h-3.5" />
                Pratinjau Portal Satker
              </button>

              {!authStatus?.envControlled && (
                <button
                  type="button"
                  onClick={() => {
                    setNextAdminUser(authUser.username);
                    setNextAdminPass('');
                    setCredsModalOpen(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Ubah Password Admin
                </button>
              )}
            </>
          )}

          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar name={authUser.displayName} src={authUser.avatarUrl} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {authUser.displayName}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {isAdmin
                    ? 'Administrator'
                    : isMonitoring
                    ? authUser.monitoringScope === 'kepala_kantor'
                      ? 'Kepala Kantor'
                      : 'Kepala Seksi'
                    : 'Petugas CSO'}{' '}
                  · @{authUser.username}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Keluar akun"
              aria-label="Keluar akun"
              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <IntressEmblem size="sm" className="h-6" />
                <span className="h-5 w-px bg-slate-200 shrink-0" aria-hidden="true" />
                <span className="font-display text-base font-bold text-[#102A4C] truncate">SawalaCSO</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup navigasi"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const badgeCount =
                  item.id === 'inbox'
                    ? waitingCount
                    : item.id === 'appointments'
                    ? pendingAptCount
                    : item.id === 'satker' && isAdmin
                    ? pendingSatkerCount
                    : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                      active ? 'bg-[#1E3A5F] text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {badgeCount > 0 && (
                      <span className="font-mono text-xs tabular-nums">{badgeCount}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-2">
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setLinksModalOpen(true);
                    }}
                    className="w-full py-2 text-xs font-semibold text-[#1E3A5F] bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    Tautan & Registrasi Satker
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setPreviewSatkerMode(true);
                    }}
                    className="w-full py-2 text-xs font-semibold text-[#12453B] bg-white border border-emerald-200 rounded-lg cursor-pointer"
                  >
                    Pratinjau Portal Satker
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                Keluar Akun
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-lg font-bold text-slate-900 truncate">
              {PAGE_TITLES[activeTab]}
            </h1>
          </div>

          {!isAdmin && !isMonitoring && (
            <button
              type="button"
              onClick={() => handleOpenNewTicket()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Tiket Konsultasi
            </button>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'overview' && !isMonitoring && (
            <OverviewPage
              isAdmin={isAdmin}
              userDisplayName={authUser.displayName || authUser.username}
              userRoleLabel={isAdmin ? 'Administrator' : 'Petugas CSO'}
              tickets={tickets}
              officers={officers}
              satkers={satkers}
              seeding={seeding}
              onSeedDemo={() => void handleSeedDemo()}
              onOpenNewTicket={() => handleOpenNewTicket()}
              onSelectTicket={handleSelectTicketFromAny}
              onOpenWidget={() => setWidgetOpen(true)}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'monitoring' && (
            <MonitoringDashboard
              user={authUser}
              tickets={tickets}
              officers={officers}
              onNotify={notify}
            />
          )}

          {activeTab === 'monitors' && isAdmin && (
            <MonitoringAccountsPage
              monitors={monitors}
              onRefresh={refreshDashboard}
              onNotify={notify}
            />
          )}

          {activeTab === 'inbox' && (
            <LiveChatPage
              user={authUser}
              tickets={tickets}
              officers={officers}
              templates={templates}
              selectedTicketId={selectedTicketId}
              onSelectTicket={(id) => setSelectedTicketId(id)}
              onRefresh={refreshDashboard}
              onOpenNewTicket={() => handleOpenNewTicket()}
              onNotify={notify}
            />
          )}

          {activeTab === 'appointments' && (
            <AppointmentsPage
              user={authUser}
              appointments={appointments}
              officers={officers}
              satkers={satkers}
              onRefresh={refreshDashboard}
              onNotify={notify}
            />
          )}

          {activeTab === 'satker' && (
            <SatkerPage
              user={authUser}
              satkers={satkers}
              tickets={tickets}
              onRefresh={refreshDashboard}
              onStartTicketForSatker={(satkerId) => handleOpenNewTicket(satkerId)}
              onNotify={notify}
            />
          )}

          {activeTab === 'officers' && (
            <OfficersPage
              user={authUser}
              officers={officers}
              tickets={tickets}
              onRefresh={refreshDashboard}
              onNotify={notify}
            />
          )}

          {activeTab === 'templates' && (
            <TemplatesReportsPage
              user={authUser}
              templates={templates}
              tickets={tickets}
              officers={officers}
              onRefresh={refreshDashboard}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {!isAdmin && !isMonitoring && (
        <NewTicketModal
          open={newTicketOpen}
          satkers={satkers}
          officers={officers}
          defaultSatkerId={defaultTicketSatkerId}
          onClose={() => {
            setNewTicketOpen(false);
            setDefaultTicketSatkerId(undefined);
          }}
          onRefresh={refreshDashboard}
          onCreated={handleSelectTicketFromAny}
          onNeedMasterData={(target) => setActiveTab(target)}
          onNotify={notify}
        />
      )}

      {!isAdmin && !isMonitoring && (
        <SatkerWidgetModal
          open={widgetOpen}
          satkers={satkers}
          officers={officers}
          onClose={() => setWidgetOpen(false)}
          onRefresh={refreshDashboard}
          onNotify={notify}
        />
      )}

      {isAdmin && (
        <PortalLinksModal
          open={linksModalOpen}
          onClose={() => setLinksModalOpen(false)}
          onNotify={notify}
        />
      )}

      {credsModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                Ubah Kredensial Admin
              </h2>
              <button
                type="button"
                onClick={() => setCredsModalOpen(false)}
                aria-label="Tutup modal"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateAdminCreds} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Username Admin Baru
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={nextAdminUser}
                  onChange={(e) => setNextAdminUser(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password Admin Baru
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={nextAdminPass}
                  onChange={(e) => setNextAdminPass(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCredsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCreds}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingCreds ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Non-intrusive Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg text-xs font-medium border shadow-sm max-w-sm ${
            toast.tone === 'success'
              ? 'bg-emerald-900 text-white border-emerald-800'
              : toast.tone === 'error'
              ? 'bg-red-700 text-white border-red-800'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CrmWorkspace />
    </ErrorBoundary>
  );
}
