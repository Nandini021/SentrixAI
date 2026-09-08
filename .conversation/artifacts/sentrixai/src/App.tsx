import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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

const queryClient = new QueryClient();

type Severity = 'Critical' | 'High' | 'Medium' | 'Low';
type AlertStatus = 'New' | 'Acknowledged' | 'Escalated' | 'Resolved';
type IncidentStatus = 'Open' | 'Investigating' | 'Resolved';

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
type ComplianceControl = { id: string; label: string; category: string; enabled: boolean };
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
  overallRisk: 24,
  trustScore: 87,
  deviceSignals: 1,
  ipSignals: 0,
  timeSignals: 1,
  blocked: false,
};
const initialAlerts: Alert[] = [
  {
    id: 'ALT-2408',
    title: 'Impossible travel detected',
    severity: 'High',
    source: 'Identity graph',
    user: 'm.haddad',
    ip: '185.22.14.7',
    time: '8 min ago',
    status: 'New',
    explanation: 'A privileged login arrived 18 minutes after a session from Singapore. Device posture is unfamiliar.',
  },
  {
    id: 'ALT-2407',
    title: 'Unsigned PowerShell spawned',
    severity: 'Medium',
    source: 'Endpoint sensor',
    user: 'svc-build',
    ip: '10.24.8.19',
    time: '31 min ago',
    status: 'Acknowledged',
    explanation: 'The process tree diverges from the build runner baseline and writes to a sensitive temp path.',
  },
  {
    id: 'ALT-2404',
    title: 'MFA fatigue pattern',
    severity: 'High',
    source: 'Access policy',
    user: 'r.chen',
    ip: '91.203.44.18',
    time: '1 hr ago',
    status: 'Escalated',
    explanation: 'Seven denied prompts preceded a successful sign-in from an unmanaged browser.',
  },
];
const initialIncidents: Incident[] = [
  {
    id: 'INC-1092',
    title: 'Suspicious privileged session',
    severity: 'High',
    status: 'Investigating',
    assignee: 'N. Patel',
    createdAt: 'Today, 09:42',
    explanation: 'Related alerts suggest a stolen session token with a valid device certificate.',
  },
  {
    id: 'INC-1090',
    title: 'Build runner drift',
    severity: 'Medium',
    status: 'Open',
    assignee: 'Unassigned',
    createdAt: 'Today, 08:18',
    explanation: 'Runner behavior changed after a dependency update; no confirmed impact yet.',
  },
  {
    id: 'INC-1086',
    title: 'Expired endpoint certificate',
    severity: 'Low',
    status: 'Resolved',
    assignee: 'M. Haddad',
    createdAt: 'Yesterday, 16:04',
    explanation: 'Certificate renewed and device policy re-evaluated successfully.',
  },
];
const initialControls: ComplianceControl[] = [
  { id: 'ctl-1', label: 'MFA enforced for privileged access', category: 'Identity', enabled: true },
  { id: 'ctl-2', label: 'Endpoint posture checked at session start', category: 'Device trust', enabled: true },
  { id: 'ctl-3', label: 'Sensitive actions require step-up trust', category: 'Access policy', enabled: true },
  { id: 'ctl-4', label: 'Audit events are tamper-evident', category: 'Evidence', enabled: true },
  { id: 'ctl-5', label: 'Third-party access reviewed monthly', category: 'Governance', enabled: false },
];
const initialBlocks: AuditBlock[] = [
  { index: 8421, event: 'Policy evaluation completed', actor: 'policy-engine', timestamp: '2 min ago', previousHash: 'a91c…e04d', hash: 'b0a5…7f31', verified: true },
  { index: 8420, event: 'Alert ALT-2408 created', actor: 'trinetra-detector', timestamp: '8 min ago', previousHash: 'c18e…92aa', hash: 'a91c…e04d', verified: true },
  { index: 8419, event: 'Device posture refreshed', actor: 'endpoint-gateway', timestamp: '12 min ago', previousHash: 'b7d3…11bc', hash: 'c18e…92aa', verified: true },
];
const intelResults: IntelResult[] = [
  { ip: '185.22.14.7', reputation: 'Malicious', source: 'Sentrix Exchange', lastSeen: '8 min ago' },
  { ip: '91.203.44.18', reputation: 'Suspicious', source: 'GreyNoise', lastSeen: '1 hr ago' },
  { ip: '45.13.91.208', reputation: 'Unknown', source: 'Internal telemetry', lastSeen: '3 hrs ago' },
  { ip: '10.24.8.19', reputation: 'Trusted', source: 'Asset inventory', lastSeen: '31 min ago' },
];
const forensicLogs: ForensicLog[] = [
  { eventType: 'Session denied', actor: 'm.haddad', ip: '185.22.14.7', device: 'Unknown / Chrome', timestamp: '09:42:12', outcome: 'Blocked' },
  { eventType: 'Token minted', actor: 'r.chen', ip: '91.203.44.18', device: 'Windows 11 / Edge', timestamp: '09:38:04', outcome: 'Allowed' },
  { eventType: 'Process started', actor: 'svc-build', ip: '10.24.8.19', device: 'runner-07', timestamp: '09:19:41', outcome: 'Observed' },
  { eventType: 'Policy changed', actor: 'n.patel', ip: '10.18.2.4', device: 'MacBook Pro / Safari', timestamp: '08:56:28', outcome: 'Allowed' },
];
const chartData = [
  { time: '00:00', risk: 16, detections: 3 },
  { time: '04:00', risk: 19, detections: 4 },
  { time: '08:00', risk: 27, detections: 9 },
  { time: '12:00', risk: 24, detections: 6 },
  { time: '16:00', risk: 32, detections: 11 },
  { time: '20:00', risk: 24, detections: 7 },
];

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Demo mode remains usable if storage is unavailable.
  }
}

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
  const [authenticated, setAuthenticated] = useState(() => localStorage.getItem('sentrix-auth') !== 'signed-out');
  useEffect(() => {
    const timer = window.setTimeout(() => setBooted(true), 900);
    return () => window.clearTimeout(timer);
  }, []);
  if (!booted) return <Splash />;
  if (!authenticated) return <SignIn onSignIn={(remember) => { localStorage.setItem('sentrix-auth', 'signed-in'); localStorage.setItem('sentrix-remember', String(remember)); setAuthenticated(true); }} />;
  return <Workspace onSignOut={() => { localStorage.setItem('sentrix-auth', 'signed-out'); setAuthenticated(false); }} />;
}

