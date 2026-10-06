import { useState, useEffect } from 'react';
import {
  Shield,
  ShieldCheck,
  Laptop,
  Smartphone,
  Globe,
  Clock,
  MapPin,
  LogOut,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  Lock,
  FileCheck,
  Activity,
  UserCheck,
  Layers,
  ArrowRight,
  Radio,
  Mail,
  KeyRound,
} from 'lucide-react';
import {
  apiRequest,
  formatDate,
  type ActiveSession,
  type LoginActivity,
  type SecuritySummary,
  type UserAuth,
} from '@/lib/api';
import type { SecurityStreamState } from '@/hooks/use-security-stream';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type RiskContext = {
  available: boolean;
  riskScore: number;
  riskLevel: string;
  accessDecision: string;
  riskFactors: string[];
  ipAddress: string | null;
  deviceIdentifier: string | null;
  timestamp: string;
};

type SecurityCapabilityStatus = {
  emailAlerts: { configured: boolean; message: string };
  mfa: { available: boolean; message: string };
  threatIntel: { configured: boolean; message: string };
  trinetra: { mode: string; message: string };
};

interface SecurityCenterViewProps {
  user: UserAuth;
  onNotify?: (message: string, tone?: 'info' | 'error') => void;
  streamState?: SecurityStreamState;
}

