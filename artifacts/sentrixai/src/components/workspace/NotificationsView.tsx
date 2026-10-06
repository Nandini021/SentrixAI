import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Bell,
  CheckCheck,
  ShieldAlert,
  AlertTriangle,
  Info,
  Clock,
  MapPin,
  Loader2,
  CheckCircle,
  ShieldCheck,
  Brain,
  Volume2,
  VolumeX,
  Laptop,
  Globe,
  Gauge,
  Activity,
  X,
} from 'lucide-react';
import { apiRequest, formatDate, type NotificationSecurityContext, type SecurityNotification } from '@/lib/api';
import { playNotificationAlarmOnce, primeSecurityAlarm, severityToAlarm } from '@/lib/security-alarm';
import type { SecurityStreamState } from '@/hooks/use-security-stream';

interface NotificationsViewProps {
  onNotify?: (message: string, tone?: 'info' | 'error') => void;
  onRefreshUnreadCount?: () => void;
  streamState?: SecurityStreamState;
  /** Called when the user revokes their OWN current session (self-revoke) so the
   *  shell can stop authenticated polling and transition to the logged-out state
   *  through the EXISTING sign-out flow — no second auth mechanism. */
  onSelfRevoked?: () => void;
}

type TrinetraEventAnalysis = {
  explanation: string;
  recommendation?: string;
  mode?: string;
  model?: string | null;
  fallbackReason?: string;
};

type TimelineStage = { key: string; label: string; at: string | null; detail: string | null };

/** Shortens a device identity to `8f31a2…c91d` style for display. */
function shortDeviceId(device: string | null | undefined): string | null {
  if (!device) return null;
  const token = device.includes('::') ? device.split('::').pop()!.trim() : device;
  if (token.length <= 12) return token;
  return `${token.slice(0, 8)}…${token.slice(-4)}`;
}

/**
 * Browser/OS label derived from the REAL stored device identifier
 * (userAgentData brands). OS is only shown when the record actually carries it.
 */
function deviceParts(device: string | null | undefined): { browser: string; os: string | null } | null {
  if (!device) return null;
  const brands = device.includes('::') ? device.split('::')[0].trim() : device.trim();
  return { browser: brands || 'Unknown browser', os: null };
}

/**
 * SECURITY CONTEXT rows. Preferred source: the API's `context` object, resolved
 * server-side from this notification's OWN session + login-time risk evaluation
 * in the database (never computed client-side, never a global "latest" record).
 * The message parser is kept ONLY as a legacy fallback for old notifications
 * created before the context was persisted alongside the event.
 */
function contextRowsFromApi(context: NotificationSecurityContext): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  const device = deviceParts(context.device);
  if (device) rows.push({ label: 'Device:', value: device.browser });
  const shortId = shortDeviceId(context.device);
  if (shortId) rows.push({ label: 'Device Identity:', value: shortId });
  rows.push({ label: 'IP:', value: context.ipAddress || 'unknown IP' });
  rows.push({
    label: 'Approximate location (based on IP):',
    value: context.approxLocation || (context.localNetwork ? 'Local development environment' : 'Approximate location unavailable'),
  });
  if (context.riskScore !== null) {
    rows.push({ label: 'Risk:', value: `${context.riskScore} / 100 — ${context.riskLevel ?? 'UNKNOWN'}` });
  }
  if (context.accessDecision) rows.push({ label: 'Zero Trust decision:', value: context.accessDecision });
  if (context.riskFactors.length > 0) {
    rows.push({ label: 'Risk factors:', value: context.riskFactors.join(', ') });
  }
  rows.push({ label: 'Session ID:', value: `#${context.sessionId}` });
  if (context.timestamp) rows.push({ label: 'Time:', value: formatDate(context.timestamp) });
  return rows;
}

/** Legacy fallback ONLY: parses "Key: value" sentences the backend wrote into the message. */
function parseLegacyMessageContext(message: string): { label: string; value: string }[] {
  const wanted = ['Device:', 'IP:', 'Approximate location:', 'Risk score:', 'Risk level:', 'Decision:', 'Detected factors:'];
  const parts = message.split(/(?=Device:|IP:|Approximate location:|Risk score:|Risk level:|Decision:|Detected factors:)/);
  const rows: { label: string; value: string }[] = [];
  for (const part of parts) {
    for (const key of wanted) {
      if (part.startsWith(key)) {
        const label = key;
        const value = part.slice(key.length).trim().replace(/\.$/, '');
        if (value) rows.push({ label, value });
      }
    }
  }
  return rows;
}

