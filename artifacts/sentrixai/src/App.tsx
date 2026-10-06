import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSecurityStream, type SecurityStreamEvent } from '@/hooks/use-security-stream';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Activity,
  ArrowUpRight,
  BellRing,
  Blocks,
  BrainCircuit,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleAlert,
  CircleDot,
  ClipboardCheck,
  Clock3,
  ExternalLink,
  Filter,
  Globe2,
  Laptop,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Radar,
  RefreshCw,
  Search,
  SearchCode,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Sparkles,
  Eye,
  EyeOff,
  LoaderCircle,
  UserRound,
  Wifi,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useRef } from 'react';
import { Link, Router as WouterRouter, useLocation } from 'wouter';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Landing from '@/pages/Landing';
import { UserWorkspace } from '@/components/workspace/UserWorkspace';
import type { UserAuth } from '@/lib/api';
import { getDeviceId } from '@/lib/device-identity';

const queryClient = new QueryClient();

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'x-device-id': getDeviceId(), ...(init?.headers ?? {}) },
    ...init,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error || `Request failed (${response.status})`);
  }
  return response.status === 204 ? (undefined as T) : await response.json() as T;
}

type Severity = 'Critical' | 'High' | 'Medium' | 'Low';
type AlertStatus = 'New' | 'Acknowledged' | 'Escalated' | 'Resolved' | 'False Positive';
type IncidentStatus = 'Open' | 'Investigating' | 'Contained' | 'Resolved' | 'False Positive';

type RiskSnapshot = {
  overallRisk: number;
  trustScore: number;
  deviceSignals: number;
  ipSignals: number;
  timeSignals: number;
  blocked: boolean;
};
type Alert = {
  id: string;
  title: string;
  severity: Severity;
  source: string;
  user: string;
  ip: string;
  time: string;
  status: AlertStatus;
  explanation: string;
};
type Incident = {
  id: string;
  title: string;
  severity: Severity;
  status: IncidentStatus;
  assignee: string;
  createdAt: string;
  explanation: string;
};
type ComplianceControl = {
  controlId: string;
  category: string;
  title: string;
  description: string;
  status: 'PASS' | 'FAIL' | 'WARNING' | 'NOT_CHECKED';
  evidenceNotes: string;
  lastChecked: string | null;
};
type AuditBlock = {
  index: number;
  event: string;
  actor: string;
  timestamp: string;
  previousHash: string;
  hash: string;
  verified: boolean;
};
type IntelResult = { ip: string; reputation: string; source: string; lastSeen: string };
type ForensicLog = { eventType: string; actor: string; ip: string; device: string; timestamp: string; outcome: string };
type AdminNotification = {
  id: number;
  type: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
  readAt: string | null;
};
type RiskTrendPoint = { timestamp: string; riskScore: number; riskLevel: string };

const navGroups: { label: string; items: { label: string; href: string; icon: LucideIcon }[] }[] = [
  {
    label: 'Command',
    items: [{ label: 'Overview', href: '/', icon: LayoutDashboard }],
  },
  {
    label: 'Detection & response',
    items: [
      { label: 'Zero Trust', href: '/zero-trust', icon: LockKeyhole },
      { label: 'Threat Detection', href: '/threat-detection', icon: Radar },
      { label: 'Alerts', href: '/alerts', icon: BellRing },
      { label: 'Incidents', href: '/incidents', icon: Siren },
      { label: 'TRINETRA AI Copilot', href: '/trinetra-ai', icon: Sparkles },
    ],
  },
  {
    label: 'Investigation',
    items: [
      { label: 'Threat Intelligence', href: '/threat-intelligence', icon: Globe2 },
      { label: 'Vulnerability Scanner', href: '/vulnerability-scanner', icon: Bug },
      { label: 'Digital Forensics', href: '/digital-forensics', icon: SearchCode },
    ],
  },
  {
    label: 'Governance',
    items: [
      { label: 'Compliance', href: '/compliance', icon: ClipboardCheck },
      { label: 'Blockchain Audit', href: '/blockchain-audit', icon: Blocks },
    ],
  },
];

const initialRisk: RiskSnapshot = {
  overallRisk: 0,
  trustScore: 100,
  deviceSignals: 0,
  ipSignals: 0,
  timeSignals: 0,
  blocked: false,
};
const initialAlerts: Alert[] = [];
const initialIncidents: Incident[] = [];
const initialControls: ComplianceControl[] = [];
const initialBlocks: AuditBlock[] = [];

function severityClass(severity: Severity) {
  if (severity === 'Critical') return 'coral';
  if (severity === 'High') return 'amber';
  if (severity === 'Medium') return 'blue';
  return 'mint';
}

function statusClass(status: string) {
  if (status === 'Resolved' || status === 'Allowed' || status === 'Trusted' || status === 'Verified') return 'mint';
  if (status === 'Escalated' || status === 'Investigating' || status === 'Suspicious' || status === 'Observed') return 'amber';
  if (status === 'Blocked' || status === 'Malicious' || status === 'Critical') return 'coral';
  if (status === 'New' || status === 'Open') return 'purple';
  return 'blue';
}

function Pill({ label, tone }: { label: string; tone?: string }) {
  return <span className={`status-pill ${tone ?? statusClass(label)}`} data-testid={`status-${label.toLowerCase().replaceAll(' ', '-')}`}>{label}</span>;
}

function CardHeader({ title, caption, action }: { title: string; caption?: string; action?: ReactNode }) {
  return (
    <div className="card-header">
      <div>
        <div className="card-title">{title}</div>
        {caption && <div className="card-caption">{caption}</div>}
      </div>
      {action}
    </div>
  );
}

function EmptyState({ icon: Icon, title, detail }: { icon: LucideIcon; title: string; detail: string }) {
  return <div className="empty-state"><Icon /><div><strong>{title}</strong><p>{detail}</p></div></div>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <ErrorBoundary><WorkspaceEntry /></ErrorBoundary>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function WorkspaceEntry() {
  const [booted, setBooted] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserAuth | null>(null);

  const checkAuth = async () => {
    try {
      const user = await apiRequest<UserAuth>('/api/auth/me');
      setCurrentUser(user);
      setAuthenticated(true);
    } catch {
      setCurrentUser(null);
      setAuthenticated(false);
    } finally {
      setAuthChecked(true);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setBooted(true), 900);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    void checkAuth();
  }, []);

  if (!booted || !authChecked) return <Splash />;
  if (!authenticated) {
    if (showSignIn) {
      return (
        <SignIn
          onSignIn={async () => {
            await checkAuth();
          }}
          onBackToLanding={() => setShowSignIn(false)}
        />
      );
    }
    return <Landing onNavigateToSignIn={() => setShowSignIn(true)} />;
  }

  const handleSignOut = async (sessionAlreadyRevoked = false) => {
    if (!sessionAlreadyRevoked) {
      await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    }
    setCurrentUser(null);
    setAuthenticated(false);
  };

  if (currentUser?.role === 'USER') {
    return <UserWorkspace user={currentUser} onSignOut={handleSignOut} onSessionRevoked={() => handleSignOut(true)} />;
  }

  return <Workspace onSignOut={handleSignOut} />;
}

function Splash() {
  const checks = ['Zero Trust Engine', 'Threat Detection Engine', 'Blockchain Audit'];
  return (
    <div className="splash">
      <div className="splash-inner">
        <div className="splash-orbit">
          <div className="brand-mark" />
        </div>
        <div className="splash-wordmark">SENTRIXAI</div>
        <div className="splash-tagline">AI-Powered Zero Trust Cybersecurity</div>
        <div className="splash-status">Initializing Secure Environment…</div>
        <div className="splash-checks">
          {checks.map((check, index) => (
            <div
              className="splash-check"
              key={check}
              style={{ animationDelay: `${index * 160 + 120}ms` }}
            >
              <span className="splash-check-dot">
                <Check />
              </span>
              <span>{check}</span>
              <span className="splash-check-state">READY</span>
            </div>
          ))}
        </div>
        <div className="splash-secured">
          <CircleCheck /> SYSTEM SECURED
        </div>
        <div className="splash-line" />
      </div>
    </div>
  );
}

