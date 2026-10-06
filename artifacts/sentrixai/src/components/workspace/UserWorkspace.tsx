import { useState, useEffect, useRef, useCallback } from 'react';
import { BrandLogo } from '@/pages/Landing';
import {
  FolderOpen,
  Shield,
  Bell,
  LayoutDashboard,
  UploadCloud,
  LogOut,
  ChevronDown,
  UserCheck,
  ShieldCheck,
  Lock,
  ChevronRight,
  Menu,
  X,
  FileCheck,
  HardDrive,
  Activity,
  CircleAlert,
  CircleCheck,
  ShieldAlert,
  Radio,
  VolumeX,
} from 'lucide-react';
import { apiRequest, formatBytes, type UserAuth, type PersonalFile, type SecurityNotification } from '@/lib/api';
import { playNotificationAlarmOnce, hasNotificationAlarmPlayed, primeSecurityAlarm, getAudioPrimeState, severityToAlarm } from '@/lib/security-alarm';
import { useSecurityStream, type SecurityStreamEvent } from '@/hooks/use-security-stream';
import { MyFilesView } from './MyFilesView';
import { SecurityCenterView } from './SecurityCenterView';
import { NotificationsView } from './NotificationsView';
import { FileUploadModal } from './FileUploadModal';

interface UserWorkspaceProps {
  user: UserAuth;
  onSignOut: () => void;
  onSessionRevoked: () => void;
}

type TabType = 'overview' | 'files' | 'security' | 'notifications';