export function NotificationsView({ onNotify, onRefreshUnreadCount, streamState, onSelfRevoked }: NotificationsViewProps) {
  const [notifications, setNotifications] = useState<SecurityNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [analyzingId, setAnalyzingId] = useState<number | null>(null);
  const [results, setResults] = useState<Record<number, TrinetraEventAnalysis>>({});
  const [confirmedIds, setConfirmedIds] = useState<number[]>([]);
  const [securedIds, setSecuredIds] = useState<number[]>([]);
  const [timelines, setTimelines] = useState<Record<number, TimelineStage[]>>({});
  const [timelineLoadingId, setTimelineLoadingId] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sentrixai-sound-enabled') !== 'false';
    }
    return true;
  });

  // Highest notification id this browser session has already alarmed for.
  // Prevents re-alarming on refresh/re-fetch and never plays for history loaded on mount.
  const alertedMaxIdRef = useRef<number | null>(null);
  const firstLoadDoneRef = useRef(false);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Unlock the AudioContext on the first user gesture (autoplay policies).
  useEffect(() => {
    const prime = () => primeSecurityAlarm();
    window.addEventListener('pointerdown', prime, { once: true });
    window.addEventListener('keydown', prime, { once: true });
    return () => {
      window.removeEventListener('pointerdown', prime);
      window.removeEventListener('keydown', prime);
    };
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{
        items: SecurityNotification[];
        unreadCount: number;
        total: number;
      }>('/api/notifications');
      const items = res.items || [];
      const newUnreadCount = res.unreadCount || 0;
      setNotifications(items);
      setUnreadCount(newUnreadCount);

      // Alarm only for a GENUINELY NEW event: an unread notification id strictly
      // greater than anything we have already alerted for. First load is silent
      // (it is history, not a live event); refreshes and polling never re-play.
      const maxUnreadId = items.reduce((max, n) => (!n.readAt && n.id > max ? n.id : max), 0);
      if (firstLoadDoneRef.current && soundEnabledRef.current && maxUnreadId > 0) {
        const alerted = alertedMaxIdRef.current ?? 0;
        if (maxUnreadId > alerted) {
          // Severity-aware pattern: the newest unread event decides the pattern.
          const newest = items.find((n) => !n.readAt && n.id === maxUnreadId);
          const pattern = severityToAlarm(newest?.severity);
          if (playNotificationAlarmOnce(maxUnreadId, pattern)) {
            alertedMaxIdRef.current = maxUnreadId;
          }
        }
      } else if (maxUnreadId > (alertedMaxIdRef.current ?? 0)) {
        // Track without playing (first load / sound disabled) so we never play stale events later.
        alertedMaxIdRef.current = maxUnreadId;
      }
      firstLoadDoneRef.current = true;

      if (onRefreshUnreadCount) onRefreshUnreadCount();
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  }, [onRefreshUnreadCount]);

  useEffect(() => {
    void fetchNotifications();
    // Live security events should surface without a manual refresh.
    const timer = window.setInterval(() => void fetchNotifications(), 30_000);
    return () => window.clearInterval(timer);
  }, [fetchNotifications]);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const newValue = !prev;
      localStorage.setItem('sentrixai-sound-enabled', String(newValue));
      if (newValue) {
        // This click is a user gesture, so it can unlock Web Audio after autoplay blocks startup.
        primeSecurityAlarm();
        const activeAlert = notifications.find((notification) => !notification.readAt);
        if (activeAlert) playNotificationAlarmOnce(activeAlert.id, severityToAlarm(activeAlert.severity));
      }
      return newValue;
    });
  };

  const markAsRead = async (id: number) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      if (onRefreshUnreadCount) onRefreshUnreadCount();
    } catch {
      if (onNotify) onNotify('Failed to update notification', 'error');
    }
  };

  const markAllAsRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() }))
      );
      setUnreadCount(0);
      if (onNotify) onNotify('All notifications marked as read.');
      if (onRefreshUnreadCount) onRefreshUnreadCount();
    } catch {
      if (onNotify) onNotify('Failed to mark notifications read', 'error');
    }
  };

  const analyzeWithTrinetra = async (notification: SecurityNotification) => {
    setAnalyzingId(notification.id);
    try {
      const result = await apiRequest<TrinetraEventAnalysis>('/api/trinetra/analyze', {
        method: 'POST',
        body: JSON.stringify({
          event: notification.type,
          message: notification.message,
          severity: notification.severity,
          relatedEntityType: notification.relatedEntityType,
          relatedEntityId: notification.relatedEntityId,
        }),
      });
      setResults((prev) => ({ ...prev, [notification.id]: result }));
      if (onNotify) onNotify('TRINETRA analysis complete.');
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      if (onNotify) onNotify(`TRINETRA analysis failed: ${errorMsg}`, 'error');
      setResults((prev) => ({
        ...prev,
        [notification.id]: {
          explanation: `TRINETRA analysis request failed (${errorMsg}). No analysis is fabricated; try again or review the event manually.`,
          recommendation: 'Review the security event details and take action based on the severity.',
          mode: 'UNAVAILABLE',
          model: null,
          fallbackReason: 'Analysis request failed',
        },
      }));
    } finally {
      setAnalyzingId(null);
    }
  };

  const loadTimeline = async (notification: SecurityNotification) => {
    if (timelines[notification.id]) return;
    setTimelineLoadingId(notification.id);
    try {
      const res = await apiRequest<{ notificationId: number; stages: TimelineStage[] }>(
        `/api/user/notification-timeline/${notification.id}`,
      );
      setTimelines((prev) => ({ ...prev, [notification.id]: res.stages }));
    } catch {
      if (onNotify) onNotify('Timeline unavailable for this event.', 'error');
    } finally {
      setTimelineLoadingId(null);
    }
  };

  const confirmItWasMe = async (notification: SecurityNotification) => {
    try {
      // Real audit-recorded confirmation. The original risk event and all
      // historical evidence remain untouched (append-only chain).
      await apiRequest(`/api/user/notifications/${notification.id}/confirm`, { method: 'POST' });
      setConfirmedIds((prev) => [...prev, notification.id]);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      if (onRefreshUnreadCount) onRefreshUnreadCount();
      if (onNotify) onNotify('Sign-in confirmed. The confirmation is recorded in the audit chain.');
    } catch {
      if (onNotify) onNotify('Failed to record confirmation', 'error');
    }
  };

  const secureAccount = async (notification: SecurityNotification) => {
    const sessionId =
      notification.relatedEntityType === 'SESSION' && notification.relatedEntityId
        ? Number(notification.relatedEntityId)
        : null;
    if (sessionId === null || !Number.isFinite(sessionId)) {
      if (onNotify)
        onNotify(
          'No revocable session is attached to this event. Review sessions in the Security Center.',
          'error'
        );
      return;
    }
    try {
      // Record the NOT-ME response first — if the suspicious session IS the
      // current one, the revocation below invalidates our own cookie and any
      // later call would 401.
      await apiRequest(`/api/user/notifications/${notification.id}/unauthorized`, { method: 'POST' });
      // Real security action: revoke the exact session this sign-in created.
      const revokeResult = await apiRequest<{ wasCurrentSession: boolean }>(
        `/api/user/sessions/${sessionId}`,
        { method: 'DELETE' },
      );
      // The backend already knows whether this was the current browser session.
      // Leave the authenticated workspace immediately, without a doomed probe.
      if (revokeResult.wasCurrentSession) {
        onSelfRevoked?.();
        return;
      }
      setSecuredIds((prev) => [...prev, notification.id]);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      if (onRefreshUnreadCount) onRefreshUnreadCount();
      if (onNotify)
        onNotify(`Suspicious session #${sessionId} was revoked. The security event stays recorded.`);
    } catch (err: unknown) {
      // If the revoked session was OURS, the session is already dead server-side
      // (revocation succeeded) — transition to the logged-out state through the
      // existing sign-out flow instead of looping 401s from further polling.
      if (err instanceof Error && /401|Authentication required/i.test(err.message)) {
        if (onSelfRevoked) onSelfRevoked();
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unknown error';
      if (onNotify) onNotify(`Failed to revoke the suspicious session: ${msg}`, 'error');
    }
  };

  const getSeverityBadge = (severity: SecurityNotification['severity']) => {
    switch (severity) {
      case 'critical':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1">
            <ShieldAlert className="w-3 h-3 text-rose-600" /> Critical
          </span>
        );
      case 'warning':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 text-amber-600" /> Warning
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200 flex items-center gap-1">
            <Info className="w-3 h-3 text-sky-600" /> Info
          </span>
        );
    }
  };

  const isNewDeviceEvent =
    (n: SecurityNotification) =>
      n.type === 'LOGIN_SUCCESS_NEW_DEVICE' || n.type === 'LOGIN_SUCCESS_NEW_IP';

  return (
    <div className="space-y-5">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-indigo-50 text-indigo-700 rounded-xl">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-800">Security Notifications</h2>
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <span
                title={streamState === 'reconnecting' ? 'Real-time stream reconnecting' : streamState === 'connecting' ? 'Connecting to live stream' : 'Receiving live security events'}
                className={`inline-block w-2 h-2 rounded-full ${
                  streamState === 'live'
                    ? 'bg-emerald-500'
                    : streamState === 'reconnecting'
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-slate-300'
                }`}
              />
              {streamState === 'live' ? 'LIVE — ' : streamState === 'reconnecting' ? 'RECONNECTING — ' : ''}
              {unreadCount > 0 ? `${unreadCount} unread security events` : 'All security alerts reviewed'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={toggleSound}
            className="px-3 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
            title={soundEnabled ? 'Disable security alert sound' : 'Enable security alert sound'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-slate-600" /> : <VolumeX className="w-4 h-4 text-slate-600" />}
            {soundEnabled ? 'Sound On' : 'Sound Off'}
          </button>
          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-slate-600" />
              Mark all as read
            </button>
          )}
        </div>
      </div>

      {/* Notifications list */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-16 flex flex-col items-center justify-center text-center">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-3" />
          <p className="text-xs font-semibold text-slate-700">Loading security alerts from database…</p>
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-16 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mb-3 shadow-xs">
            <CheckCircle className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">No security notifications</h3>
          <p className="text-xs text-slate-500 max-w-sm mt-1">
            Your account has no active security warnings or access violations. All systems are operating normally.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs divide-y divide-slate-100">
          {notifications.map((item) => {
            // API-resolved context first; legacy message parsing only if the API returned none.
            const contextRows =
              item.context && item.context.resolved
                ? contextRowsFromApi(item.context)
                : parseLegacyMessageContext(item.message);
            const result = results[item.id];
            const confirmed = confirmedIds.includes(item.id);
            const secured = securedIds.includes(item.id);
            const isDeviceEvent = isNewDeviceEvent(item);
            return (
              <div
                key={item.id}
                className={`p-4 transition ${
                  !item.readAt ? 'bg-indigo-50/25 hover:bg-indigo-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <div className="space-y-3">
                  {/* Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {getSeverityBadge(item.severity)}
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                        {item.type.replaceAll('_', ' ')}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">#{item.id}</span>
                      {!item.readAt && (
                        <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" title="Unread" />
                      )}
                    </div>
                    {!item.readAt && (
                      <button
                        onClick={() => markAsRead(item.id)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition shrink-0 cursor-pointer"
                      >
                        Mark read
                      </button>
                    )}
                  </div>

                  {/* Main message */}
                  {isDeviceEvent ? (
                    <div className="rounded-2xl border-2 border-rose-300 bg-gradient-to-r from-rose-50 via-amber-50 to-white p-4 shadow-sm">
                      <div className="flex items-center gap-2 text-rose-800">
                        <ShieldAlert className="w-5 h-5" />
                        <span className="text-[11px] font-black tracking-[0.18em]">SECURITY ALERT</span>
                      </div>
                      <h3 className="mt-1 text-base font-black tracking-wide text-slate-900">
                        {item.type === 'LOGIN_SUCCESS_NEW_IP' ? 'NEW NETWORK LOCATION SIGN-IN' : 'NEW DEVICE SIGN-IN'}
                      </h3>
                      {item.context && item.context.resolved ? (
                        <p className="mt-1 text-xs font-semibold text-slate-700">Was this you?</p>
                      ) : (
                        <p className="mt-1 text-xs font-semibold text-slate-700">Was this you? (detailed context below)</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-slate-800 leading-snug">{item.message}</p>
                  )}
                  {isDeviceEvent || (item.context && item.context.resolved) ? (
                    /* Structured, REAL context resolved from the DB for THIS event */
                    contextRows.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                        {contextRows.map((row) => (
                          <div key={row.label} className="flex items-start gap-1.5 text-[11px]">
                            {row.label === 'Device:' ? (
                              <Laptop className="w-3.5 h-3.5 text-slate-400 mt-px shrink-0" />
                            ) : row.label === 'IP:' ? (
                              <Globe className="w-3.5 h-3.5 text-slate-400 mt-px shrink-0" />
                            ) : row.label.startsWith('Location') || row.label.startsWith('Approximate') ? (
                              <MapPin className="w-3.5 h-3.5 text-slate-400 mt-px shrink-0" />
                            ) : (
                              <Gauge className="w-3.5 h-3.5 text-slate-400 mt-px shrink-0" />
                            )}
                            <span className="text-slate-500 font-semibold shrink-0">{row.label}</span>
                            <span className="text-slate-800 font-mono break-all">{row.value}</span>
                          </div>
                        ))}
                      </div>
                    )
                  ) : (
                    <p className="text-[11px] text-slate-600">{item.message}</p>
                  )}

                  {/* Details */}
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatDate(item.createdAt)}
                    </span>
                  </div>
                  {item.approxLocation === 'Approximate location unavailable' && (
                    <div className="text-[10px] text-slate-400">
                      Approximate location is unavailable for this network (local loopback). SentrixAI does not use GPS location.
                    </div>
                  )}

                  {/* New Device / New IP: actionable response */}
                  {isDeviceEvent && !item.readAt && !confirmed && !secured && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
                      <div className="flex items-center gap-2 text-amber-800">
                        <ShieldAlert className="w-4 h-4" />
                        <span className="text-xs font-bold">Was this you?</span>
                      </div>
                      <p className="text-[11px] text-amber-700">
                        Confirming keeps the record in the audit chain. If this was not you, revoking signs out
                        that session immediately.
                      </p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => confirmItWasMe(item)}
                          className="px-3 py-1.5 text-[11px] font-semibold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 rounded-lg transition flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          Yes, it was me
                        </button>
                        <button
                          onClick={() => secureAccount(item)}
                          className="px-3 py-1.5 text-[11px] font-semibold bg-rose-100 text-rose-800 hover:bg-rose-200 rounded-lg transition flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          No, secure my account
                        </button>
                      </div>
                    </div>
                  )}
                  {confirmed && (
                    <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                      <CheckCircle className="w-3.5 h-3.5" />
                      This sign-in was confirmed by you. The security event stays recorded in the audit chain.
                    </div>
                  )}
                  {secured && (
                    <div className="text-[11px] text-rose-700 font-medium flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      The suspicious session was revoked
                      {item.relatedEntityType === 'SESSION' && item.relatedEntityId
                        ? ` (session #${item.relatedEntityId})`
                        : ''}
                      . The security event stays recorded in the audit chain.
                    </div>
                  )}

                  {/* Security Event Timeline — real persisted stages only */}
                  <button
                    onClick={() => loadTimeline(item)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-indigo-700 transition flex items-center gap-1 cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    {timelines[item.id] ? 'Security event timeline' : timelineLoadingId === item.id ? 'Loading timeline…' : 'View security event timeline'}
                  </button>
                  {timelines[item.id] && timelines[item.id].length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">Security event timeline</div>
                      <div className="space-y-1.5">
                        {timelines[item.id].map((stage, idx) => (
                          <div key={`${stage.key}-${idx}`} className="flex items-start gap-2">
                            <span className="mt-1 w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-slate-700">
                                {stage.label}
                                {stage.at && <span className="ml-1.5 font-mono font-normal text-[10px] text-slate-400">{formatDate(stage.at)}</span>}
                              </div>
                              {stage.detail && <div className="text-[10px] text-slate-500 break-words">{stage.detail}</div>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* TRINETRA analysis result */}
                  {result && (
                    <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 space-y-2">
                      <div className="flex items-center gap-2 text-indigo-800">
                        <Brain className="w-4 h-4" />
                        <span className="text-xs font-bold">TRINETRA AI Security Analysis</span>
                      </div>
                      <div className="text-[11px] text-indigo-700">{result.explanation}</div>
                      {result.recommendation && (
                        <div className="text-[11px] text-indigo-600 font-medium">
                          <span className="font-bold">Recommended Action:</span> {result.recommendation}
                        </div>
                      )}
                      <div className="flex items-center gap-3 text-[10px] text-indigo-500 mt-2 pt-2 border-t border-indigo-200">
                        <span>
                          Engine: {result.mode ?? 'N/A'}
                          {result.fallbackReason ? ` — ${result.fallbackReason}` : ''}
                        </span>
                        <span>•</span>
                        <span>Model: {result.model ?? 'N/A'}</span>
                      </div>
                    </div>
                  )}

                  {/* TRINETRA Analyze Button */}
                  {analyzingId === item.id ? (
                    <div className="text-[11px] text-indigo-600 flex items-center gap-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Analyzing security event with local AI…
                    </div>
                  ) : !result && (
                    <button
                      onClick={() => analyzeWithTrinetra(item)}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition flex items-center gap-1 cursor-pointer"
                    >
                      <Brain className="w-3.5 h-3.5" />
                      Analyze with TRINETRA AI
                    </button>
                  )}

                  {/* Audit Chain Reference */}
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 bg-slate-50 rounded-lg px-2 py-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Recorded in SHA-256 Hash-Linked Audit Chain</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