function SignIn({
  onSignIn,
  onBackToLanding,
}: {
  onSignIn: () => void;
  onBackToLanding: () => void;
}) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);

  const submit = async () => {
    if (!email.trim() || !password.trim()) {
      setNotice({ tone: 'error', text: 'Enter an email and password to continue.' });
      return;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setNotice({ tone: 'error', text: 'Enter your full name to create an account.' });
        return;
      }
      if (password !== passwordConfirm) {
        setNotice({ tone: 'error', text: 'Passwords do not match.' });
        return;
      }
      if (password.length < 8) {
        setNotice({ tone: 'error', text: 'Password must be at least 8 characters long.' });
        return;
      }

      setNotice({ tone: 'info', text: 'Creating secure account & verifying Zero Trust posture…' });
      setLoading(true);
      try {
        await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            password,
            passwordConfirmation: passwordConfirm,
          }),
        });
        setNotice({ tone: 'info', text: 'Account created successfully. Email verification is disabled in demo mode. Logging in...' });
        await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password, rememberDevice: remember }),
        });
        onSignIn();
      } catch (error) {
        setNotice({
          tone: 'error',
          text: error instanceof Error ? error.message : 'Registration failed.',
        });
        setLoading(false);
      }
      return;
    }

    setNotice({ tone: 'info', text: 'Verifying operator access…' });
    setLoading(true);
    try {
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password, rememberDevice: remember }),
      });
      onSignIn();
    } catch (error) {
      setNotice({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Unable to sign in.',
      });
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <button className="back-to-landing" onClick={onBackToLanding} aria-label="Back to landing page">
        ← Back to SentrixAI
      </button>
      <section className="login-panel">
        <div className="login-brand">
          <div className="brand-mark" style={{ background: 'hsl(224 54% 30%)' }} />
          <div>
            <div className="brand-name" style={{ color: 'hsl(224 45% 17%)', fontSize: 19 }}>
              SENTRIXAI
            </div>
            <div className="brand-subtitle">SECURE TODAY. SMARTER TOMORROW.</div>
          </div>
        </div>
        <div style={{ marginTop: 42 }}>
          {/* Sign In vs Register Tabs */}
          <div
            style={{
              display: 'flex',
              gap: 4,
              padding: 4,
              background: 'hsl(220 28% 94%)',
              borderRadius: 12,
              marginBottom: 20,
            }}
          >
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setNotice(null);
              }}
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                border: 0,
                background: mode === 'signin' ? 'white' : 'transparent',
                color: mode === 'signin' ? 'hsl(224 45% 17%)' : 'hsl(222 18% 48%)',
                boxShadow: mode === 'signin' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setNotice(null);
              }}
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                border: 0,
                background: mode === 'register' ? 'white' : 'transparent',
                color: mode === 'register' ? 'hsl(224 45% 17%)' : 'hsl(222 18% 48%)',
                boxShadow: mode === 'register' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              Create Account
            </button>
          </div>

          <div className="eyebrow">
            {mode === 'signin' ? 'Secure workspace access' : 'New operator registration'}
          </div>
          <h1
            style={{
              font: "700 28px/1.1 'Space Grotesk'",
              letterSpacing: '-.055em',
              margin: '8px 0 0',
            }}
          >
            {mode === 'signin' ? (
              <>
                A calmer view of
                <br />
                what is at risk.
              </>
            ) : (
              <>
                Protected files.
                <br />
                Continuous trust.
              </>
            )}
          </h1>
          <p
            style={{
              color: 'hsl(var(--muted-foreground))',
              fontSize: 12,
              lineHeight: 1.6,
              maxWidth: 350,
              marginTop: 10,
              marginBottom: 16,
            }}
          >
            {mode === 'signin'
              ? 'Sign in to access your personal secure file vault, view device sessions, and audit records.'
              : 'Register your account to establish a Zero Trust personal workspace with tamper-evident audit protection.'}
          </p>

          {mode === 'register' && (
            <>
              <label className="input-label" htmlFor="register-name">
                Full name
              </label>
              <input
                className="field"
                id="register-name"
                data-testid="input-register-name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                autoComplete="name"
                placeholder="Jane Doe"
                style={{ width: '100%', marginBottom: 12 }}
              />
            </>
          )}

          <label className="input-label" htmlFor="operator-email">
            {mode === 'signin' ? 'Operator or user email' : 'Email address'}
          </label>
          <input
            className="field"
            id="operator-email"
            data-testid="input-operator-email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            placeholder="user@example.com"
            style={{ width: '100%', marginBottom: 12 }}
          />

          <label className="input-label" htmlFor="operator-password">
            {mode === 'signin' ? 'Access key / Password' : 'Create password (min 8 chars)'}
          </label>
          <div className="password-field" style={{ marginBottom: mode === 'register' ? 12 : 0 }}>
            <input
              className="field"
              id="operator-password"
              data-testid="input-operator-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              style={{ width: '100%', paddingRight: 40 }}
            />
            <button
              className="password-toggle"
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide access key' : 'Show access key'}
              data-testid="button-toggle-password"
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </button>
          </div>

          {mode === 'register' && (
            <>
              <label className="input-label" htmlFor="register-password-confirm">
                Confirm password
              </label>
              <input
                className="field"
                id="register-password-confirm"
                data-testid="input-register-password-confirm"
                type={showPassword ? 'text' : 'password'}
                value={passwordConfirm}
                onChange={(event) => setPasswordConfirm(event.target.value)}
                autoComplete="new-password"
                style={{ width: '100%' }}
              />
            </>
          )}

          {mode === 'signin' && (
            <div className="login-options" style={{ marginTop: 10 }}>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  data-testid="checkbox-remember-me"
                />
                <span>Remember this device</span>
              </label>
            </div>
          )}

          {notice && (
            <div className={`auth-notice ${notice.tone}`} role="status" style={{ marginTop: 12 }}>
              {notice.tone === 'error' ? <CircleAlert /> : <CircleCheck />}
              <span>{notice.text}</span>
            </div>
          )}

          <button
            className="button button-primary"
            data-testid="button-sign-in"
            onClick={submit}
            disabled={loading}
            style={{ width: '100%', marginTop: 18 }}
          >
            {loading ? (
              <>
                <LoaderCircle className="spin" />{' '}
                {mode === 'register' ? 'Creating account…' : 'Checking access…'}
              </>
            ) : mode === 'register' ? (
              <>
                Create secure account <ArrowUpRight />
              </>
            ) : (
              <>
                Enter workspace <ArrowUpRight />
              </>
            )}
          </button>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              marginTop: 14,
              color: 'hsl(var(--muted-foreground))',
              fontSize: 10,
            }}
          >
            <CircleCheck style={{ width: 14, color: 'hsl(169 42% 36%)' }} /> Server-authorized session
            · httpOnly cookie · Zero Trust protected
          </div>
        </div>
      </section>
      <section className="login-visual">
        <div className="login-visual-content">
          <div className="eyebrow" style={{ color: 'hsl(171 43% 74%)' }}>
            Trust is a running state
          </div>
          <h2>
            Signals, context,
            <br />
            decisions — together.
          </h2>
          <p>
            SentrixAI gives users and security teams one unified, verifiable surface for identity risk,
            Zero Trust file protection, and immutable audit transparency.
          </p>
          <div className="feature-list">
            {[
              'Zero Trust personal secure file vault',
              'Cryptographically sealed SHA-256 integrity hashing',
              'Tamper-evident immutable audit chain',
            ].map((item) => (
              <div className="feature-item" key={item}>
                <Check />
                {item}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function Workspace({ onSignOut }: { onSignOut: () => void }) {
  const [location] = useLocation();
  const [mobileNav, setMobileNav] = useState(false);
  const [risk, setRisk] = useState<RiskSnapshot>(initialRisk);
  const [alerts, setAlerts] = useState<Alert[]>(initialAlerts);
  const [incidents, setIncidents] = useState<Incident[]>(initialIncidents);
  const [controls, setControls] = useState<ComplianceControl[]>(initialControls);
  const [blocks, setBlocks] = useState<AuditBlock[]>(initialBlocks);
  const [operator, setOperator] = useState<UserAuth | null>(null);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [auditStatus, setAuditStatus] = useState<'UNKNOWN' | 'VERIFIED' | 'FAILED'>('UNKNOWN');
  const [pipelineStage, setPipelineStage] = useState(-1);
  const [aiMessage, setAiMessage] = useState('No active attack simulation. TRINETRA AI is watching the trust graph and will explain the next meaningful change.');
  const [toast, setToast] = useState('');
  const [copilotPrompt, setCopilotPrompt] = useState('');
  const [aiProcessing, setAiProcessing] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [riskTrend, setRiskTrend] = useState<RiskTrendPoint[]>([]);

  // ---- Real-time admin security stream (SSE) -------------------------------
  // ADMIN connections receive alert/incident fan-out; the workspace refetches
  // its REAL records when an event arrives — no polling, no fake data.
  const { state: streamState, lastEvent } = useSecurityStream(true);
  const [streamNotice, setStreamNotice] = useState<string | null>(null);
  const seenAdminEventsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!lastEvent) return;
    if (!seenAdminEventsRef.current.has(lastEvent.eventId)) {
      seenAdminEventsRef.current.add(lastEvent.eventId);
      const label =
        lastEvent.kind === 'alert'
          ? `New security alert ${lastEvent.eventId} recorded`
          : `New incident ${lastEvent.eventId} opened`;
      setStreamNotice(label);
      window.setTimeout(() => {
        setStreamNotice((current) => (current === label ? null : current));
      }, 8_000);
    }
    void refreshWorkspace();
  }, [lastEvent]);

  const activeKey = location === '/' ? 'overview' : location.replace('/', '');
  const pageMeta: Record<string, { title: string; description: string }> = {
    overview: { title: 'Overview', description: 'The current security posture across your environment.' },
    'zero-trust': { title: 'Zero Trust', description: 'Trust is evaluated continuously, not granted once.' },
    'threat-detection': { title: 'Threat Detection', description: 'Machine learning signals, grouped with operational context.' },
    alerts: { title: 'Alerts', description: 'Review, route, and close the signals that need a human decision.' },
    incidents: { title: 'Incidents', description: 'Coordinate response from first signal to resolution.' },
    'trinetra-ai': { title: 'TRINETRA AI Copilot', description: 'Explanations and next actions grounded in your security graph.' },
    'threat-intelligence': { title: 'Threat Intelligence', description: 'External reputation, internal sightings, and useful context.' },
    'vulnerability-scanner': { title: 'Vulnerability Scanner', description: 'Prioritize exposure by reachability and exploit context.' },
    compliance: { title: 'Compliance', description: 'Control coverage with a readable, living score.' },
    'digital-forensics': { title: 'Digital Forensics', description: 'Trace actions, identities, devices, and outcomes.' },
    'blockchain-audit': { title: 'Blockchain Audit', description: 'A verifiable chain of security activity.' },
  };
  const meta = pageMeta[activeKey] ?? pageMeta.overview;

  const refreshWorkspace = async () => {
    try {
      const [me, summary, nextAlerts, nextIncidents, nextBlocks] = await Promise.all([
        apiRequest<UserAuth>('/api/auth/me'),
        apiRequest<{ overallRisk: number; trustScore: number }>('/api/workspace/summary'),
        apiRequest<Alert[]>('/api/workspace/alerts'),
        apiRequest<Incident[]>('/api/workspace/incidents'),
        apiRequest<AuditBlock[]>('/api/workspace/audit-blocks'),
      ]);
      setOperator(me);
      setRisk((current) => ({ ...current, overallRisk: summary.overallRisk, trustScore: summary.trustScore }));
      setAlerts(nextAlerts);
      setIncidents(nextIncidents);
      setBlocks(nextBlocks);
      try {
        const evals = await apiRequest<Array<{ riskScore: number; riskLevel: string; timestamp: string }>>('/api/workspace/risk-evaluations');
        setRiskTrend(
          [...evals]
            .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
            .slice(-24)
            .map((e) => ({ timestamp: e.timestamp, riskScore: e.riskScore, riskLevel: e.riskLevel }))
        );
      } catch {
        setRiskTrend([]);
      }
      try {
        setControls(await apiRequest<ComplianceControl[]>('/api/admin/compliance'));
      } catch {
        setControls([]);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('Authentication')) onSignOut();
    }
  };
  const refreshNotifications = async () => {
    try {
      const res = await apiRequest<{ items: AdminNotification[] }>('/api/notifications');
      setNotifications(res.items ?? []);
    } catch {
      setNotifications([]);
    }
  };
  const [trinetraStatus, setTrinetraStatus] = useState<{
    status: 'ONLINE' | 'FALLBACK';
    mode: 'LOCAL_AI' | 'FALLBACK';
    model?: string;
    reachable: boolean;
  }>({ status: 'ONLINE', mode: 'LOCAL_AI', model: 'llama3.2:3b', reachable: true });

  useEffect(() => { void refreshWorkspace(); void refreshNotifications(); }, []);
  useEffect(() => {
    const timer = window.setInterval(() => void refreshNotifications(), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    apiRequest<{ status: 'ONLINE' | 'FALLBACK'; mode: 'LOCAL_AI' | 'FALLBACK'; model?: string; reachable: boolean }>('/api/trinetra/status')
      .then((res) => setTrinetraStatus(res))
      .catch(() => setTrinetraStatus({ status: 'FALLBACK', mode: 'FALLBACK', reachable: false }));
  }, []);
  useEffect(() => {
    if (pipelineStage < 0 || pipelineStage >= 5) return;
    const timer = window.setTimeout(() => setPipelineStage((stage) => Math.min(stage + 1, 5)), 820);
    return () => window.clearTimeout(timer);
  }, [pipelineStage]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const simulateAttack = async () => {
    setPipelineStage(0);
    setAiMessage('TRINETRA AI is correlating the controlled demonstration event…');
    try {
      await apiRequest('/api/admin/simulate-attack', { method: 'POST' });
      await refreshWorkspace();
      setPipelineStage(5);
      setRisk((current) => ({ ...current, overallRisk: 100, trustScore: 0, blocked: true }));
      setAiMessage('The controlled demonstration event was recorded by the server. Review the alert, incident, response action, and audit chain for the persisted evidence.');
      setToast('Controlled demonstration event recorded.');
    } catch (error) {
      setPipelineStage(-1);
      setToast(error instanceof Error ? error.message : 'Simulation could not be started.');
    }
  };
  const updateAlertStatus = async (id: string, status: AlertStatus) => {
    try {
      await apiRequest(`/api/admin/alerts/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await refreshWorkspace();
      setToast(`${id} marked ${status.toLowerCase()}.`);
    } catch (error) { setToast(error instanceof Error ? error.message : 'Alert update failed.'); }
  };
  const updateIncidentStatus = async (id: string, status: IncidentStatus) => {
    try {
      await apiRequest(`/api/admin/incidents/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await refreshWorkspace();
      setToast(`${id} moved to ${status.toLowerCase()}.`);
    } catch (error) { setToast(error instanceof Error ? error.message : 'Incident update failed.'); }
  };
  const toggleControl = (id: string) => {
    const control = controls.find((item) => item.controlId === id);
    if (!control) return;
    const nextStatus = control.status === 'PASS' ? 'WARNING' : 'PASS';
    apiRequest(`/api/admin/compliance/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus, evidenceNotes: control.evidenceNotes }),
    }).then(async () => {
      await refreshWorkspace();
      setToast(`${control.title} marked ${nextStatus}.`);
    }).catch((error) => setToast(error instanceof Error ? error.message : 'Compliance update failed.'));
  };
  const verifyIntegrity = async () => {
    try {
      const result = await apiRequest<{ valid: boolean }>('/api/admin/audit/verify');
      setAuditStatus(result.valid ? 'VERIFIED' : 'FAILED');
      setToast(result.valid ? 'Integrity verified by the server.' : 'Integrity compromised. Review the audit errors.');
      await refreshWorkspace();
    } catch (error) { setToast(error instanceof Error ? error.message : 'Integrity verification failed.'); }
  };
  const askTrinetra = () => {
    if (!copilotPrompt.trim()) return;
    const question = copilotPrompt.trim();
    setCopilotPrompt('');
    setAiProcessing(true);
    setToast('TRINETRA AI is reviewing server-provided security context.');
    const latestAlert = alerts[0];
    apiRequest<{ whyThisMatters: string; recommendedAction: string; mode?: string; model?: string }>('/api/admin/trinetra/explain', {
      method: 'POST',
      body: JSON.stringify({
        question,
        alertType: latestAlert?.source ?? 'WORKSPACE_REVIEW',
        severity: latestAlert?.severity,
        riskScore: risk.overallRisk,
        riskLevel: risk.overallRisk >= 80 ? 'CRITICAL' : risk.overallRisk >= 60 ? 'HIGH' : risk.overallRisk >= 30 ? 'MEDIUM' : 'LOW',
        riskFactors: alerts.slice(0, 3).map((alert) => alert.explanation.slice(0, 120)),
        mlPrediction: 'SEE_ALERT_CONTEXT',
      }),
    }).then((result) => {
      const engine = result.mode === 'LOCAL_AI' ? `Local AI (${result.model ?? 'llama3.2:3b'})` : 'Rule-based fallback (local AI unavailable)';
      setAiMessage(`${result.whyThisMatters} Recommended action: ${result.recommendedAction}\n\nEngine: ${engine}`);
      setAiProcessing(false);
      setToast('TRINETRA AI completed a contextual review.');
    }).catch((error) => {
      setAiProcessing(false);
      setToast(error instanceof Error ? error.message : 'TRINETRA AI is unavailable.');
    });
  };

  return (
    <div className="app-shell">
      <Sidebar activeKey={activeKey} open={mobileNav} onClose={() => setMobileNav(false)} onSignOut={onSignOut} />
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="button button-quiet mobile-menu" data-testid="button-open-navigation" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu /></button><div><div className="breadcrumb"><span>SENTRIXAI</span><ChevronRight /><span>Command center</span><ChevronRight /><strong>{meta.title}</strong></div><div className="topbar-title">{meta.title}</div></div></div>
           <div className="topbar-right"><div className="live-indicator" data-testid="admin-live-indicator" title={streamState === 'live' ? 'Real-time security event stream connected' : streamState === 'reconnecting' ? 'Real-time security event stream reconnecting' : 'Connecting to the real-time security event stream'}><span className={`live-dot ${streamState === 'live' ? '' : 'paused'}`} /> {streamState === 'live' ? 'LIVE security monitoring' : streamState === 'reconnecting' ? 'RECONNECTING…' : 'CONNECTING…'}</div><div className="profile-wrap"><button className="header-icon notification-button" aria-label="View notifications" data-testid="button-header-notifications" aria-expanded={notifOpen} onClick={() => setNotifOpen((open) => !open)}><BellRing />{notifications.some((n) => !n.readAt) && <span />}</button>{notifOpen && <div className="profile-menu" style={{ width: 340 }}><div className="profile-menu-heading"><BellRing /><div><strong>Security notifications</strong><span>{notifications.filter((n) => !n.readAt).length} unread</span></div></div><div style={{ maxHeight: 300, overflowY: 'auto' }}>{notifications.length === 0 ? <div className="profile-menu-note">No security notifications recorded.</div> : notifications.slice(0, 10).map((n) => <button key={n.id} className="profile-menu-note" style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 12px', borderBottom: '1px solid hsl(226 28% 92%)', background: !n.readAt ? 'hsl(226 100% 97%)' : 'transparent' }} onClick={() => setNotifOpen(false)}><strong style={{ fontSize: 10, textTransform: 'uppercase' }}>{n.type.replaceAll('_', ' ')}</strong><div style={{ fontSize: 11, marginTop: 2 }}>{n.message.slice(0, 140)}{n.message.length > 140 ? '…' : ''}</div><span style={{ fontSize: 9, opacity: 0.7 }}>{new Date(n.createdAt).toLocaleString()}</span></button>)}</div></div>}</div><div className="profile-wrap"><button className="profile-button" aria-expanded={profileOpen} aria-label="Open profile menu" data-testid="button-profile-menu" onClick={() => setProfileOpen((open) => !open)}><span className="operator-avatar">{(operator?.fullName ?? 'OP').slice(0, 2).toUpperCase()}</span><span className="profile-name">{operator?.fullName ?? 'Authenticated operator'}</span><ChevronDown /></button>{profileOpen && <div className="profile-menu"><div className="profile-menu-heading"><UserRound /><div><strong>{operator?.fullName ?? 'Authenticated operator'}</strong><span>{operator?.email ?? ''}</span></div></div><div className="profile-menu-note">Role: {operator?.role ?? 'UNKNOWN'} · Identity supplied by the API session</div><button className="profile-logout" onClick={onSignOut} data-testid="button-header-sign-out"><LogOut /> Sign out</button></div>}</div></div>
        </header>
        <div className="main-content">
          <div className="page-heading">
            <div><div className="eyebrow">Operational view</div><h1>{meta.title}</h1><p>{meta.description}</p></div>
            {activeKey === 'overview' && <button className="button button-primary" data-testid="button-simulate-attack" onClick={simulateAttack} disabled={pipelineStage >= 0 && pipelineStage < 5}><Activity /> Simulate attack</button>}
          </div>
          {activeKey === 'overview' && <Overview risk={risk} alerts={alerts} incidents={incidents} pipelineStage={pipelineStage} aiMessage={aiMessage} processing={aiProcessing} onSimulate={simulateAttack} trinetraStatus={trinetraStatus} riskTrend={riskTrend} />}
          {activeKey === 'zero-trust' && <ZeroTrust risk={risk} />}
           {activeKey === 'threat-detection' && <ThreatDetection risk={risk} alerts={alerts} pipelineStage={pipelineStage} onSimulate={simulateAttack} riskTrend={riskTrend} />}
          {activeKey === 'alerts' && <AlertsPage alerts={alerts} onStatus={updateAlertStatus} />}
          {activeKey === 'incidents' && <IncidentsPage incidents={incidents} onStatus={updateIncidentStatus} />}
          {activeKey === 'trinetra-ai' && <CopilotPage message={aiMessage} prompt={copilotPrompt} processing={aiProcessing} onPrompt={setCopilotPrompt} onAsk={askTrinetra} trinetraStatus={trinetraStatus} />}
          {activeKey === 'threat-intelligence' && <ThreatIntelPage />}
          {activeKey === 'vulnerability-scanner' && <VulnerabilityPage />}
          {activeKey === 'compliance' && <CompliancePage controls={controls} onToggle={toggleControl} />}
          {activeKey === 'digital-forensics' && <ForensicsPage />}
          {activeKey === 'blockchain-audit' && <BlockchainPage blocks={blocks} onVerify={verifyIntegrity} auditStatus={auditStatus} />}
        </div>
      </main>
      {toast && <div className="toast-note" data-testid="status-action-message"><CircleCheck />{toast}</div>}
      {streamNotice && (
        <div className="toast-note" role="alert" data-testid="admin-live-event-notice" style={{ background: 'hsl(0 62% 32%)' }}>
          <ShieldAlert /> {streamNotice}
        </div>
      )}
    </div>
  );
}

function Sidebar({ activeKey, open, onClose, onSignOut }: { activeKey: string; open: boolean; onClose: () => void; onSignOut: () => void }) {
  return <aside className={`sidebar ${open ? 'open' : ''}`}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 9px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <div className="brand-mark" />
        <div>
          <div className="brand-name" style={{ fontSize: 15 }}>SENTRIXAI</div>
          <div className="sidebar-brand-subtitle">SECURE TODAY. SMARTER TOMORROW.</div>
        </div>
      </div>
      <button className="button button-quiet mobile-menu" onClick={onClose} aria-label="Close navigation"><X /></button>
    </div>
    <nav style={{ marginTop: 21 }}>{navGroups.map((group) => <div key={group.label}><div className="sidebar-section-label">{group.label}</div>{group.items.map(({ label, href, icon: Icon }) => <Link href={href} key={label} className={`nav-item ${activeKey === (href === '/' ? 'overview' : href.slice(1)) ? 'active' : ''}`} onClick={onClose} data-testid={`link-nav-${label.toLowerCase().replaceAll(' ', '-')}`}><Icon /><span>{label}</span></Link>)}</div>)}</nav>
    <div className="sidebar-footer"><div className="eyebrow" style={{ color: 'hsl(225 20% 63%)', margin: '0 9px 8px' }}>Signed in as</div><div className="operator-chip"><div className="operator-avatar">OP</div><div style={{ minWidth: 0, flex: 1 }}><div style={{ color: 'white', fontSize: 11, fontWeight: 700 }}>Authenticated operator</div><div style={{ color: 'hsl(225 20% 63%)', font: '9px var(--app-font-mono)', marginTop: 3 }}>Server-authorized session</div></div><button onClick={onSignOut} aria-label="Sign out" data-testid="button-sign-out" style={{ color: 'hsl(225 20% 63%)', background: 'transparent', border: 0, padding: 3 }}><LogOut style={{ width: 14 }} /></button></div></div>
  </aside>;
}

function Overview({ risk, alerts, incidents, pipelineStage, aiMessage, processing, onSimulate, trinetraStatus, riskTrend }: { risk: RiskSnapshot; alerts: Alert[]; incidents: Incident[]; pipelineStage: number; aiMessage: string; processing: boolean; onSimulate: () => void; trinetraStatus?: { status: 'ONLINE' | 'FALLBACK'; mode: 'LOCAL_AI' | 'FALLBACK'; model?: string; reachable: boolean }; riskTrend: RiskTrendPoint[] }) {
  const activeAlerts = alerts.filter((alert) => alert.status !== 'Resolved').length;
  const chartData = riskTrend.map((point, index) => ({
    time: new Date(point.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    risk: point.riskScore,
    detections: alerts.filter((alert) => {
      const alertTime = new Date(alert.time).getTime();
      const pointTime = new Date(point.timestamp).getTime();
      return !Number.isNaN(alertTime) && !Number.isNaN(pointTime) && alertTime >= pointTime - 3_600_000 && alertTime <= pointTime;
    }).length,
  }));
  const signalRows: { label: string; value: number; icon: LucideIcon }[] = [
    { label: 'Device posture', value: risk.deviceSignals, icon: Laptop },
    { label: 'Network reputation', value: risk.ipSignals, icon: Wifi },
    { label: 'Time anomaly', value: risk.timeSignals, icon: Clock3 },
  ];
  return <div>
     <div className="stat-grid">
       <div className="card stat-card risk-card"><div className="stat-card-top"><div className="stat-label">Overall risk</div><div className="stat-icon stat-icon-coral"><ShieldAlert /></div></div><div className="risk-score"><div className="stat-value" data-testid="metric-overall-risk">{risk.overallRisk}</div><small>/ 100</small></div><div className="stat-trend">{risk.blocked ? <><CircleCheck style={{ width: 12 }} /> response contained</> : <><CircleDot style={{ width: 12 }} /> current persisted score</>}</div></div>
       <div className="card stat-card accent-mint"><div className="stat-card-top"><div className="stat-label">Trust score</div><div className="stat-icon"><ShieldCheck /></div></div><div className="stat-value" data-testid="metric-trust-score">{risk.trustScore}</div><div className="stat-trend good"><CircleCheck style={{ width: 12 }} /> policy coverage</div></div>
        <div className="card stat-card accent-amber"><div className="stat-card-top"><div className="stat-label">Active alerts</div><div className="stat-icon"><BellRing /></div></div><div className="stat-value" data-testid="metric-active-alerts">{activeAlerts}</div><div className="stat-trend"><BellRing style={{ width: 12 }} /> persisted records</div></div>
        <div className="card stat-card accent-blue"><div className="stat-card-top"><div className="stat-label">Open incidents</div><div className="stat-icon"><Siren /></div></div><div className="stat-value" data-testid="metric-open-incidents">{incidents.filter((item) => item.status !== 'Resolved').length}</div><div className="stat-trend"><Siren style={{ width: 12 }} /> server count</div></div>
    </div>
    {pipelineStage >= 0 && <div className="card" style={{ marginTop: 14 }}><CardHeader title="Response pipeline" caption={pipelineStage >= 5 ? 'Simulation complete — evidence preserved' : 'Live simulation in progress'} action={pipelineStage >= 5 ? <Pill label="Contained" tone="mint" /> : <Pill label="Processing" tone="purple" />} /><div className="pipeline"><div className="pipeline-line">{['Signal received', 'Classified', 'Explained', 'Access blocked', 'Audit sealed'].map((step, index) => <div className={`pipeline-step ${pipelineStage > index ? 'done' : pipelineStage === index ? 'current' : ''}`} key={step}><div className="pipeline-dot">{pipelineStage > index ? <Check style={{ width: 14 }} /> : index + 1}</div><span>{step}</span></div>)}</div></div></div>}
    <div className="grid-main">
      <div className="card"><CardHeader title="Risk movement" caption="Last 24 hours / normalized score" action={<span className="eyebrow">live window</span>} /><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="risk-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="hsl(220 65% 57%)" stopOpacity=".24" /><stop offset="100%" stopColor="hsl(220 65% 57%)" stopOpacity=".02" /></linearGradient></defs><CartesianGrid stroke="hsl(226 28% 90%)" vertical={false} /><XAxis dataKey="time" tick={{ fontSize: 9, fill: 'hsl(222 18% 48%)' }} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: 'hsl(222 18% 48%)' }} axisLine={false} tickLine={false} width={28} /><Tooltip contentStyle={{ border: '1px solid hsl(226 28% 88%)', borderRadius: 8, fontSize: 10, boxShadow: 'none' }} /><Area type="monotone" dataKey="risk" stroke="hsl(220 65% 57%)" strokeWidth={2} fill="url(#risk-fill)" /></AreaChart></ResponsiveContainer></div></div>
        <div className="card ai-card"><CardHeader title="TRINETRA AI perspective" caption="Security intelligence / current context" action={<div className="ai-avatar"><BrainCircuit /><span /></div>} /><div className="ai-state"><span className={`ai-online-dot ${trinetraStatus?.status === 'ONLINE' ? 'online' : 'fallback'}`} /> {processing ? 'Processing server context' : trinetraStatus?.status === 'ONLINE' ? `Local AI Online · Local Ollama · ${trinetraStatus.model || 'llama3.2:3b'}` : 'Fallback mode · Rule-based Analysis'}<span className="ai-time">current session</span></div><div className={`ai-copy ${processing ? 'is-processing' : ''}`} data-testid="text-trinetra-explanation">{processing ? <><span className="typing-dots"><i /><i /><i /></span> TRINETRA AI is examining the current evidence chain…</> : aiMessage}</div><div className="ai-context"><strong>Advisory only</strong><span>Recommendations do not automatically execute containment or remediation actions.</span></div><div className="ai-footer"><span>Provider status is reported by the server</span><Link href="/trinetra-ai" style={{ color: 'hsl(263 42% 45%)', textDecoration: 'none', fontWeight: 700 }}>Open copilot <ChevronRight style={{ width: 13, verticalAlign: 'middle' }} /></Link></div></div>
    </div>
    <div className="section-grid">
      <div className="card"><CardHeader title="Priority alerts" caption="Signals requiring a decision" action={<Link href="/alerts" className="button button-quiet" style={{ textDecoration: 'none' }}>View all <ArrowUpRight /></Link>} /><div className="alert-feed">{alerts.slice(0, 3).map((alert) => <div className="feed-row" key={alert.id}><div className="feed-icon"><ShieldAlert /></div><div className="feed-content"><strong>{alert.title}</strong><div className="feed-meta"><Pill label={alert.severity} /><span>{alert.id}</span><span>{alert.time}</span></div></div><ChevronRight style={{ width: 14, color: 'hsl(222 18% 48%)' }} /></div>)}</div></div>
      <div className="card"><CardHeader title="Trust signals" caption="Inputs shaping the current score" /><div style={{ padding: '0 18px 17px' }}>{signalRows.map(({ label, value, icon: Icon }) => <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 0', borderTop: '1px solid hsl(226 28% 92%)' }} key={label}><div style={{ width: 27, height: 27, display: 'grid', placeItems: 'center', borderRadius: 7, background: value > 1 ? 'hsl(35 82% 61% / .16)' : 'hsl(169 44% 57% / .15)', color: value > 1 ? 'hsl(32 69% 34%)' : 'hsl(169 42% 36%)' }}><Icon style={{ width: 14 }} /></div><div style={{ flex: 1, fontSize: 11, fontWeight: 700 }}>{label}</div><div className="mono" style={{ fontSize: 11 }}>{value} signal{value === 1 ? '' : 's'}</div></div>)}</div></div>
    </div>
     <div style={{ marginTop: 14, color: 'hsl(var(--muted-foreground))', fontSize: 10, display: 'flex', alignItems: 'center', gap: 7 }}><CircleDot style={{ width: 13, color: 'hsl(169 42% 36%)' }} /> Risk summary derived from persisted API records <button onClick={onSimulate} data-testid="button-rerun-simulation" style={{ marginLeft: 'auto', border: 0, background: 'transparent', color: 'hsl(220 52% 38%)', fontSize: 10, fontWeight: 700 }}>Run controlled simulation</button></div>
  </div>;
}

function ZeroTrust({ risk }: { risk: RiskSnapshot }) {
  const rows: string[][] = [];
  const checks = [
    ['Identity context', risk.trustScore > 0 ? 'Recorded' : 'No data'],
    ['Device signals', risk.deviceSignals > 0 ? `${risk.deviceSignals} observed` : 'No data'],
    ['Network signals', risk.ipSignals > 0 ? `${risk.ipSignals} observed` : 'No data'],
  ];
  return <div><div className="section-grid" style={{ marginTop: 0 }}><div className="card" style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 22 }}><div className="score-ring" style={{ ['--score' as string]: `${risk.trustScore}%` }}><strong>{risk.trustScore}</strong></div><div><div className="eyebrow">Current trust posture</div><h2 style={{ font: "700 21px 'Space Grotesk'", margin: '7px 0' }}>Continuously evaluated</h2><p style={{ margin: 0, color: 'hsl(var(--muted-foreground))', fontSize: 11, lineHeight: 1.6 }}>Identity, device, network, and time signals are evaluated at every meaningful action.</p></div></div><div className="card"><CardHeader title="Policy checks" caption="Values reflect persisted evaluations only" /><div style={{ padding: '0 18px 15px' }}>{checks.map(([label, value]) => <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '12px 0', borderTop: '1px solid hsl(226 28% 92%)', fontSize: 10 }}><span>{label}</span><Pill label={value} /></div>)}</div></div></div><div className="card" style={{ marginTop: 14 }}><CardHeader title="Recent trust decisions" caption="The server has not returned user-level decisions for this view yet" action={<Pill label="No fabricated rows" tone="blue" />} />{rows.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Identity</th><th>Role</th><th>Source IP</th><th>Device posture</th><th>Decision</th></tr></thead><tbody>{rows.map((row) => <tr key={row[0]}><td className="table-primary">{row[0]}</td><td>{row[1]}</td><td className="mono">{row[2]}</td><td><Pill label={row[3]} /></td><td><Pill label={row[4]} /></td></tr>)}</tbody></table></div> : <EmptyState icon={LockKeyhole} title="No trust decisions loaded" detail="Run an authenticated evaluation to populate this view." />}</div></div>;
}

function ThreatDetection({ risk, alerts, pipelineStage, onSimulate, riskTrend }: { risk: RiskSnapshot; alerts: Alert[]; pipelineStage: number; onSimulate: () => void; riskTrend: RiskTrendPoint[] }) {
  const chartData = riskTrend.map((point, index) => ({
    time: new Date(point.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    detections: alerts.filter((alert) => {
      const alertTime = new Date(alert.time).getTime();
      const pointTime = new Date(point.timestamp).getTime();
      return !Number.isNaN(alertTime) && !Number.isNaN(pointTime) && alertTime >= pointTime - 3_600_000 && alertTime <= pointTime;
    }).length,
  }));
  const highConfidence = alerts.filter((alert) => alert.severity === 'High' || alert.severity === 'Critical').length;
  return <div><div className="stat-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}><div className="card stat-card"><div className="stat-label">Persisted detections</div><div className="stat-value">{alerts.length}</div><div className="stat-trend"><BellRing style={{ width: 12 }} /> server count</div></div><div className="card stat-card"><div className="stat-label">High severity</div><div className="stat-value">{highConfidence}</div><div className="stat-trend"><CircleCheck style={{ width: 12 }} /> stored alerts</div></div><div className="card stat-card"><div className="stat-label">Model status</div><div className="stat-value" style={{ fontSize: 18 }}>SERVER</div><div className="stat-trend"><Clock3 style={{ width: 12 }} /> model metadata via API</div></div><div className="card stat-card"><div className="stat-label">Risk score</div><div className="stat-value">{risk.overallRisk}</div><div className="stat-trend"><ShieldCheck style={{ width: 12 }} /> Zero Trust decision</div></div></div><div className="grid-main"><div className="card"><CardHeader title="Detection volume" caption="Current persisted classification count" /><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData}><CartesianGrid stroke="hsl(226 28% 90%)" vertical={false} /><XAxis dataKey="time" tick={{ fontSize: 9 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 9 }} axisLine={false} tickLine={false} width={23} /><Tooltip contentStyle={{ border: '1px solid hsl(226 28% 88%)', borderRadius: 8, fontSize: 10 }} /><Bar dataKey="detections" fill="hsl(263 56% 65%)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></div><div className="card"><CardHeader title="Detection layers" caption="No client-side confidence values are fabricated." /><EmptyState icon={Radar} title="Layer details are server-owned" detail="Use the ML admin endpoint for measured metadata and predictions." /></div></div><div className="card" style={{ marginTop: 14 }}><CardHeader title="Controlled simulation" caption="Exercise the complete detection-to-audit path" action={<button className="button button-primary" onClick={onSimulate} disabled={pipelineStage >= 0 && pipelineStage < 5} data-testid="button-detection-simulate"><Activity /> Simulate attack</button>} /><div style={{ padding: '0 18px 17px', fontSize: 11, color: 'hsl(var(--muted-foreground))', lineHeight: 1.6 }}>The server records the controlled event, evaluates risk, runs the persisted model, creates response records, blocks the simulated source, and appends audit evidence.</div></div></div>;
}

function AlertsPage({ alerts, onStatus }: { alerts: Alert[]; onStatus: (id: string, status: AlertStatus) => void }) {
  const [query, setQuery] = useState('');
  const [severity, setSeverity] = useState('All');
  const filtered = useMemo(() => alerts.filter((alert) => `${alert.title} ${alert.id} ${alert.user} ${alert.ip}`.toLowerCase().includes(query.toLowerCase()) && (severity === 'All' || alert.severity === severity)), [alerts, query, severity]);
  return <div className="card"><div className="toolbar"><div className="search-wrap"><Search /><input className="field search-field" data-testid="input-alert-search" placeholder="Search alerts, users, IPs" value={query} onChange={(event) => setQuery(event.target.value)} /></div><select className="field" data-testid="select-alert-severity" value={severity} onChange={(event) => setSeverity(event.target.value)}><option>All</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select><div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 7, color: 'hsl(var(--muted-foreground))', fontSize: 10 }}><Filter style={{ width: 13 }} /> {filtered.length} visible</div></div>{filtered.length === 0 ? <EmptyState icon={Search} title="No matching alerts" detail="Try a different search or severity filter." /> : <div className="table-wrap"><table className="table"><thead><tr><th>Signal</th><th>Severity</th><th>Source</th><th>Context</th><th>Status</th><th>Action</th></tr></thead><tbody>{filtered.map((alert) => <tr key={alert.id} data-testid={`row-alert-${alert.id}`}><td><div className="table-primary">{alert.title}</div><div className="table-secondary">{alert.id} · {alert.explanation}</div></td><td><Pill label={alert.severity} /></td><td>{alert.source}</td><td><div>{alert.user}</div><div className="table-secondary mono">{alert.ip} · {alert.time}</div></td><td><Pill label={alert.status} /></td><td><div className="action-row">{alert.status === 'New' && <button className="button button-quiet" onClick={() => onStatus(alert.id, 'Acknowledged')} data-testid={`button-ack-${alert.id}`}>Acknowledge</button>}{alert.status !== 'Escalated' && alert.status !== 'Resolved' && <button className="button button-quiet" onClick={() => onStatus(alert.id, 'Escalated')} data-testid={`button-escalate-${alert.id}`}>Escalate</button>}{alert.status !== 'Resolved' && <button className="button button-quiet" onClick={() => onStatus(alert.id, 'Resolved')} data-testid={`button-resolve-${alert.id}`}>Resolve</button>}</div></td></tr>)}</tbody></table></div>}</div>;
}

function IncidentsPage({ incidents, onStatus }: { incidents: Incident[]; onStatus: (id: string, status: IncidentStatus) => void }) {
  return <div className="card"><CardHeader title="Incident queue" caption={`${incidents.filter((item) => item.status !== 'Resolved').length} active investigations`} action={<Pill label="Response team online" tone="mint" />} /><div className="table-wrap"><table className="table"><thead><tr><th>Incident</th><th>Severity</th><th>State</th><th>Assignee</th><th>Created</th><th>Move state</th></tr></thead><tbody>{incidents.map((incident) => <tr key={incident.id}><td><div className="table-primary">{incident.title}</div><div className="table-secondary">{incident.id} · {incident.explanation}</div></td><td><Pill label={incident.severity} /></td><td><Pill label={incident.status} /></td><td>{incident.assignee}</td><td className="mono">{incident.createdAt}</td><td><div className="action-row">{incident.status === 'Open' && <button className="button button-quiet" onClick={() => onStatus(incident.id, 'Investigating')} data-testid={`button-investigate-${incident.id}`}>Investigate</button>}{incident.status === 'Investigating' && <button className="button button-quiet" onClick={() => onStatus(incident.id, 'Resolved')} data-testid={`button-resolve-incident-${incident.id}`}>Resolve</button>}{incident.status === 'Resolved' && <span className="mono" style={{ color: 'hsl(169 42% 36%)', fontSize: 10 }}>closed</span>}</div></td></tr>)}</tbody></table></div></div>;
}

function CopilotPage({ message, prompt, processing, onPrompt, onAsk, trinetraStatus }: { message: string; prompt: string; processing: boolean; onPrompt: (value: string) => void; onAsk: () => void; trinetraStatus?: { status: 'ONLINE' | 'FALLBACK'; mode: 'LOCAL_AI' | 'FALLBACK'; model?: string; reachable: boolean } }) {
  return <div className="section-grid" style={{ marginTop: 0 }}><div className="card ai-card"><CardHeader title="TRINETRA AI / live reasoning" caption="Grounded in persisted server context" action={<Pill label={processing ? 'Processing' : trinetraStatus?.status === 'ONLINE' ? `Local AI Online (${trinetraStatus.model || 'llama3.2:3b'})` : 'Fallback Mode'} tone={processing ? 'purple' : trinetraStatus?.status === 'ONLINE' ? 'mint' : 'amber'} />} /><div className="ai-copy" style={{ minHeight: 175 }}><div className="copilot-message"><div className="ai-avatar large"><BrainCircuit /><span /></div><div><div className="copilot-meta"><strong>TRINETRA AI</strong><span>current session</span></div><div className={processing ? 'is-processing' : ''}>{processing ? <><span className="typing-dots"><i /><i /><i /></span> Reviewing current evidence…</> : message}</div></div></div><div className="ai-context"><strong>Advisory recommendation</strong><span>Any containment or remediation action requires explicit operator authorization.</span></div></div><div className="ai-footer"><span>Provider availability is returned by the API</span><span>No fabricated confidence score</span></div></div><div className="card form-card"><div className="card-title">Ask about this workspace</div><p>Responses use the current persisted security context and identify fallback mode when no provider is configured.</p><label className="input-label" htmlFor="copilot-question">Question</label><textarea className="field" id="copilot-question" data-testid="input-copilot-question" value={prompt} onChange={(event) => onPrompt(event.target.value)} placeholder="Why was this session blocked?" style={{ width: '100%', minHeight: 94, paddingTop: 10, resize: 'vertical' }} /><button className="button button-primary" onClick={onAsk} disabled={processing || !prompt.trim()} data-testid="button-ask-trinetra" style={{ width: '100%', marginTop: 12 }}>{processing ? <><LoaderCircle className="spin" /> Processing context…</> : <><Sparkles /> Ask TRINETRA AI</>}</button><div style={{ marginTop: 17, display: 'flex', gap: 7, flexWrap: 'wrap' }}>{['Explain highest risk', 'What should I contain?', 'Summarize active incidents'].map((promptText) => <button className="button button-quiet" key={promptText} onClick={() => onPrompt(promptText)} disabled={processing}>{promptText}</button>)}</div></div></div>;
}

function ThreatIntelPage() {
  const [ip, setIp] = useState('');
  const [result, setResult] = useState<{ configured: boolean; provider?: string; data?: Record<string, unknown> | null; message?: string } | null>(null);
  const [error, setError] = useState('');
  const lookup = async () => {
    setError('');
    try {
      setResult(await apiRequest(`/api/admin/threat-intelligence/ip?ip=${encodeURIComponent(ip.trim())}`));
    } catch (lookupError) {
      setError(lookupError instanceof Error ? lookupError.message : 'Lookup failed.');
    }
  };
  return <div className="card"><CardHeader title="Threat intelligence" caption="Live provider lookup; no reputation is inferred locally." /><div className="toolbar"><input className="field search-field" data-testid="input-intel-search" placeholder="IPv4 or IPv6 address" value={ip} onChange={(event) => setIp(event.target.value)} /><button className="button button-primary" onClick={lookup} disabled={!ip.trim()}>Lookup <ExternalLink /></button></div>{error && <div className="auth-notice error">{error}</div>}{result && <div style={{ padding: 18 }}><Pill label={result.configured ? `${result.provider ?? 'Provider'} response` : 'Not configured'} tone={result.configured ? 'mint' : 'amber'} /><pre style={{ whiteSpace: 'pre-wrap', fontSize: 11, marginTop: 14 }}>{JSON.stringify(result.configured ? result.data : { message: result.message }, null, 2)}</pre></div>}{!result && !error && <EmptyState icon={Globe2} title="No lookup performed" detail="Enter an IP address to query the configured provider." />}</div>;
}

function VulnerabilityPage() {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<unknown>(null);
  const [error, setError] = useState('');
  const scan = async () => {
    setError('');
    try {
      const parameter = query.trim().toUpperCase().startsWith('CVE-') ? `cveId=${encodeURIComponent(query.trim())}` : `keyword=${encodeURIComponent(query.trim())}`;
      setResult(await apiRequest(`/api/admin/vulnerabilities?${parameter}`));
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : 'Vulnerability lookup failed.');
    }
  };
  return <div className="card"><CardHeader title="NVD vulnerability lookup" caption="Results come from the live NVD API; no local CVEs are fabricated." /><div className="toolbar"><input className="field search-field" placeholder="CVE-2024-0727 or package keyword" value={query} onChange={(event) => setQuery(event.target.value)} /><button className="button button-primary" onClick={scan} disabled={!query.trim()}><RefreshCw /> Query NVD</button></div>{error && <div className="auth-notice error">{error}</div>}{result ? <pre style={{ padding: 18, whiteSpace: 'pre-wrap', overflow: 'auto', maxHeight: 520, fontSize: 11 }}>{JSON.stringify(result, null, 2)}</pre> : <EmptyState icon={Bug} title="No vulnerability query" detail="Enter a CVE identifier or keyword to query NVD." />}</div>;
}

function CompliancePage({ controls, onToggle }: { controls: ComplianceControl[]; onToggle: (id: string) => void }) {
  const passed = controls.filter((control) => control.status === 'PASS').length;
  const score = controls.length ? Math.round((passed / controls.length) * 100) : 0;
  return <div className="section-grid" style={{ marginTop: 0 }}>
    <div className="card">
      <CardHeader title="Evidence-backed controls" caption="Statuses reflect stored evidence, not certification claims." action={<Pill label="No certification asserted" tone="blue" />} />
      <div className="control-list">{controls.map((control) => <div className="control-row" key={control.controlId}><div><div className="control-name">{control.title}</div><div className="control-category">{control.category} · {control.status}</div></div><button className={`toggle ${control.status === 'PASS' ? 'on' : ''}`} onClick={() => onToggle(control.controlId)} data-testid={`toggle-control-${control.controlId}`} aria-label={`Update ${control.title}`}><span /></button></div>)}</div>
      {!controls.length && <EmptyState icon={ClipboardCheck} title="No controls loaded" detail="Controls will appear when the server initializes the compliance inventory." />}
    </div>
    <div className="card" style={{ padding: 23, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 280 }}><div className="score-ring" style={{ width: 142, height: 142, ['--score' as string]: `${score}%` }}><strong style={{ fontSize: 32 }}>{score}<small style={{ fontSize: 13 }}>%</small></strong></div><div className="card-title" style={{ marginTop: 18 }}>Recorded control status</div><div style={{ marginTop: 6, color: 'hsl(var(--muted-foreground))', fontSize: 11, textAlign: 'center' }}>{controls.length ? `${controls.length - passed} controls are not marked PASS.` : 'No evidence loaded.'}</div></div>
  </div>;
}

function ForensicsPage() {
  const [query, setQuery] = useState('');
  const [logs, setLogs] = useState<ForensicLog[]>([]);
  useEffect(() => { void apiRequest<Array<{ eventType: string; userId: number | null; ip: string | null; device: string; timestamp: string; accessDecision: string; riskLevel: string; riskScore: number }>>('/api/admin/forensics').then((rows) => setLogs(rows.map((row) => ({ eventType: row.eventType, actor: row.userId ? String(row.userId) : 'unknown', ip: row.ip ?? '—', device: row.device, timestamp: row.timestamp, outcome: `${row.accessDecision} · ${row.riskLevel} · ${row.riskScore}` })))).catch(() => setLogs([])); }, []);
  const filtered = logs.filter((item) => `${item.eventType} ${item.actor} ${item.ip} ${item.device} ${item.outcome}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="card"><div className="toolbar"><div className="search-wrap"><Search /><input className="field search-field" data-testid="input-forensics-search" placeholder="Search persisted event, user, IP, device" value={query} onChange={(event) => setQuery(event.target.value)} /></div><Pill label="Persisted risk records" tone="purple" /><span className="mono" style={{ color: 'hsl(var(--muted-foreground))', fontSize: 10, marginLeft: 'auto' }}>{filtered.length} events</span></div>{filtered.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Event</th><th>User</th><th>Source</th><th>Device</th><th>Timestamp</th><th>Outcome</th></tr></thead><tbody>{filtered.map((item, index) => <tr key={`${item.eventType}-${index}`}><td className="table-primary">{item.eventType}</td><td>{item.actor}</td><td className="mono">{item.ip}</td><td>{item.device}</td><td className="mono">{item.timestamp}</td><td><Pill label={item.outcome} /></td></tr>)}</tbody></table></div> : <EmptyState icon={SearchCode} title="No persisted forensic events match" detail="The server returned no risk evaluations for this search." />}</div>;
}

function BlockchainPage({ blocks, onVerify, auditStatus }: { blocks: AuditBlock[]; onVerify: () => void; auditStatus: 'UNKNOWN' | 'VERIFIED' | 'FAILED' }) {
  const statusLabel = auditStatus === 'VERIFIED' ? 'INTEGRITY VERIFIED' : auditStatus === 'FAILED' ? 'INTEGRITY FAILED' : 'NOT VERIFIED';
  return <div><div className="card" style={{ marginBottom: 14 }}><CardHeader title="Integrity chain" caption="Every security event is linked to the previous block" action={<button className="button button-primary" onClick={onVerify} data-testid="button-verify-integrity"><ShieldCheck /> Verify integrity</button>} /><div style={{ padding: '0 18px 17px', display: 'flex', alignItems: 'center', gap: 11, color: auditStatus === 'FAILED' ? 'hsl(0 65% 45%)' : 'hsl(169 42% 36%)', fontSize: 11 }}><CircleCheck style={{ width: 16 }} /><span>{statusLabel}</span><span className="mono" style={{ color: 'hsl(var(--muted-foreground))', marginLeft: 'auto', fontSize: 10 }}>SHA-256 · {blocks.length} visible blocks</span></div></div><div className="card"><CardHeader title="Audit blocks" caption="Recent immutable activity" action={<Pill label="Tamper evident" tone="mint" />} />{blocks.length ? blocks.map((block) => <div className="audit-block" key={block.index}><div className="block-index">{block.index}</div><div className="hash"><strong>{block.event}</strong>{block.actor} · {block.timestamp}<div style={{ marginTop: 5 }}>prev {block.previousHash} → hash {block.hash}</div></div><Pill label={block.verified ? 'Verified' : 'Pending'} /></div>) : <EmptyState icon={Blocks} title="No audit blocks loaded" detail="The server has not returned any audit-chain records." />}</div></div>;
}

export default App;