export function UserWorkspace({ user, onSignOut, onSessionRevoked }: UserWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [totalFiles, setTotalFiles] = useState(0);
  const [totalStorageBytes, setTotalStorageBytes] = useState(0);
  const [recentFiles, setRecentFiles] = useState<PersonalFile[]>([]);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; tone?: 'info' | 'error' } | null>(
    null
  );

  const [trinetraStatus, setTrinetraStatus] = useState<{
    status: 'ONLINE' | 'FALLBACK';
    model?: string;
    reachable: boolean;
  }>({ status: 'ONLINE', model: 'llama3.2:3b', reachable: true });

  // ---- Real-time security stream (SSE) ------------------------------------
  const { state: streamState, lastEvent } = useSecurityStream(true);
  const [liveToast, setLiveToast] = useState<SecurityNotification | null>(null);
  const [soundBlocked, setSoundBlocked] = useState(false);
  // Session-persistent acknowledgement set (storage key: sentrixai-acked-alerts).
  // Presentation-only state: acknowledging hides the banner and stops the alarm
  // for that notification id; it NEVER touches the persisted security records.
  const [ackedAlertIds, setAckedAlertIds] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return JSON.parse(localStorage.getItem('sentrixai-acked-alerts') ?? '[]') as number[];
    } catch {
      return [];
    }
  });
  const ackedAlertIdsRef = useRef<number[]>(ackedAlertIds);
  const soundEnabledRef = useRef(
    typeof window !== 'undefined' ? localStorage.getItem('sentrixai-sound-enabled') !== 'false' : true,
  );
  const alertedEventIdsRef = useRef<Set<string>>(new Set());

  // Prime the AudioContext on the first user gesture (autoplay policy).
  useEffect(() => {
    const prime = () => primeSecurityAlarm();
    window.addEventListener('pointerdown', prime, { once: true });
    window.addEventListener('keydown', prime, { once: true });
    return () => {
      window.removeEventListener('pointerdown', prime);
      window.removeEventListener('keydown', prime);
    };
  }, []);

  const refreshSecurityViews = useCallback(() => {
    fetchWorkspaceStats();
    window.dispatchEvent(new CustomEvent('sentrixai:security-refresh'));
  }, []);

  const dismissLiveToast = useCallback(() => setLiveToast(null), []);

  // CRITICAL acknowledgement: presentation-only. Records the notification id so
  // the banner stays dismissed across refreshes; security records are untouched.
  const acknowledgeCriticalAlert = useCallback((id: number) => {
    setAckedAlertIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id].slice(-100); // bounded
      ackedAlertIdsRef.current = next;
      try {
        localStorage.setItem('sentrixai-acked-alerts', JSON.stringify(next));
      } catch {
        // Storage full/unavailable — dismissal still applies for this session.
      }
      return next;
    });
    setLiveToast((current) => (current && current.id === id ? null : current));
  }, []);

  // Real-time event → refetch the real record, update badge, alarm, toast.
  useEffect(() => {
    if (!lastEvent) return;
    refreshSecurityViews();
    if (lastEvent.kind !== 'notification') return; // alerts/incidents are admin-scope
    if (alertedEventIdsRef.current.has(lastEvent.eventId)) return;
    alertedEventIdsRef.current.add(lastEvent.eventId);

    let cancelled = false;
    void apiRequest<{ items: SecurityNotification[] }>('/api/notifications?pageSize=5')
      .then((res) => {
        if (cancelled) return;
        const fresh = (res.items ?? []).find((n) => String(n.id) === lastEvent.eventId);
        if (!fresh || fresh.readAt) return;
        setLiveToast(fresh);
        // Acknowledged alerts never re-alarm and never re-show their banner.
        if (ackedAlertIdsRef.current.includes(fresh.id)) return;
        if (soundEnabledRef.current) {
          const pattern = severityToAlarm(fresh.severity);
          const alreadyPlayed = hasNotificationAlarmPlayed(fresh.id);
          const played = playNotificationAlarmOnce(fresh.id, pattern);
          // Honest autoplay handling: never claim the alarm sounded when blocked.
          setSoundBlocked(!played && !alreadyPlayed && pattern !== 'low' && getAudioPrimeState() === 'requires-interaction');
        }
        // CRITICAL events stay on screen until explicitly acknowledged;
        // WARNING/INFO keep the existing 10s auto-dismiss behavior.
        if (fresh.severity !== 'critical') {
          window.setTimeout(() => {
            setLiveToast((current) => (current && current.id === fresh.id ? null : current));
          }, 10_000);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [lastEvent, refreshSecurityViews]);

  const fetchWorkspaceStats = async () => {
    try {
      const [filesRes, notifRes] = await Promise.all([
        apiRequest<{ items: PersonalFile[]; total: number }>('/api/files?pageSize=5'),
        apiRequest<{ unreadCount: number }>('/api/notifications?pageSize=1'),
      ]);
      setRecentFiles(filesRes.items || []);
      setTotalFiles(filesRes.total || 0);
      const storage = (filesRes.items || []).reduce((acc, f) => acc + (f.size || 0), 0);
      setTotalStorageBytes(storage);
      setUnreadNotifications(notifRes.unreadCount || 0);
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    fetchWorkspaceStats();
    // Restore an unacknowledged CRITICAL presentation from its persisted
    // notification record after refresh. Loading history never plays an alarm.
    void apiRequest<{ items: SecurityNotification[] }>('/api/notifications?pageSize=100')
      .then((res) => {
        const pending = (res.items ?? []).find(
          (item) => item.severity === 'critical' && !ackedAlertIdsRef.current.includes(item.id),
        );
        if (pending) setLiveToast((current) => (current?.severity === 'critical' ? current : pending));
      })
      .catch(() => undefined);
    fetch('/api/trinetra/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === 'object') {
          setTrinetraStatus({
            status: data.status === 'ONLINE' ? 'ONLINE' : 'FALLBACK',
            model: data.model || 'llama3.2:3b',
            reachable: !!data.reachable,
          });
        }
      })
      .catch(() => {
        setTrinetraStatus({ status: 'FALLBACK', reachable: false });
      });
  }, []);

  const showNotification = (text: string, tone: 'info' | 'error' = 'info') => {
    setToastMessage({ text, tone });
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const navItems = [
    { id: 'overview' as TabType, label: 'Overview', icon: LayoutDashboard },
    { id: 'files' as TabType, label: 'My Files', icon: FolderOpen },
    { id: 'security' as TabType, label: 'Security Center', icon: Shield },
    {
      id: 'notifications' as TabType,
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : undefined,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50/50 flex flex-col antialiased">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-8 py-3 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 text-slate-600 hover:text-slate-900 rounded-lg md:hidden"
            aria-label="Toggle Navigation"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" />
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/80 hidden sm:inline-block">
              WORKSPACE
            </span>
          </div>
        </div>

        {/* Desktop Nav Bar */}
        <nav className="hidden md:flex items-center gap-1 bg-slate-100/70 p-1 rounded-xl border border-slate-200/60">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Side / Profile & Notifications */}
        <div className="flex items-center gap-3">
          {/* Notifications bell */}
          <button
            onClick={() => setActiveTab('notifications')}
            className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition relative cursor-pointer"
            aria-label="Security Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifications > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
            )}
          </button>

          {/* User Profile dropdown */}
          <div className="relative">
            <button
              onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
              className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-slate-100 transition cursor-pointer"
            >
              <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-800 font-bold text-xs flex items-center justify-center border border-indigo-200 shadow-2xs">
                {user.fullName ? user.fullName.slice(0, 2).toUpperCase() : 'US'}
              </div>
              <div className="text-left hidden sm:block">
                <div className="text-xs font-bold text-slate-800 leading-tight truncate max-w-[130px]">
                  {user.fullName || user.email}
                </div>
                <div className="text-[10px] text-slate-400 font-medium capitalize">
                  {user.role.toLowerCase()} operator
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {/* Profile Dropdown Menu */}
            {profileDropdownOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200/80 p-3 z-50 animate-in fade-in-50 duration-100">
                <div className="p-2 border-b border-slate-100 mb-2">
                  <div className="text-xs font-bold text-slate-800 truncate">{user.fullName}</div>
                  <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      ROLE: {user.role}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {user.isEmailVerified ? 'VERIFIED' : 'ACTIVE'}
                    </span>
                  </div>
                </div>

                <div className="text-[11px] text-slate-400 px-2 py-1 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Session protected by Zero Trust</span>
                </div>

                <button
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    onSignOut();
                  }}
                  className="w-full mt-2 flex items-center gap-2 p-2 text-xs font-semibold text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold ${
                  isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-8 space-y-6">
        {/* Workspace Banner */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
          <div className="space-y-1.5 max-w-2xl relative z-10">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1.5 tracking-wide">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {user.isBlocked ? 'RESTRICTED' : 'SECURE'}
              </span>
              <span className="text-xs text-slate-400 font-mono">Zero Trust Active</span>
              <span className="hidden sm:inline-block text-slate-300">•</span>
              <span
                data-testid="live-monitor-indicator"
                title={streamState === 'live' ? 'Real-time security event stream connected' : 'Real-time security event stream reconnecting'}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1.5 border ${
                  streamState === 'live'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-300 animate-pulse'
                }`}
              >
                <Radio className="w-3 h-3" />
                {streamState === 'live' ? 'LIVE SECURITY MONITORING' : 'RECONNECTING…'}
              </span>
              <span className="hidden sm:inline-block text-slate-300">•</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${trinetraStatus.status === 'ONLINE' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                {trinetraStatus.status === 'ONLINE' ? `TRINETRA AI: Local Ollama (${trinetraStatus.model || 'llama3.2:3b'})` : 'TRINETRA AI: Fallback Rule Mode'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-['Space_Grotesk']">
              My Secure Workspace
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              Your files, identity and access are continuously protected by SentrixAI Zero Trust security.
            </p>
          </div>

          <div className="flex items-center gap-3 relative z-10 shrink-0">
            <button
              onClick={() => setUploadModalOpen(true)}
              className="px-5 py-3 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-2xl shadow-sm transition flex items-center gap-2 cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" />
              + Upload Files
            </button>
          </div>
        </div>

        {/* Tab Content Rendering */}
        {activeTab === 'overview' && (
          <div className="space-y-6 animate-in fade-in-50 duration-150">
            {/* Quick Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div
                onClick={() => setActiveTab('files')}
                className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:border-indigo-400/80 transition cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-400">Vault Files</span>
                  <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition">
                    <FolderOpen className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-slate-900">{totalFiles}</div>
                <span className="text-[11px] text-slate-400 mt-1 block">Protected by SHA-256</span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-400">Storage Used</span>
                  <div className="p-2 rounded-xl bg-slate-100 text-slate-600">
                    <HardDrive className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-slate-900">{formatBytes(totalStorageBytes)}</div>
                <span className="text-[11px] text-slate-400 mt-1 block">100 MB Personal Quota</span>
              </div>

              <div
                onClick={() => setActiveTab('security')}
                className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:border-indigo-400/80 transition cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-400">Security Center</span>
                  <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-slate-900">VERIFIED</div>
                <span className="text-[11px] text-slate-400 mt-1 block">Active Sessions & Logs</span>
              </div>

              <div
                onClick={() => setActiveTab('notifications')}
                className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:border-indigo-400/80 transition cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-400">Security Alerts</span>
                  <div className="p-2 rounded-xl bg-rose-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white transition">
                    <Bell className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-slate-900">{unreadNotifications}</div>
                <span className="text-[11px] text-slate-400 mt-1 block">Unread notifications</span>
              </div>
            </div>

            {/* Zero Trust Explainer Mini-Card */}
            <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-white/10 text-emerald-400 shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">Continuous Zero Trust Access Enforcement</h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    SentrixAI evaluates identity, device context, and risk score for every file access.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('security')}
                className="px-4 py-2 text-xs font-bold text-white bg-white/10 hover:bg-white/20 rounded-xl transition flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                View Security Center <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Recent Files Preview */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800">Recent Vault Files</h3>
                <button
                  onClick={() => setActiveTab('files')}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                >
                  View All Files <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {recentFiles.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center">
                  <FolderOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <h4 className="text-sm font-bold text-slate-800">No files in your vault yet</h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                    Upload your first document or image to experience Zero Trust secure storage.
                  </p>
                  <button
                    onClick={() => setUploadModalOpen(true)}
                    className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition"
                  >
                    Upload Files
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                  {recentFiles.map((file) => (
                    <div
                      key={file.fileId}
                      onClick={() => setActiveTab('files')}
                      className="bg-white p-3.5 rounded-2xl border border-slate-200/80 hover:border-indigo-400/80 shadow-2xs hover:shadow-xs transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="capitalize text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {file.category}
                        </span>
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      </div>
                      <h5 className="text-xs font-bold text-slate-800 truncate" title={file.originalFilename}>
                        {file.originalFilename}
                      </h5>
                      <p className="text-[11px] text-slate-400 mt-1 font-mono">{formatBytes(file.size)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'files' && (
          <div className="animate-in fade-in-50 duration-150">
            <MyFilesView onNotify={showNotification} />
          </div>
        )}

        {activeTab === 'security' && (
          <div className="animate-in fade-in-50 duration-150">
            <SecurityCenterView user={user} onNotify={showNotification} streamState={streamState} />
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className="animate-in fade-in-50 duration-150">
            <NotificationsView
              onNotify={showNotification}
              onRefreshUnreadCount={fetchWorkspaceStats}
              onSelfRevoked={onSessionRevoked}
            />
          </div>
        )}
      </main>

      {/* Workspace Footer */}
      <footer className="mt-auto border-t border-slate-200/80 bg-white/70 py-4 px-4 sm:px-8 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">SENTRIXAI</span>
            <span>•</span>
            <span>Zero Trust Personal File Storage</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${trinetraStatus.status === 'ONLINE' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span>{trinetraStatus.status === 'ONLINE' ? `Local Ollama (${trinetraStatus.model || 'llama3.2:3b'}) Online` : 'Fallback Mode Active'}</span>
            <span className="mx-1">•</span>
            <span>© {new Date().getFullYear()} SentrixAI</span>
          </div>
        </div>
      </footer>

      {/* Global Toast Message */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 p-3.5 bg-slate-900 text-white rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-semibold border border-slate-800 animate-in slide-in-from-bottom-3 duration-200">
          <CircleCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Live security event banner (SSE) — auto-dismisses unless CRITICAL;
          CRITICAL persists until the user explicitly acknowledges it */}
      {liveToast && !ackedAlertIds.includes(liveToast.id) && (
        <div
          role="alert"
          data-testid="live-security-banner"
          className={`fixed bottom-6 right-6 z-[60] max-w-sm rounded-2xl shadow-2xl border p-4 animate-in slide-in-from-bottom-3 duration-200 ${
            liveToast.severity === 'critical'
              ? 'bg-rose-950/95 border-rose-500 text-rose-50'
              : 'bg-slate-900/95 border-slate-700 text-slate-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className={`w-5 h-5 shrink-0 ${liveToast.severity === 'critical' ? 'text-rose-400' : 'text-amber-400'}`} />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-black tracking-[0.18em] text-rose-400">
                SECURITY ALERT{liveToast.severity === 'critical' ? ' — CRITICAL SECURITY EVENT DETECTED' : ''}
              </div>
              <p className="mt-1 text-xs font-bold leading-snug">
                {liveToast.type === 'LOGIN_SUCCESS_NEW_DEVICE'
                  ? 'New device sign-in detected.'
                  : liveToast.type === 'LOGIN_SUCCESS_NEW_IP'
                    ? 'Sign-in from a new network location.'
                    : liveToast.type.replaceAll('_', ' ').toLowerCase()}
              </p>              {liveToast.context && liveToast.context.resolved && (
                <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-300 font-mono">
                  {liveToast.context.device && <div>Device: {liveToast.context.device}</div>}
                  {liveToast.context.ipAddress && <div>IP: {liveToast.context.ipAddress}</div>}
                  {liveToast.context.approxLocation && <div>Location: {liveToast.context.approxLocation}</div>}
                  {liveToast.context.riskScore !== null && (
                    <div>Risk: {liveToast.context.riskScore}/100{liveToast.context.riskLevel ? ` — ${liveToast.context.riskLevel}` : ''}</div>
                  )}
                  {liveToast.context.accessDecision && <div>Decision: {liveToast.context.accessDecision}</div>}
                  {liveToast.context.riskFactors.length > 0 && <div>Factors: {liveToast.context.riskFactors.join(', ')}</div>}
                </div>
              )}
              <div className="mt-1 text-[10px] text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Recorded in SHA-256 Hash-Linked Audit Chain
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  onClick={() => {
                    setActiveTab('notifications');
                    if (liveToast.severity !== 'critical') dismissLiveToast();
                  }}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
                >
                  VIEW SECURITY EVENT
                </button>
                {liveToast.severity === 'critical' && (
                  <button
                    onClick={() => acknowledgeCriticalAlert(liveToast.id)}
                    data-testid="acknowledge-critical-alert"
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white text-rose-900 hover:bg-rose-50 transition cursor-pointer"
                  >
                    Acknowledge
                  </button>
                )}
                <span className="text-[10px] text-slate-500 font-mono">#{liveToast.id}</span>
              </div>
            </div>
            {liveToast.severity !== 'critical' && (
              <button
                onClick={dismissLiveToast}
                aria-label="Dismiss security alert banner"
                className="text-slate-500 hover:text-white transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Honest autoplay-state notice */}
      {soundBlocked && (
        <div className="fixed top-16 right-6 z-[60] px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-semibold shadow-lg flex items-center gap-2" data-testid="audio-blocked-notice">
          <VolumeX className="w-3.5 h-3.5" />
          Security sound requires browser interaction
        </div>
      )}

      {/* Global Upload Modal */}
      <FileUploadModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onUploadSuccess={(file) => {
          showNotification(`File secured: ${file.originalFilename}`);
          fetchWorkspaceStats();
        }}
      />
    </div>
  );
}