function Splash() {
  const checks = ['Zero Trust Engine', 'Threat Detection Engine', 'Blockchain Audit'];
  return <div className="splash">
    <div className="splash-inner">
      <div className="splash-orbit"><div className="brand-mark" /></div>
      <div className="splash-wordmark">SENTRIXAI</div>
      <div className="splash-tagline">AI-Powered Zero Trust Cybersecurity</div>
      <div className="splash-status">Initializing Secure Environment…</div>
      <div className="splash-checks">{checks.map((check, index) => <div className="splash-check" key={check} style={{ animationDelay: `${index * 160 + 120}ms` }}><span className="splash-check-dot"><Check /></span><span>{check}</span><span className="splash-check-state">READY</span></div>)}</div>
      <div className="splash-secured"><CircleCheck /> SYSTEM SECURED</div>
      <div className="splash-line" />
    </div>
  </div>;
}

function SignIn({ onSignIn }: { onSignIn: (remember: boolean) => void }) {
  const [email, setEmail] = useState('n.patel@sentrix.local');
  const [password, setPassword] = useState('sentrix-demo');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const submit = () => {
    if (!email.trim() || !password.trim()) {
      setNotice({ tone: 'error', text: 'Enter an operator email and access key to continue.' });
      return;
    }
    setNotice({ tone: 'info', text: 'Verifying local workspace access…' });
    setLoading(true);
    window.setTimeout(() => onSignIn(remember), 520);
  };
  return (
    <div className="login-screen">
      <section className="login-panel">
        <div className="login-brand"><div className="brand-mark" style={{ background: 'hsl(224 54% 30%)' }} /><div><div className="brand-name" style={{ color: 'hsl(224 45% 17%)', fontSize: 19 }}>TRINETRA AI</div><div className="brand-subtitle">SentrixAI Security Intelligence</div></div></div>
        <div style={{ marginTop: 62 }}>
          <div className="eyebrow">Security desk / operator access</div>
          <h1 style={{ font: "700 34px/1.05 'Space Grotesk'", letterSpacing: '-.055em', margin: '12px 0 0' }}>A calmer view of<br />what is at risk.</h1>
          <p style={{ color: 'hsl(var(--muted-foreground))', fontSize: 12, lineHeight: 1.8, maxWidth: 350, marginTop: 15 }}>Sign in to review zero-trust decisions, understand active signals, and keep your response trail intact.</p>
          <label className="input-label" htmlFor="operator-email">Operator email</label>
          <input className="field" id="operator-email" data-testid="input-operator-email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" style={{ width: '100%' }} />
          <label className="input-label" htmlFor="operator-password">Access key</label>
          <div className="password-field"><input className="field" id="operator-password" data-testid="input-operator-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" style={{ width: '100%', paddingRight: 40 }} /><button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide access key' : 'Show access key'} data-testid="button-toggle-password">{showPassword ? <EyeOff /> : <Eye />}</button></div>
          <div className="login-options"><label className="check-label"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} data-testid="checkbox-remember-me" /><span>Remember this device</span></label><button className="text-button" type="button" data-testid="button-forgot-password" onClick={() => setNotice({ tone: 'info', text: 'Password recovery is not available in this local demo. No email was sent.' })}>Forgot access key?</button></div>
          {notice && <div className={`auth-notice ${notice.tone}`} role="status">{notice.tone === 'error' ? <CircleAlert /> : <CircleCheck />}<span>{notice.text}</span></div>}
          <button className="button button-primary" data-testid="button-sign-in" onClick={submit} disabled={loading} style={{ width: '100%', marginTop: 20 }}>{loading ? <><LoaderCircle className="spin" /> Checking local access…</> : <>Enter command center <ArrowUpRight /></>}</button>
          <div className="login-create">Need an operator account? <button className="text-button" type="button" data-testid="button-create-account" onClick={() => setNotice({ tone: 'info', text: 'Account creation is not available in this local demo. No account was created.' })}>Request setup</button></div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 14, color: 'hsl(var(--muted-foreground))', fontSize: 10 }}><CircleCheck style={{ width: 14, color: 'hsl(169 42% 36%)' }} /> Local workspace boundary · no backend access</div>
        </div>
      </section>
      <section className="login-visual">
        <div className="login-visual-content">
          <div className="eyebrow" style={{ color: 'hsl(171 43% 74%)' }}>Trust is a running state</div>
          <h2>Signals, context,<br />decisions — together.</h2>
          <p>SentrixAI gives the team one composed operational surface for identity risk, machine learning detections, response, and evidence.</p>
           <div className="feature-list">
             {['Policy-aware zero-trust posture', 'TRINETRA AI explanations for every signal', 'Tamper-evident response history'].map((item) => <div className="feature-item" key={item}><Check />{item}</div>)}
          </div>
        </div>
      </section>
    </div>
  );
}