export function SecurityCenterView({ user, onNotify, streamState }: SecurityCenterViewProps) {
  const [summary, setSummary] = useState<SecuritySummary | null>(null);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [loginActivity, setLoginActivity] = useState<LoginActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [revokingSessionId, setRevokingSessionId] = useState<number | null>(null);
  const [currentRisk, setCurrentRisk] = useState<RiskContext | null>(null);
  const [riskTrend, setRiskTrend] = useState<Array<{ idx: number; riskScore: number; riskLevel: string; timestamp: string }>>([]);
  const [securityEvents, setSecurityEvents] = useState<Array<{
    id: number;
    event: string;
    riskScore: number;
    riskLevel: string;
    device: string;
    ip: string;
    timestamp: string;
    decision: string;
  }>>([]);
  const [trinetraStatus, setTrinetraStatus] = useState<any>(null);
  const [capabilityStatus, setCapabilityStatus] = useState<SecurityCapabilityStatus | null>(null);

  const fetchSecurityData = async () => {
    setLoading(true);
    try {
      const [sumRes, sessRes, logRes, riskRes, evalsRes, trinetraRes] = await Promise.all([
        apiRequest<SecuritySummary>('/api/user/security-summary'),
        apiRequest<{ sessions: ActiveSession[] }>('/api/user/sessions'),
        apiRequest<{ items: LoginActivity[] }>('/api/user/login-activity?pageSize=50'),
        apiRequest<RiskContext>('/api/user/risk-context').catch(() => null),
        apiRequest<Array<{ id: number; userId: number; riskScore: number; riskLevel: string; accessDecision: string; riskFactors: string[]; deviceIdentifier: string; ipAddress: string; timestamp: string }>>('/api/workspace/risk-evaluations'),
        apiRequest('/api/trinetra/status'),
      ]);
      setSummary(sumRes);
      setSessions(sessRes.sessions || []);
      setLoginActivity(logRes.items || []);
      setCurrentRisk(riskRes && riskRes.available ? riskRes : null);
      // Chart only THIS user's evaluations, oldest first.
      setRiskTrend(
        (evalsRes || [])
          .filter((evaluation) => evaluation.userId === user.id)
          .slice(0, 20)
          .reverse()
          .map((evaluation, index) => ({
            idx: index + 1,
            riskScore: evaluation.riskScore,
            riskLevel: evaluation.riskLevel,
            timestamp: evaluation.timestamp,
          }))
      );
      setSecurityEvents(
        (evalsRes || [])
          .filter((evaluation) => evaluation.userId === user.id)
          .slice(0, 20)
          .map((evaluation) => ({
            id: evaluation.id,
            event: evaluation.riskFactors.includes('new_device')
              ? 'New device login'
              : evaluation.riskFactors.some((factor) => factor.startsWith('resource_access_'))
                ? 'Resource access evaluation'
                : 'Security access evaluation',
            riskScore: evaluation.riskScore,
            riskLevel: evaluation.riskLevel,
            device: evaluation.deviceIdentifier,
            ip: evaluation.ipAddress,
            timestamp: evaluation.timestamp,
            decision: evaluation.accessDecision,
          }))
      );
      setTrinetraStatus(trinetraRes);
    } catch (err) {
      console.error('Failed to load security center data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSecurityData();
    // Live refresh: the SSE-driven 'sentrixai:security-refresh' event re-runs
    // this fetch so new sessions/events appear WITHOUT a page refresh.
    const onLiveRefresh = () => void fetchSecurityData();
    window.addEventListener('sentrixai:security-refresh', onLiveRefresh);
    return () => window.removeEventListener('sentrixai:security-refresh', onLiveRefresh);
  }, []);

  useEffect(() => {
    // Honest capability status (email/MFA/threat-intel) — reported by the server.
    void apiRequest<SecurityCapabilityStatus>('/api/user/security-status')
      .then(setCapabilityStatus)
      .catch(() => setCapabilityStatus(null));
  }, []);

  const handleRevokeSession = async (sessionId: number) => {
    setRevokingSessionId(sessionId);
    try {
      await apiRequest(`/api/user/sessions/${sessionId}`, { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (onNotify) onNotify('Session terminated successfully.');
    } catch {
      if (onNotify) onNotify('Failed to revoke session.', 'error');
    } finally {
      setRevokingSessionId(null);
    }
  };

  const getDeviceIcon = (userAgent: string | null) => {
    const ua = (userAgent || '').toLowerCase();
    if (ua.includes('mobile') || ua.includes('iphone') || ua.includes('android')) {
      return <Smartphone className="w-5 h-5 text-indigo-600" />;
    }
    return <Laptop className="w-5 h-5 text-indigo-600" />;
  };

  const parseBrowser = (ua: string | null) => {
    if (!ua) return 'Standard Web Client';
    if (ua.includes('Firefox')) return 'Mozilla Firefox';
    if (ua.includes('Edg')) return 'Microsoft Edge';
    if (ua.includes('Chrome')) return 'Google Chrome';
    if (ua.includes('Safari')) return 'Apple Safari';
    return 'Web Client';
  };

  const zeroTrustWorkflow = [
    { step: 'Identity', desc: 'Continuous operator credential & session auth', icon: UserCheck },
    { step: 'Device', desc: 'Device identity & browser fingerprint recognition', icon: Laptop },
    { step: 'Context', desc: 'IP reputation, access time & geo analysis', icon: Globe },
    { step: 'Risk', desc: 'Real-time multi-factor scoring (0-100)', icon: Activity },
    { step: 'Decision', desc: 'Deterministic ALLOW, RESTRICT or DENY', icon: ShieldCheck },
    { step: 'Audit', desc: 'Cryptographically sealed SHA-256 block', icon: Lock },
  ];

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-3">
        <div className="p-2 bg-indigo-50 text-indigo-700 rounded-xl">
          <Shield className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-800">Security Center</h2>
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <span
              className={`inline-block w-2 h-2 rounded-full ${
                streamState === 'live'
                  ? 'bg-emerald-500'
                  : streamState === 'reconnecting'
                    ? 'bg-amber-500 animate-pulse'
                    : 'bg-slate-300'
              }`}
            />
            {streamState === 'live' ? 'LIVE' : streamState === 'reconnecting' ? 'RECONNECTING' : 'CONNECTING'}
            · Real-time identity verification, session management, and continuous Zero Trust monitoring
          </p>
        </div>
        <span
          data-testid="security-center-live-indicator"
          className={`ml-auto px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1.5 border ${
            streamState === 'live'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-700 border-amber-300 animate-pulse'
          }`}
        >
          <Radio className="w-3 h-3" />
          {streamState === 'live' ? 'LIVE' : 'RECONNECTING'}
        </span>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-16 flex flex-col items-center justify-center text-center">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-3" />
          <p className="text-xs font-semibold text-slate-700">Verifying session security posture…</p>
        </div>
      ) : (
        <>
          {/* Posture Overview Cards */}
          {summary && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-xs font-semibold text-slate-400 block mb-1">Account Posture</span>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-sm font-bold text-slate-800">
                    {summary.accountBlocked ? 'RESTRICTED' : 'SECURE'}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  {summary.emailVerified ? 'Demo verified (email disabled)' : 'Standard account'}
                </span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-xs font-semibold text-slate-400 block mb-1">Active Devices</span>
                <span className="text-xl font-bold text-slate-800">{summary.activeSessions}</span>
                <span className="text-[11px] text-slate-500 mt-1 block">Live authorized sessions</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-xs font-semibold text-slate-400 block mb-1">Recent Sign-Ins (30d)</span>
                <span className="text-xl font-bold text-slate-800">{summary.recentLogins}</span>
                <span className="text-[11px] text-slate-500 mt-1 block">Successful logins</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-xs font-semibold text-slate-400 block mb-1">Failed Attempts (15m)</span>
                <span className="text-xl font-bold text-slate-800">{summary.recentFailedLogins}</span>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  {summary.recentFailedLogins > 0 ? 'Policy monitoring active' : 'Zero anomalies'}
                </span>
              </div>
            </div>
          )}

          {/* Real security charts — derived from persisted records only */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-800">Risk Trend</h3>
              <p className="text-xs text-slate-500 mb-3">Zero Trust risk score across your recent sign-ins</p>
              {riskTrend.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-xs text-slate-400">No security events recorded yet.</div>
              ) : (
                <div className="h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={riskTrend}>
                      <defs>
                        <linearGradient id="riskTrendFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#6366f1" stopOpacity={0.25} />
                          <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="idx" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} width={26} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }}
                        formatter={(value) => [`${value}/100`, 'Risk score']}
                      />
                      <Area type="monotone" dataKey="riskScore" stroke="#6366f1" strokeWidth={2} fill="url(#riskTrendFill)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-800">Sign-In Activity</h3>
              <p className="text-xs text-slate-500 mb-3">Successful vs blocked authentication events (recent history)</p>
              {loginActivity.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-xs text-slate-400">No security events recorded yet.</div>
              ) : (
                <div className="h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { name: 'Successful', count: loginActivity.filter((a) => a.success === 'true').length },
                        { name: 'Blocked / failed', count: loginActivity.filter((a) => a.success !== 'true').length },
                      ]}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} width={26} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }} />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                        <Cell fill="#10b981" />
                        <Cell fill="#f43f5e" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Zero Trust Continuous Verification Panel */}
          <div className="bg-gradient-to-br from-indigo-900 via-slate-900 to-slate-950 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
            <div className="relative z-10 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-400" />
                    <h3 className="text-base font-bold tracking-tight">SentrixAI Zero Trust Architecture</h3>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Never Trust, Always Verify. Every access request is evaluated across all six defensive layers.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 self-start sm:self-auto">
                  CONTINUOUS ENFORCEMENT ACTIVE
                </span>
              </div>

              {/* Six Step Flow */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2">
                {zeroTrustWorkflow.map((item, index) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.step}
                      className="bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl p-3 backdrop-blur-xs transition"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-300">
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="font-mono text-[10px] text-slate-400">0{index + 1}</span>
                      </div>
                      <h4 className="text-xs font-bold text-white mb-1">{item.step}</h4>
                      <p className="text-[10px] text-slate-300 leading-snug">{item.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Current Access Risk Evaluation */}
          {currentRisk && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Current Access Risk Evaluation</h3>
                <p className="text-xs text-slate-500">
                  Real-time Zero Trust risk assessment for your latest access request
                </p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-50 rounded-xl p-4">
                  <span className="text-xs font-semibold text-slate-400 block mb-2">Risk Score</span>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-bold text-slate-800">{currentRisk.riskScore}/100</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      currentRisk.riskLevel === 'LOW' ? 'bg-emerald-100 text-emerald-800' :
                      currentRisk.riskLevel === 'MEDIUM' ? 'bg-amber-100 text-amber-800' :
                      currentRisk.riskLevel === 'HIGH' ? 'bg-orange-100 text-orange-800' :
                      'bg-rose-100 text-rose-800'
                    }`}>
                      {currentRisk.riskLevel}
                    </span>
                  </div>
                </div>
                
                <div className="bg-slate-50 rounded-xl p-4">
                  <span className="text-xs font-semibold text-slate-400 block mb-2">Access Decision</span>
                  <span className={`text-lg font-bold ${
                    currentRisk.accessDecision === 'ALLOW' ? 'text-emerald-700' :
                    currentRisk.accessDecision === 'ALLOW_MONITOR' ? 'text-amber-700' :
                    currentRisk.accessDecision === 'RESTRICT' ? 'text-orange-700' :
                    'text-rose-700'
                  }`}>
                    {currentRisk.accessDecision}
                  </span>
                </div>
                
                <div className="bg-slate-50 rounded-xl p-4">
                  <span className="text-xs font-semibold text-slate-400 block mb-2">Device Identity</span>
                  <span className="text-xs font-mono text-slate-600 truncate block">
                    {currentRisk.deviceIdentifier || 'Unknown'}
                  </span>
                </div>
              </div>
              
              <div>
                <span className="text-xs font-semibold text-slate-400 block mb-2">Risk Factors</span>
                <div className="flex flex-wrap gap-2">
                  {currentRisk.riskFactors.map((factor: string, idx: number) => (
                    <span key={idx} className="px-2 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-700">
                      {factor}
                    </span>
                  ))}
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="font-semibold text-slate-400">IP Address</span>
                  <div className="font-mono text-slate-600">{currentRisk.ipAddress || '—'}</div>
                </div>
                <div>
                  <span className="font-semibold text-slate-400">Timestamp</span>
                  <div className="text-slate-600">{formatDate(currentRisk.timestamp)}</div>
                </div>
              </div>
            </div>
          )}

          {/* Real persisted security events */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800">SECURITY EVENTS</h3>
              <p className="text-xs text-slate-500">Recent events from the persisted Zero Trust security event stream</p>
            </div>
            {securityEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
                No real security events recorded yet.
              </div>
            ) : (
              <div className="space-y-2">
                {securityEvents.map((event) => (
                  <div key={event.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-indigo-600" />
                        <span className="text-xs font-bold text-slate-800">{event.event}</span>
                        <span className="text-[10px] font-mono text-slate-400">#{event.id}</span>
                      </div>
                      <span className={`self-start px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        event.riskLevel === 'LOW' ? 'bg-emerald-100 text-emerald-800' :
                        event.riskLevel === 'MEDIUM' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                      }`}>{event.riskLevel} · {event.riskScore}/100</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 md:grid-cols-5 gap-2 text-[11px] text-slate-600">
                      <span><b>Device:</b> {event.device || '—'}</span>
                      <span><b>IP:</b> <span className="font-mono">{event.ip || '—'}</span></span>
                      <span><b>Time:</b> {formatDate(event.timestamp)}</span>
                      <span><b>Decision:</b> {event.decision}</span>
                      <span><b>Status:</b> {event.decision === 'DENY' || event.decision === 'RESTRICT' ? 'Action required' : 'Recorded'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* TRINETRA AI Security Intelligence */}
          {trinetraStatus && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-800">TRINETRA AI Security Intelligence</h3>
                <p className="text-xs text-slate-500">
                  AI-powered security analysis using local Ollama models
                </p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-50 rounded-xl p-4">
                  <span className="text-xs font-semibold text-slate-400 block mb-2">Status</span>
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${trinetraStatus.status === 'ONLINE' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                    <span className="text-sm font-bold text-slate-800">{trinetraStatus.status}</span>
                  </div>
                </div>
                
                <div className="bg-slate-50 rounded-xl p-4">
                  <span className="text-xs font-semibold text-slate-400 block mb-2">Model</span>
                  <span className="text-sm font-mono text-slate-600">{trinetraStatus.model || 'llama3.2:3b'}</span>
                </div>
              </div>
              
              <div>
                <span className="text-xs font-semibold text-slate-400 block mb-2">Mode</span>
                <span className={`px-2 py-1 rounded-lg text-[11px] font-medium ${
                  trinetraStatus.mode === 'LOCAL_AI' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-700'
                }`}>
                  {trinetraStatus.mode === 'LOCAL_AI' ? 'Local AI (Ollama)' : 'Rule-Based Fallback'}
                </span>
              </div>
              
              <div className="text-xs text-slate-500 bg-slate-50 rounded-lg p-3">
                <p>
                  {trinetraStatus.status === 'ONLINE' 
                    ? 'TRINETRA AI is online and can analyze security events using the local Ollama model. Analyze security notifications to get AI-powered explanations and recommendations.'
                    : 'TRINETRA AI is currently offline. Security analysis will use deterministic rule-based fallback.'}
                </p>
              </div>
            </div>
          )}

          {/* Active Devices & Sessions */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Device Identity & Sessions</h3>
                <p className="text-xs text-slate-500">
                  Browser/device identity derived from client information used to recognize new sessions
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-400 font-mono">
                {sessions.length} active
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {sessions.map((sess) => (
                <div key={sess.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-slate-100 rounded-xl shrink-0">
                      {getDeviceIcon(sess.userAgent)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800 truncate">
                          {parseBrowser(sess.userAgent)}
                        </span>
                        {sess.isCurrent && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Current Device
                          </span>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-[11px] text-slate-400">
                          <MapPin className="w-3 h-3" />
                          <span className="font-mono">{sess.ipAddress || '—'}</span>
                          <span className="text-slate-500">
                            • {sess.approxLocation ?? 'Approximate location unavailable'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-400">
                          <span>First seen {formatDate(sess.createdAt)}</span>
                          <span>•</span>
                          <span>Last seen {formatDate(sess.lastSeenAt)}</span>
                        </div>
                        {sess.deviceIdentifier && (
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span className="font-mono text-[10px] truncate max-w-[150px]" title={sess.deviceIdentifier}>
                              Device ID: {sess.deviceIdentifier.substring(0, 16)}...
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {!sess.isCurrent && (
                    <button
                      onClick={() => handleRevokeSession(sess.id)}
                      disabled={revokingSessionId === sess.id}
                      className="px-3 py-1.5 text-xs font-semibold text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      {revokingSessionId === sess.id ? 'Signing out…' : 'Sign out'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Recent Login Activity History */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Recent Sign-In Activity</h3>
              <p className="text-xs text-slate-500">
                Immutable audit history of recent authentication events recorded in SentrixAI
              </p>
              <p className="text-[10px] text-slate-400 mt-1">
                Approximate location is inferred from IP address. SentrixAI does not use GPS location for this feature.
              </p>
            </div>

            {loginActivity.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No login history recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Event</th>
                      <th className="py-2.5 px-3">IP Address</th>
                      <th className="py-2.5 px-3">Approx Location</th>
                      <th className="py-2.5 px-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loginActivity.map((act) => {
                      const isSuccess = act.success === 'true';
                      return (
                        <tr key={act.id} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3">
                            {isSuccess ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px]">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Success
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-rose-700 font-bold text-[11px]">
                                <XCircle className="w-3.5 h-3.5 text-rose-600" /> Blocked
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">{act.eventType}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">{act.ipAddress || '—'}</td>
                          <td className="py-2.5 px-3 text-slate-600">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              {act.approxLocation === 'Approximate location unavailable' || !act.approxLocation ? (
                                <span className="text-slate-500">Not available for local loopback</span>
                              ) : (
                                <span>{act.approxLocation}</span>
                              )}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                            {formatDate(act.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Honest capability status — real configuration only, reported by the server */}
          {capabilityStatus && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Security Capability Status</h3>
                <p className="text-xs text-slate-500">Actual configuration of this deployment — reported by the server, never assumed.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <Mail className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />
                  <div>
                    <div className="text-[11px] font-bold text-slate-700">Email security alerts</div>
                    <div className={`text-[11px] font-medium ${capabilityStatus.emailAlerts.configured ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {capabilityStatus.emailAlerts.message}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <KeyRound className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />
                  <div>
                    <div className="text-[11px] font-bold text-slate-700">Multi-factor authentication</div>
                    <div className="text-[11px] font-medium text-slate-500">{capabilityStatus.mfa.message}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <Globe className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />
                  <div>
                    <div className="text-[11px] font-bold text-slate-700">IP reputation / threat intelligence</div>
                    <div className={`text-[11px] font-medium ${capabilityStatus.threatIntel.configured ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {capabilityStatus.threatIntel.message}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <Activity className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />
                  <div>
                    <div className="text-[11px] font-bold text-slate-700">TRINETRA AI</div>
                    <div className="text-[11px] font-medium text-slate-500">{capabilityStatus.trinetra.message}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Security & Integrity (Audit Trail) Transparency Note */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex items-start gap-3 text-xs text-slate-600">
            <Lock className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-slate-800">Security & Integrity Assurance</h4>
              <p className="mt-0.5 leading-relaxed text-slate-500">
                Every important security action — including file uploads, downloads, deletions, and login attempts — is
                recorded into SentrixAI's tamper-evident SHA-256 audit chain. Your data is protected against unauthorized
                tampering, privilege escalation, and credential abuse.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