function Workspace({ onSignOut }: { onSignOut: () => void }) {
  const [location] = useLocation();
  const [mobileNav, setMobileNav] = useState(false);
  const [risk, setRisk] = useState<RiskSnapshot>(() => loadLocal('sentrix-risk', initialRisk));
  const [alerts, setAlerts] = useState<Alert[]>(() => loadLocal('sentrix-alerts', initialAlerts));
  const [incidents, setIncidents] = useState<Incident[]>(() => loadLocal('sentrix-incidents', initialIncidents));
  const [controls, setControls] = useState<ComplianceControl[]>(() => loadLocal('sentrix-controls', initialControls));
  const [blocks, setBlocks] = useState<AuditBlock[]>(() => loadLocal('sentrix-blocks', initialBlocks));
  const [pipelineStage, setPipelineStage] = useState(-1);
  const [aiMessage, setAiMessage] = useState('No active attack simulation. TRINETRA AI is watching the trust graph and will explain the next meaningful change.');
  const [toast, setToast] = useState('');
  const [copilotPrompt, setCopilotPrompt] = useState('');
  const [aiProcessing, setAiProcessing] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const attackApplied = useRef(false);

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

  useEffect(() => { saveLocal('sentrix-risk', risk); }, [risk]);
  useEffect(() => { saveLocal('sentrix-alerts', alerts); }, [alerts]);
  useEffect(() => { saveLocal('sentrix-incidents', incidents); }, [incidents]);
  useEffect(() => { saveLocal('sentrix-controls', controls); }, [controls]);
  useEffect(() => { saveLocal('sentrix-blocks', blocks); }, [blocks]);
  useEffect(() => {
    if (pipelineStage < 0 || pipelineStage >= 5) return;
    const timer = window.setTimeout(() => setPipelineStage((stage) => Math.min(stage + 1, 5)), 820);
    return () => window.clearTimeout(timer);
  }, [pipelineStage]);
  useEffect(() => {
    if (pipelineStage !== 5 || attackApplied.current) return;
    attackApplied.current = true;
    const newAlert: Alert = {
      id: `ALT-${2410 + alerts.length}`,
      title: 'Coordinated access anomaly',
      severity: 'Critical',
      source: 'TRINETRA AI correlation',
      user: 'j.wilson',
      ip: '185.22.14.7',
      time: 'just now',
      status: 'New',
      explanation: 'A valid identity, unfamiliar device, and hostile IP converged within one privileged session.',
    };
    setRisk({ overallRisk: 78, trustScore: 42, deviceSignals: 3, ipSignals: 2, timeSignals: 2, blocked: true });
    setAlerts((current) => [newAlert, ...current]);
    setIncidents((current) => [{ id: 'INC-1094', title: 'Coordinated privileged access anomaly', severity: 'Critical', status: 'Open', assignee: 'Unassigned', createdAt: 'Just now', explanation: newAlert.explanation }, ...current]);
    setBlocks((current) => [{ index: current[0].index + 1, event: 'Attack simulation blocked', actor: 'response-orchestrator', timestamp: 'just now', previousHash: current[0].hash, hash: 'd72c…48af', verified: true }, ...current]);
    setAiMessage('TRINETRA AI found a high-confidence convergence: the identity was valid, but the device posture and IP reputation were not. Access was blocked before the privileged action completed.');
    setToast('Attack simulation contained. Risk, response, and audit trail updated.');
  }, [pipelineStage, alerts.length, blocks]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const simulateAttack = () => {
    attackApplied.current = false;
    setPipelineStage(0);
    setRisk((current) => ({ ...current, overallRisk: 61, blocked: false }));
    setAiMessage('TRINETRA AI is correlating identity, device, and network signals from the simulated event…');
    setToast('Attack simulation started. Watching the response pipeline.');
  };
  const updateAlertStatus = (id: string, status: AlertStatus) => {
    setAlerts((current) => current.map((alert) => alert.id === id ? { ...alert, status } : alert));
    setToast(`${id} marked ${status.toLowerCase()}.`);
  };
  const updateIncidentStatus = (id: string, status: IncidentStatus) => {
    setIncidents((current) => current.map((incident) => incident.id === id ? { ...incident, status } : incident));
    setToast(`${id} moved to ${status.toLowerCase()}.`);
  };
  const toggleControl = (id: string) => {
    setControls((current) => current.map((control) => control.id === id ? { ...control, enabled: !control.enabled } : control));
    const control = controls.find((item) => item.id === id);
    setToast(`${control?.label ?? 'Control'} ${control?.enabled ? 'disabled' : 'enabled'}.`);
  };
  const verifyIntegrity = () => {
    setBlocks((current) => current.map((block) => ({ ...block, verified: true })));
    setToast('Integrity verified. All visible blocks match their previous hash.');
  };
  const askTrinetra = () => {
    if (!copilotPrompt.trim()) return;
    const question = copilotPrompt.trim();
    setCopilotPrompt('');
    setAiProcessing(true);
    setToast('TRINETRA AI is reviewing the local workspace context.');
    window.setTimeout(() => {
      setAiMessage(`TRINETRA AI read your question against the current graph: “${question}” — the highest-confidence path is to contain the source IP, re-evaluate the session token, and preserve the evidence chain.`);
      setAiProcessing(false);
      setToast('TRINETRA AI completed a contextual review.');
    }, 820);
  };

  return (
    <div className="app-shell">
      <Sidebar activeKey={activeKey} open={mobileNav} onClose={() => setMobileNav(false)} onSignOut={onSignOut} />
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="button button-quiet mobile-menu" data-testid="button-open-navigation" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu /></button><div><div className="breadcrumb"><span>SENTRIXAI</span><ChevronRight /><span>Command center</span><ChevronRight /><strong>{meta.title}</strong></div><div className="topbar-title">{meta.title}</div></div></div>
          <div className="topbar-right"><div className="live-indicator"><span className="live-dot" /> system operational</div><button className="header-icon" aria-label="Search workspace" data-testid="button-header-search" onClick={() => setToast('Workspace search is available from each operational table.')}><Search /></button><button className="header-icon notification-button" aria-label="View notifications" data-testid="button-header-notifications" onClick={() => setToast('No unread notifications in the local workspace.')}><BellRing /><span /></button><div className="profile-wrap"><button className="profile-button" aria-expanded={profileOpen} aria-label="Open profile menu" data-testid="button-profile-menu" onClick={() => setProfileOpen((open) => !open)}><span className="operator-avatar">NP</span><span className="profile-name">Nadia Patel</span><ChevronDown /></button>{profileOpen && <div className="profile-menu"><div className="profile-menu-heading"><UserRound /><div><strong>Nadia Patel</strong><span>Security lead</span></div></div><div className="profile-menu-note">Local demo workspace</div><button className="profile-logout" onClick={onSignOut} data-testid="button-header-sign-out"><LogOut /> Sign out</button></div>}</div></div>
        </header>
        <div className="main-content">
          <div className="page-heading">
            <div><div className="eyebrow">Operational view</div><h1>{meta.title}</h1><p>{meta.description}</p></div>
            {activeKey === 'overview' && <button className="button button-primary" data-testid="button-simulate-attack" onClick={simulateAttack} disabled={pipelineStage >= 0 && pipelineStage < 5}><Activity /> Simulate attack</button>}
          </div>
          {activeKey === 'overview' && <Overview risk={risk} alerts={alerts} incidents={incidents} pipelineStage={pipelineStage} aiMessage={aiMessage} processing={aiProcessing} onSimulate={simulateAttack} />}
          {activeKey === 'zero-trust' && <ZeroTrust risk={risk} />}
          {activeKey === 'threat-detection' && <ThreatDetection risk={risk} pipelineStage={pipelineStage} onSimulate={simulateAttack} />}
          {activeKey === 'alerts' && <AlertsPage alerts={alerts} onStatus={updateAlertStatus} />}
          {activeKey === 'incidents' && <IncidentsPage incidents={incidents} onStatus={updateIncidentStatus} />}
          {activeKey === 'trinetra-ai' && <CopilotPage message={aiMessage} prompt={copilotPrompt} processing={aiProcessing} onPrompt={setCopilotPrompt} onAsk={askTrinetra} />}
          {activeKey === 'threat-intelligence' && <ThreatIntelPage />}
          {activeKey === 'vulnerability-scanner' && <VulnerabilityPage />}
          {activeKey === 'compliance' && <CompliancePage controls={controls} onToggle={toggleControl} />}
          {activeKey === 'digital-forensics' && <ForensicsPage />}
          {activeKey === 'blockchain-audit' && <BlockchainPage blocks={blocks} onVerify={verifyIntegrity} />}
        </div>
      </main>
      {toast && <div className="toast-note" data-testid="status-action-message"><CircleCheck />{toast}</div>}
    </div>
  );
}

function Sidebar({ activeKey, open, onClose, onSignOut }: { activeKey: string; open: boolean; onClose: () => void; onSignOut: () => void }) {
  return <aside className={`sidebar ${open ? 'open' : ''}`}><div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 9px' }}><div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><div className="brand-mark" /><div><div className="brand-name" style={{ fontSize: 17 }}>TRINETRA AI</div><div className="sidebar-brand-subtitle">SentrixAI Security Intelligence</div></div></div><button className="button button-quiet mobile-menu" onClick={onClose} aria-label="Close navigation"><X /></button></div>
    <nav style={{ marginTop: 21 }}>{navGroups.map((group) => <div key={group.label}><div className="sidebar-section-label">{group.label}</div>{group.items.map(({ label, href, icon: Icon }) => <Link href={href} key={label} className={`nav-item ${activeKey === (href === '/' ? 'overview' : href.slice(1)) ? 'active' : ''}`} onClick={onClose} data-testid={`link-nav-${label.toLowerCase().replaceAll(' ', '-')}`}><Icon /><span>{label}</span>{label === 'Alerts' && <span style={{ marginLeft: 'auto', color: 'hsl(171 43% 74%)', font: '10px var(--app-font-mono)' }}>3</span>}</Link>)}</div>)}</nav>
    <div className="sidebar-footer"><div className="eyebrow" style={{ color: 'hsl(225 20% 63%)', margin: '0 9px 8px' }}>Signed in as</div><div className="operator-chip"><div className="operator-avatar">NP</div><div style={{ minWidth: 0, flex: 1 }}><div style={{ color: 'white', fontSize: 11, fontWeight: 700 }}>Nadia Patel</div><div style={{ color: 'hsl(225 20% 63%)', font: '9px var(--app-font-mono)', marginTop: 3 }}>Security lead</div></div><button onClick={onSignOut} aria-label="Sign out" data-testid="button-sign-out" style={{ color: 'hsl(225 20% 63%)', background: 'transparent', border: 0, padding: 3 }}><LogOut style={{ width: 14 }} /></button></div></div>
  </aside>;
}

function Overview({ risk, alerts, incidents, pipelineStage, aiMessage, processing, onSimulate }: { risk: RiskSnapshot; alerts: Alert[]; incidents: Incident[]; pipelineStage: number; aiMessage: string; processing: boolean; onSimulate: () => void }) {
  const activeAlerts = alerts.filter((alert) => alert.status !== 'Resolved').length;
  const signalRows: { label: string; value: number; icon: LucideIcon }[] = [
    { label: 'Device posture', value: risk.deviceSignals, icon: Laptop },
    { label: 'Network reputation', value: risk.ipSignals, icon: Wifi },
    { label: 'Time anomaly', value: risk.timeSignals, icon: Clock3 },
  ];
  return <div>
     <div className="stat-grid">
       <div className="card stat-card risk-card"><div className="stat-card-top"><div className="stat-label">Overall risk</div><div className="stat-icon stat-icon-coral"><ShieldAlert /></div></div><div className="risk-score"><div className="stat-value" data-testid="metric-overall-risk">{risk.overallRisk}</div><small>/ 100</small></div><div className="stat-trend">{risk.blocked ? <><CircleCheck style={{ width: 12 }} /> response contained</> : <><ArrowUpRight style={{ width: 12 }} /> +6 since last review</>}</div></div>
       <div className="card stat-card accent-mint"><div className="stat-card-top"><div className="stat-label">Trust score</div><div className="stat-icon"><ShieldCheck /></div></div><div className="stat-value" data-testid="metric-trust-score">{risk.trustScore}</div><div className="stat-trend good"><CircleCheck style={{ width: 12 }} /> policy coverage</div></div>
       <div className="card stat-card accent-amber"><div className="stat-card-top"><div className="stat-label">Active alerts</div><div className="stat-icon"><BellRing /></div></div><div className="stat-value" data-testid="metric-active-alerts">{activeAlerts}</div><div className="stat-trend"><BellRing style={{ width: 12 }} /> 2 need review</div></div>
       <div className="card stat-card accent-blue"><div className="stat-card-top"><div className="stat-label">Open incidents</div><div className="stat-icon"><Siren /></div></div><div className="stat-value" data-testid="metric-open-incidents">{incidents.filter((item) => item.status !== 'Resolved').length}</div><div className="stat-trend"><Siren style={{ width: 12 }} /> 1 high priority</div></div>
    </div>
    {pipelineStage >= 0 && <div className="card" style={{ marginTop: 14 }}><CardHeader title="Response pipeline" caption={pipelineStage >= 5 ? 'Simulation complete — evidence preserved' : 'Live simulation in progress'} action={pipelineStage >= 5 ? <Pill label="Contained" tone="mint" /> : <Pill label="Processing" tone="purple" />} /><div className="pipeline"><div className="pipeline-line">{['Signal received', 'Classified', 'Explained', 'Access blocked', 'Audit sealed'].map((step, index) => <div className={`pipeline-step ${pipelineStage > index ? 'done' : pipelineStage === index ? 'current' : ''}`} key={step}><div className="pipeline-dot">{pipelineStage > index ? <Check style={{ width: 14 }} /> : index + 1}</div><span>{step}</span></div>)}</div></div></div>}
    <div className="grid-main">
      <div className="card"><CardHeader title="Risk movement" caption="Last 24 hours / normalized score" action={<span className="eyebrow">live window</span>} /><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="risk-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="hsl(220 65% 57%)" stopOpacity=".24" /><stop offset="100%" stopColor="hsl(220 65% 57%)" stopOpacity=".02" /></linearGradient></defs><CartesianGrid stroke="hsl(226 28% 90%)" vertical={false} /><XAxis dataKey="time" tick={{ fontSize: 9, fill: 'hsl(222 18% 48%)' }} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: 'hsl(222 18% 48%)' }} axisLine={false} tickLine={false} width={28} /><Tooltip contentStyle={{ border: '1px solid hsl(226 28% 88%)', borderRadius: 8, fontSize: 10, boxShadow: 'none' }} /><Area type="monotone" dataKey="risk" stroke="hsl(220 65% 57%)" strokeWidth={2} fill="url(#risk-fill)" /></AreaChart></ResponsiveContainer></div></div>
       <div className="card ai-card"><CardHeader title="TRINETRA AI perspective" caption="Security intelligence / current context" action={<div className="ai-avatar"><BrainCircuit /><span /></div>} /><div className="ai-state"><span className="ai-online-dot" /> {processing ? 'Processing local context' : 'Online · monitoring trust graph'}<span className="ai-time">09:44 UTC</span></div><div className={`ai-copy ${processing ? 'is-processing' : ''}`} data-testid="text-trinetra-explanation">{processing ? <><span className="typing-dots"><i /><i /><i /></span> TRINETRA AI is examining the current evidence chain…</> : aiMessage}</div><div className="ai-context"><strong>Recommended action</strong><span>Contain the source IP, re-evaluate the session token, preserve the evidence chain.</span></div><div className="ai-footer"><span>Local workspace fallback · confidence 94.2%</span><Link href="/trinetra-ai" style={{ color: 'hsl(263 42% 45%)', textDecoration: 'none', fontWeight: 700 }}>Open copilot <ChevronRight style={{ width: 13, verticalAlign: 'middle' }} /></Link></div></div>
    </div>
    <div className="section-grid">
      <div className="card"><CardHeader title="Priority alerts" caption="Signals requiring a decision" action={<Link href="/alerts" className="button button-quiet" style={{ textDecoration: 'none' }}>View all <ArrowUpRight /></Link>} /><div className="alert-feed">{alerts.slice(0, 3).map((alert) => <div className="feed-row" key={alert.id}><div className="feed-icon"><ShieldAlert /></div><div className="feed-content"><strong>{alert.title}</strong><div className="feed-meta"><Pill label={alert.severity} /><span>{alert.id}</span><span>{alert.time}</span></div></div><ChevronRight style={{ width: 14, color: 'hsl(222 18% 48%)' }} /></div>)}</div></div>
      <div className="card"><CardHeader title="Trust signals" caption="Inputs shaping the current score" /><div style={{ padding: '0 18px 17px' }}>{signalRows.map(({ label, value, icon: Icon }) => <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 0', borderTop: '1px solid hsl(226 28% 92%)' }} key={label}><div style={{ width: 27, height: 27, display: 'grid', placeItems: 'center', borderRadius: 7, background: value > 1 ? 'hsl(35 82% 61% / .16)' : 'hsl(169 44% 57% / .15)', color: value > 1 ? 'hsl(32 69% 34%)' : 'hsl(169 42% 36%)' }}><Icon style={{ width: 14 }} /></div><div style={{ flex: 1, fontSize: 11, fontWeight: 700 }}>{label}</div><div className="mono" style={{ fontSize: 11 }}>{value} signal{value === 1 ? '' : 's'}</div></div>)}</div></div>
    </div>
    <div style={{ marginTop: 14, color: 'hsl(var(--muted-foreground))', fontSize: 10, display: 'flex', alignItems: 'center', gap: 7 }}><CircleDot style={{ width: 13, color: 'hsl(169 42% 36%)' }} /> Last policy evaluation 09:44:08 UTC <button onClick={onSimulate} data-testid="button-rerun-simulation" style={{ marginLeft: 'auto', border: 0, background: 'transparent', color: 'hsl(220 52% 38%)', fontSize: 10, fontWeight: 700 }}>Run simulation again</button></div>
  </div>;
}

function ZeroTrust({ risk }: { risk: RiskSnapshot }) {
  const rows = [['m.haddad', 'Privileged admin', '185.22.14.7', 'Unknown', 'Blocked'], ['r.chen', 'Finance analyst', '91.203.44.18', 'Managed', 'Step-up'], ['svc-build', 'Service identity', '10.24.8.19', 'Trusted', 'Allowed'], ['n.patel', 'Security lead', '10.18.2.4', 'Managed', 'Allowed']];
  return <div><div className="section-grid" style={{ marginTop: 0 }}><div className="card" style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 22 }}><div className="score-ring" style={{ ['--score' as string]: `${risk.trustScore}%` }}><strong>{risk.trustScore}</strong></div><div><div className="eyebrow">Current trust posture</div><h2 style={{ font: "700 21px 'Space Grotesk'", margin: '7px 0' }}>Continuously evaluated</h2><p style={{ margin: 0, color: 'hsl(var(--muted-foreground))', fontSize: 11, lineHeight: 1.6 }}>Identity, device, network, and time signals are evaluated at every meaningful action.</p></div></div><div className="card"><CardHeader title="Policy checks" caption="Live evaluation coverage" /><div style={{ padding: '0 18px 15px' }}>{[['Identity verified', '100%'], ['Device posture', '96%'], ['Network context', '91%']].map(([label, value]) => <div key={label} style={{ marginTop: 10 }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, marginBottom: 5 }}><span>{label}</span><span className="mono">{value}</span></div><div style={{ height: 5, borderRadius: 4, background: 'hsl(218 64% 94%)' }}><div style={{ height: '100%', width: value, borderRadius: 4, background: 'hsl(169 44% 57%)' }} /></div></div>)}</div></div></div><div className="card" style={{ marginTop: 14 }}><CardHeader title="Recent trust decisions" caption="Why access was allowed, challenged, or blocked" action={<Pill label="Policy engine healthy" tone="mint" />} /><div className="table-wrap"><table className="table"><thead><tr><th>Identity</th><th>Role</th><th>Source IP</th><th>Device posture</th><th>Decision</th></tr></thead><tbody>{rows.map((row) => <tr key={row[0]}><td className="table-primary">{row[0]}</td><td>{row[1]}</td><td className="mono">{row[2]}</td><td><Pill label={row[3]} /></td><td><Pill label={row[4]} /></td></tr>)}</tbody></table></div></div></div>;
}

function ThreatDetection({ risk, pipelineStage, onSimulate }: { risk: RiskSnapshot; pipelineStage: number; onSimulate: () => void }) {
  return <div><div className="stat-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}><div className="card stat-card"><div className="stat-label">Detections today</div><div className="stat-value">47</div><div className="stat-trend good"><ArrowUpRight style={{ width: 12 }} /> 12% vs baseline</div></div><div className="card stat-card"><div className="stat-label">High confidence</div><div className="stat-value">18</div><div className="stat-trend"><CircleCheck style={{ width: 12 }} /> 93.4% precision</div></div><div className="card stat-card"><div className="stat-label">Mean triage</div><div className="stat-value">6m</div><div className="stat-trend good"><Clock3 style={{ width: 12 }} /> down 2m</div></div><div className="card stat-card"><div className="stat-label">Blocked sessions</div><div className="stat-value">{risk.blocked ? 14 : 13}</div><div className="stat-trend"><ShieldCheck style={{ width: 12 }} /> policy action</div></div></div><div className="grid-main"><div className="card"><CardHeader title="Detection volume" caption="Model classifications by four-hour window" /><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData}><CartesianGrid stroke="hsl(226 28% 90%)" vertical={false} /><XAxis dataKey="time" tick={{ fontSize: 9 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 9 }} axisLine={false} tickLine={false} width={23} /><Tooltip contentStyle={{ border: '1px solid hsl(226 28% 88%)', borderRadius: 8, fontSize: 10 }} /><Bar dataKey="detections" fill="hsl(263 56% 65%)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></div><div className="card"><CardHeader title="Detection layers" caption="Signals contributing to classification" /><div className="control-list">{[['Identity graph', 'Cross-session correlation', '92%'], ['Behavior model', 'User and entity baseline', '87%'], ['Network context', 'IP and route reputation', '78%'], ['Endpoint model', 'Process and posture', '74%']].map(([name, desc, score]) => <div className="control-row" key={name}><div><div className="control-name">{name}</div><div className="control-category">{desc}</div></div><span className="mono" style={{ fontSize: 11 }}>{score}</span></div>)}</div></div></div><div className="card" style={{ marginTop: 14 }}><CardHeader title="Controlled simulation" caption="Exercise the complete detection-to-audit path" action={<button className="button button-primary" onClick={onSimulate} disabled={pipelineStage >= 0 && pipelineStage < 5} data-testid="button-detection-simulate"><Activity /> Simulate attack</button>} /><div style={{ padding: '0 18px 17px', fontSize: 11, color: 'hsl(var(--muted-foreground))', lineHeight: 1.6 }}>The local demo raises a coordinated identity anomaly, asks TRINETRA AI to explain it, blocks the session, and writes a verifiable event to the audit chain.</div></div></div>;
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

function CopilotPage({ message, prompt, processing, onPrompt, onAsk }: { message: string; prompt: string; processing: boolean; onPrompt: (value: string) => void; onAsk: () => void }) {
  return <div className="section-grid" style={{ marginTop: 0 }}><div className="card ai-card"><CardHeader title="TRINETRA AI / live reasoning" caption="Grounded in local workspace telemetry" action={<Pill label={processing ? 'Processing' : 'Online'} tone={processing ? 'purple' : 'mint'} />} /><div className="ai-copy" style={{ minHeight: 175 }}><div className="copilot-message"><div className="ai-avatar large"><BrainCircuit /><span /></div><div><div className="copilot-meta"><strong>TRINETRA AI</strong><span>09:44 UTC</span></div><div className={processing ? 'is-processing' : ''}>{processing ? <><span className="typing-dots"><i /><i /><i /></span> Reviewing current evidence…</> : message}</div></div></div><div className="ai-context"><strong>Recommended next step</strong><span>Contain the source IP, re-evaluate the session token, then preserve the endpoint timeline before remediation.</span></div></div><div className="ai-footer"><span>Local workspace fallback · reasoning profile 3.4</span><span>Confidence 94.2%</span></div></div><div className="card form-card"><div className="card-title">Ask about this workspace</div><p>Ask for a concise explanation, impact assessment, or next action. Responses use the signals visible in this local demo workspace.</p><label className="input-label" htmlFor="copilot-question">Question</label><textarea className="field" id="copilot-question" data-testid="input-copilot-question" value={prompt} onChange={(event) => onPrompt(event.target.value)} placeholder="Why was this session blocked?" style={{ width: '100%', minHeight: 94, paddingTop: 10, resize: 'vertical' }} /><button className="button button-primary" onClick={onAsk} disabled={processing || !prompt.trim()} data-testid="button-ask-trinetra" style={{ width: '100%', marginTop: 12 }}>{processing ? <><LoaderCircle className="spin" /> Processing context…</> : <><Sparkles /> Ask TRINETRA AI</>}</button><div style={{ marginTop: 17, display: 'flex', gap: 7, flexWrap: 'wrap' }}>{['Explain highest risk', 'What should I contain?', 'Summarize active incidents'].map((promptText) => <button className="button button-quiet" key={promptText} onClick={() => onPrompt(promptText)} disabled={processing}>{promptText}</button>)}</div></div></div>;
}

function ThreatIntelPage() {
  const [query, setQuery] = useState('');
  const [selectedIp, setSelectedIp] = useState('');
  const filtered = intelResults.filter((item) => `${item.ip} ${item.reputation} ${item.source}`.toLowerCase().includes(query.toLowerCase()));
  const selected = intelResults.find((item) => item.ip === selectedIp);
  return <div className="card"><div className="toolbar"><div className="search-wrap"><Search /><input className="field search-field" data-testid="input-intel-search" placeholder="Search IP or reputation" value={query} onChange={(event) => setQuery(event.target.value)} /></div><Pill label="Feed synced 2 min ago" tone="mint" /></div>{filtered.length ? <div className="table-wrap"><table className="table"><thead><tr><th>IP address</th><th>Reputation</th><th>Source</th><th>Last seen</th><th>Action</th></tr></thead><tbody>{filtered.map((item) => <tr key={item.ip}><td className="table-primary mono">{item.ip}</td><td><Pill label={item.reputation} /></td><td>{item.source}</td><td className="mono">{item.lastSeen}</td><td><button className="button button-quiet" onClick={() => setSelectedIp(item.ip)} data-testid={`button-intel-detail-${item.ip}`}>{selectedIp === item.ip ? 'Context open' : 'View context'} <ExternalLink /></button></td></tr>)}</tbody></table></div> : <EmptyState icon={Globe2} title="No intelligence matches" detail="Search by an IP address, reputation, or source." />}{selected && <div style={{ margin: '0 17px 17px', padding: 13, borderRadius: 8, background: 'hsl(218 64% 94% / .65)', fontSize: 11, lineHeight: 1.6 }}><strong>{selected.ip} context</strong><div style={{ color: 'hsl(var(--muted-foreground))', marginTop: 4 }}>{selected.reputation} reputation from {selected.source}; most recent sighting {selected.lastSeen}. This demo result is ready for a backend enrichment hook.</div></div>}</div>;
}

function VulnerabilityPage() {
  const [scanned, setScanned] = useState(false);
  const rows = [['openssl', '3.0.11', 'CVE-2024-0727', 'High', '7.5'], ['lodash', '4.17.20', 'CVE-2021-23337', 'High', '7.2'], ['curl', '8.4.0', 'CVE-2023-38545', 'Critical', '9.8'], ['zlib', '1.2.13', 'CVE-2023-45853', 'Medium', '6.5']];
  return <div className="card"><CardHeader title="Exposure inventory" caption="Latest package scan / 412 dependencies" action={<button className="button button-quiet" onClick={() => setScanned(true)} data-testid="button-run-vulnerability-scan"><RefreshCw /> {scanned ? 'Scan complete' : 'Run scan'}</button>} /><div className="table-wrap"><table className="table"><thead><tr><th>Package</th><th>Version</th><th>CVE</th><th>Severity</th><th>CVSS</th><th>Reachability</th></tr></thead><tbody>{rows.map((row) => <tr key={row[2]}><td className="table-primary">{row[0]}</td><td className="mono">{row[1]}</td><td className="mono">{row[2]}</td><td><Pill label={row[3]} /></td><td className="mono">{row[4]}</td><td><Pill label={row[3] === 'Critical' ? 'Externally reachable' : 'Internal only'} /></td></tr>)}</tbody></table></div><div style={{ padding: 17, borderTop: '1px solid hsl(226 28% 92%)', color: scanned ? 'hsl(169 42% 36%)' : 'hsl(var(--muted-foreground))', fontSize: 10 }}>{scanned ? 'Scan completed just now. No new packages entered the exposure inventory.' : 'Prioritization combines CVSS, asset reachability, and evidence from the identity graph.'}</div></div>;
}

function CompliancePage({ controls, onToggle }: { controls: ComplianceControl[]; onToggle: (id: string) => void }) {
  const score = Math.round((controls.filter((control) => control.enabled).length / controls.length) * 100);
  return <div className="section-grid" style={{ marginTop: 0 }}><div className="card"><CardHeader title="Control coverage" caption="Toggle controls to model posture changes" action={<Pill label="SOC 2 / ISO 27001" tone="blue" />} /><div className="control-list">{controls.map((control) => <div className="control-row" key={control.id}><div><div className="control-name">{control.label}</div><div className="control-category">{control.category} · {control.enabled ? 'covered' : 'attention required'}</div></div><button className={`toggle ${control.enabled ? 'on' : ''}`} onClick={() => onToggle(control.id)} data-testid={`toggle-control-${control.id}`} aria-label={`Toggle ${control.label}`}><span /></button></div>)}</div></div><div className="card" style={{ padding: 23, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 280 }}><div className="score-ring" style={{ width: 142, height: 142, ['--score' as string]: `${score}%` }}><strong style={{ fontSize: 32 }}>{score}<small style={{ fontSize: 13 }}>%</small></strong></div><div className="card-title" style={{ marginTop: 18 }}>Control health</div><div style={{ marginTop: 6, color: 'hsl(var(--muted-foreground))', fontSize: 11, textAlign: 'center' }}>{score === 100 ? 'All tracked controls are covered.' : `${controls.length - controls.filter((control) => control.enabled).length} control needs attention.`}</div></div></div>;
}

function ForensicsPage() {
  const [query, setQuery] = useState('');
  const filtered = forensicLogs.filter((item) => `${item.eventType} ${item.actor} ${item.ip} ${item.device} ${item.outcome}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="card"><div className="toolbar"><div className="search-wrap"><Search /><input className="field search-field" data-testid="input-forensics-search" placeholder="Search event, actor, device" value={query} onChange={(event) => setQuery(event.target.value)} /></div><Pill label="Evidence mode" tone="purple" /><span className="mono" style={{ color: 'hsl(var(--muted-foreground))', fontSize: 10, marginLeft: 'auto' }}>{filtered.length} events</span></div>{filtered.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Event</th><th>Actor</th><th>Source</th><th>Device</th><th>Timestamp</th><th>Outcome</th></tr></thead><tbody>{filtered.map((item, index) => <tr key={`${item.eventType}-${index}`}><td className="table-primary">{item.eventType}</td><td>{item.actor}</td><td className="mono">{item.ip}</td><td>{item.device}</td><td className="mono">{item.timestamp}</td><td><Pill label={item.outcome} /></td></tr>)}</tbody></table></div> : <EmptyState icon={SearchCode} title="No forensic events match" detail="Search across event type, actor, IP, device, or outcome." />}</div>;
}

function BlockchainPage({ blocks, onVerify }: { blocks: AuditBlock[]; onVerify: () => void }) {
  return <div><div className="card" style={{ marginBottom: 14 }}><CardHeader title="Integrity chain" caption="Every security event is linked to the previous block" action={<button className="button button-primary" onClick={onVerify} data-testid="button-verify-integrity"><ShieldCheck /> Verify integrity</button>} /><div style={{ padding: '0 18px 17px', display: 'flex', alignItems: 'center', gap: 11, color: 'hsl(169 42% 36%)', fontSize: 11 }}><CircleCheck style={{ width: 16 }} /><span>Chain healthy</span><span className="mono" style={{ color: 'hsl(var(--muted-foreground))', marginLeft: 'auto', fontSize: 10 }}>SHA-256 · {blocks.length} visible blocks</span></div></div><div className="card"><CardHeader title="Audit blocks" caption="Recent immutable activity" action={<Pill label="Tamper evident" tone="mint" />} />{blocks.map((block) => <div className="audit-block" key={block.index}><div className="block-index">{block.index}</div><div className="hash"><strong>{block.event}</strong>{block.actor} · {block.timestamp}<div style={{ marginTop: 5 }}>prev {block.previousHash} → hash {block.hash}</div></div><Pill label={block.verified ? 'Verified' : 'Pending'} /></div>)}</div></div>;
}

export default App;