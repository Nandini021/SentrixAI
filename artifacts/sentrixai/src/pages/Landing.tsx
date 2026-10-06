import { useState, useEffect } from 'react';
import {
  ArrowRight,
  Shield,
  ShieldCheck,
  ShieldAlert,
  LockKeyhole,
  SearchCode,
  BrainCircuit,
  Blocks,
  FileText,
  UserRound,
  Laptop,
  BellRing,
  Clock3,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Activity,
  Database,
  Fingerprint,
  Eye,
  Menu,
  X,
  Sparkles,
  Cpu,
  Server,
  Play,
  Check,
  Radar,
  Siren,
  FileCheck,
  Lock,
  Layers,
  ChevronRight,
  Wifi,
} from 'lucide-react';

type DemoScenario = 'normal' | 'new-device' | 'failed-login' | 'unauthorized-access' | 'attack';

interface LandingProps {
  onNavigateToSignIn: () => void;
}

export function BrandLogo({ size = 'md', dark = false }: { size?: 'sm' | 'md' | 'lg'; dark?: boolean }) {
  const iconSize = size === 'sm' ? 24 : size === 'lg' ? 38 : 32;
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-xl';
  const subtitleSize = size === 'sm' ? 'text-[7px]' : size === 'lg' ? 'text-[9px]' : 'text-[8px]';

  return (
    <div className="flex items-center gap-2.5 select-none">
      {/* 3D Layered Shield Logo with 'S' Monogram */}
      <div
        className="relative flex items-center justify-center rounded-xl shadow-md transition-transform hover:scale-105"
        style={{
          width: iconSize,
          height: iconSize,
          background: 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 50%, #7C3AED 100%)',
          boxShadow: '0 4px 14px rgba(37, 99, 235, 0.35)',
        }}
      >
        {/* Outer glowing border ring */}
        <div className="absolute inset-0 rounded-xl border border-cyan-400/40" />
        {/* Inner Shield Graphic with S Monogram */}
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-4/5 h-4/5 drop-shadow-sm"
        >
          {/* Shield Outline */}
          <path
            d="M14 2.5L5.5 6.2V12.8C5.5 18.2 9.1 23.2 14 25.5C18.9 23.2 22.5 18.2 22.5 12.8V6.2L14 2.5Z"
            fill="url(#brand-shield-grad)"
            stroke="#67E8F9"
            strokeWidth="1.2"
          />
          {/* Stylized 'S' Monogram */}
          <path
            d="M16.5 9.2C16.1 8.8 15.2 8.4 14.1 8.4C12.4 8.4 11.2 9.4 11.2 10.7C11.2 12.1 12.3 12.7 13.9 13.1L14.4 13.2C16.3 13.7 17.5 14.5 17.5 16.2C17.5 18.1 15.9 19.5 13.8 19.5C12.2 19.5 11.1 18.9 10.5 18.2M11.6 8.8L12.2 8.6M16.2 19.1L15.6 19.3"
            stroke="white"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <defs>
            <linearGradient id="brand-shield-grad" x1="5.5" y1="2.5" x2="22.5" y2="25.5" gradientUnits="userSpaceOnUse">
              <stop stopColor="#1E40AF" />
              <stop offset="0.5" stopColor="#3B82F6" />
              <stop offset="1" stopColor="#7C3AED" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Typography */}
      <div className="flex flex-col">
        <div className={`font-extrabold ${textSize} tracking-tight leading-none font-['Space_Grotesk'] flex items-center`}>
          <span className={dark ? 'text-white' : 'text-slate-900'}>Sentrix</span>
          <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">
            AI
          </span>
        </div>
        <span
          className={`font-mono font-bold tracking-[0.14em] uppercase ${subtitleSize} mt-0.5 ${
            dark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          SECURE TODAY. SMARTER TOMORROW.
        </span>
      </div>
    </div>
  );
}

export function HeroCenterpiece() {
  return (
    <div className="relative w-full max-w-[580px] mx-auto h-[480px] flex items-center justify-center select-none">
      {/* Background radial atmosphere */}
      <div className="absolute inset-0 bg-radial from-blue-500/10 via-purple-500/5 to-transparent blur-2xl pointer-events-none" />

      {/* Base Pedestal SVG & Orbital Rings */}
      <svg
        className="w-full h-full absolute inset-0 pointer-events-none"
        viewBox="0 0 600 500"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="pedestal-glow" cx="300" cy="330" r="220" gradientUnits="userSpaceOnUse">
            <stop stopColor="#38BDF8" stopOpacity="0.28" />
            <stop offset="0.4" stopColor="#6366F1" stopOpacity="0.14" />
            <stop offset="1" stopColor="#4F46E5" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ring-grad-1" x1="120" y1="330" x2="480" y2="330" gradientUnits="userSpaceOnUse">
            <stop stopColor="#06B6D4" stopOpacity="0.6" />
            <stop offset="0.5" stopColor="#6366F1" stopOpacity="0.8" />
            <stop offset="1" stopColor="#A855F7" stopOpacity="0.6" />
          </linearGradient>
          <linearGradient id="beam-grad" x1="300" y1="200" x2="300" y2="340" gradientUnits="userSpaceOnUse">
            <stop stopColor="#38BDF8" stopOpacity="0.3" />
            <stop offset="1" stopColor="#38BDF8" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Central Vertical Upward Light Beam */}
        <polygon points="260,330 340,330 315,190 285,190" fill="url(#beam-grad)" />

        {/* Outer Holographic Pedestal Platform (Ellipses) */}
        <ellipse cx="300" cy="340" rx="220" ry="75" fill="url(#pedestal-glow)" />
        <ellipse cx="300" cy="340" rx="220" ry="75" stroke="url(#ring-grad-1)" strokeWidth="1.5" strokeDasharray="6 4" />
        <ellipse cx="300" cy="340" rx="175" ry="58" stroke="#38BDF8" strokeWidth="1.2" strokeOpacity="0.4" />
        <ellipse cx="300" cy="340" rx="130" ry="42" fill="#1E293B" fillOpacity="0.4" stroke="#818CF8" strokeWidth="1.8" />
        <ellipse cx="300" cy="340" rx="85" ry="26" fill="#0F172A" fillOpacity="0.7" stroke="#38BDF8" strokeWidth="2" />

        {/* Radiating perspective guide lines */}
        <line x1="170" y1="285" x2="245" y2="322" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.3" />
        <line x1="430" y1="285" x2="355" y2="322" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.3" />
        <line x1="300" y1="366" x2="300" y2="395" stroke="#818CF8" strokeWidth="1" strokeOpacity="0.4" />
        <line x1="140" y1="340" x2="215" y2="340" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.3" />
        <line x1="385" y1="340" x2="460" y2="340" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.3" />

        {/* Tilted Orbital Gyro Rings around the shield */}
        <g transform="translate(300, 220) rotate(-22)">
          <ellipse cx="0" cy="0" rx="145" ry="48" stroke="#38BDF8" strokeWidth="1.2" strokeDasharray="8 6" strokeOpacity="0.65" />
          <circle cx="120" cy="-28" r="4" fill="#38BDF8" />
        </g>
        <g transform="translate(300, 220) rotate(26)">
          <ellipse cx="0" cy="0" rx="155" ry="52" stroke="#C084FC" strokeWidth="1.2" strokeDasharray="10 8" strokeOpacity="0.55" />
          <circle cx="-130" cy="24" r="3.5" fill="#C084FC" />
        </g>

        {/* Pedestal Dimension Labels */}
        <text x="300" y="388" textAnchor="middle" fill="#0284C7" fontSize="10" fontFamily="DM Mono, monospace" fontWeight="700" letterSpacing="0.2em">
          PEOPLE  |  DATA  |  DEVICES  |  APPLICATIONS
        </text>
      </svg>

      {/* Central 3D Glowing Shield Object */}
      <div className="relative z-10 flex flex-col items-center justify-center transform -translate-y-6">
        <div
          className="relative w-28 h-32 rounded-2xl flex items-center justify-center"
          style={{
            background: 'linear-gradient(145deg, #1E3A8A 0%, #2563EB 40%, #7C3AED 85%, #06B6D4 100%)',
            boxShadow: '0 0 45px rgba(37, 99, 235, 0.55), inset 0 2px 10px rgba(255,255,255,0.4)',
            border: '2px solid rgba(103, 232, 249, 0.7)',
          }}
        >
          {/* Inner faceted shield SVG */}
          <svg viewBox="0 0 100 115" className="w-20 h-24 drop-shadow-md" fill="none">
            {/* Outer shield facet */}
            <path
              d="M50 8L15 22V52C15 76 30 96 50 106C70 96 85 76 85 52V22L50 8Z"
              fill="url(#inner-shield-grad)"
              stroke="#E0F2FE"
              strokeWidth="2.5"
            />
            {/* Center Monogram S */}
            <path
              d="M60 38C58.5 35 54.8 33 50.2 33C43.2 33 38.5 37.5 38.5 43C38.5 49 43.5 51.5 49.5 53.5L51.5 54C59.5 56.5 64.5 60.5 64.5 68C64.5 76 58 82 49 82C42.5 82 37.8 79 35 75.5"
              stroke="white"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <defs>
              <linearGradient id="inner-shield-grad" x1="15" y1="8" x2="85" y2="106" gradientUnits="userSpaceOnUse">
                <stop stopColor="#1E3A8A" />
                <stop offset="0.5" stopColor="#3B82F6" />
                <stop offset="1" stopColor="#6D28D9" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>

      {/* Floating Capability Card 1: Top-Left DETECT */}
      <div
        className="absolute top-4 left-2 sm:left-4 z-20 bg-white/95 backdrop-blur-md p-3 rounded-xl border border-cyan-200/90 shadow-lg shadow-cyan-500/10 flex items-center gap-3 transition-transform hover:-translate-y-1"
        style={{ minWidth: 175 }}
      >
        <div className="w-9 h-9 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center border border-cyan-200">
          <Radar className="w-5 h-5 animate-pulse" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-xs text-slate-900 tracking-tight font-['Space_Grotesk']">DETECT</span>
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-cyan-100 text-cyan-800">LIVE</span>
          </div>
          <p className="text-[10px] text-slate-500 font-medium">Continuous Telemetry</p>
        </div>
      </div>

      {/* Floating Capability Card 2: Top-Right INVESTIGATE */}
      <div
        className="absolute top-4 right-2 sm:right-4 z-20 bg-white/95 backdrop-blur-md p-3 rounded-xl border border-indigo-200/90 shadow-lg shadow-indigo-500/10 flex items-center gap-3 transition-transform hover:-translate-y-1"
        style={{ minWidth: 185 }}
      >
        <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-200">
          <BrainCircuit className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-xs text-slate-900 tracking-tight font-['Space_Grotesk']">INVESTIGATE</span>
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-indigo-100 text-indigo-800">TRINETRA</span>
          </div>
          <p className="text-[10px] text-slate-500 font-medium">AI Context Correlation</p>
        </div>
      </div>

      {/* Floating Capability Card 3: Bottom-Left PREVENT */}
      <div
        className="absolute bottom-6 left-2 sm:left-4 z-20 bg-white/95 backdrop-blur-md p-3 rounded-xl border border-emerald-200/90 shadow-lg shadow-emerald-500/10 flex items-center gap-3 transition-transform hover:-translate-y-1"
        style={{ minWidth: 175 }}
      >
        <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-xs text-slate-900 tracking-tight font-['Space_Grotesk']">PREVENT</span>
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800">POLICY</span>
          </div>
          <p className="text-[10px] text-slate-500 font-medium">Instant Containment</p>
        </div>
      </div>

      {/* Floating Capability Card 4: Bottom-Right PROTECT */}
      <div
        className="absolute bottom-6 right-2 sm:right-4 z-20 bg-white/95 backdrop-blur-md p-3 rounded-xl border border-purple-200/90 shadow-lg shadow-purple-500/10 flex items-center gap-3 transition-transform hover:-translate-y-1"
        style={{ minWidth: 175 }}
      >
        <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-200">
          <Blocks className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-xs text-slate-900 tracking-tight font-['Space_Grotesk']">PROTECT</span>
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-purple-100 text-purple-800">SHA-256</span>
          </div>
          <p className="text-[10px] text-slate-500 font-medium">Tamper-Proof Audit</p>
        </div>
      </div>

      {/* Elegant Cursive Accent Callout */}
      <div className="absolute -top-3 left-1/2 transform -translate-x-1/2 z-30">
        <span className="font-['Caveat',_cursive,_sans-serif] text-indigo-600 text-lg font-bold tracking-wide drop-shadow-xs italic bg-white/90 px-3 py-1 rounded-full border border-indigo-100">
          ✨ Security Designed for What's Next
        </span>
      </div>
    </div>
  );
}

function Landing({ onNavigateToSignIn }: LandingProps) {
  const [activeScenario, setActiveScenario] = useState<DemoScenario | null>('attack');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [activeTrinetraIndex, setActiveTrinetraIndex] = useState(0);

  const [trinetraStatus, setTrinetraStatus] = useState<{
    assistant?: string;
    reachable: boolean;
    model?: string;
    status: 'ONLINE' | 'FALLBACK';
    mode: 'LOCAL_AI' | 'FALLBACK';
  }>({
    reachable: true,
    status: 'ONLINE',
    mode: 'LOCAL_AI',
    model: 'llama3.2:3b',
  });

  useEffect(() => {
    fetch('/api/trinetra/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data === 'object') {
          setTrinetraStatus({
            assistant: data.assistant || 'TRINETRA AI',
            reachable: !!data.reachable,
            model: data.model || 'llama3.2:3b',
            status: data.status === 'ONLINE' ? 'ONLINE' : 'FALLBACK',
            mode: data.mode === 'LOCAL_AI' ? 'LOCAL_AI' : 'FALLBACK',
          });
        }
      })
      .catch(() => {
        setTrinetraStatus({
          reachable: false,
          status: 'FALLBACK',
          mode: 'FALLBACK',
          model: 'llama3.2:3b',
        });
      });
  }, []);

  const trinetraExplanations = [
    {
      id: 'risk',
      buttonLabel: 'Explain Risk Evaluation',
      question: 'Why was this access request denied by Zero Trust?',
      answer:
        'The request was denied because multiple risk indicators exceeded the policy threshold (Risk Score: 86/100). Contributing factors: an unrecognized device hardware fingerprint, anomalous IP reputation, and 3 consecutive credential validation failures within 60 seconds. Under Zero Trust principles, unfamiliar context defaults to denial rather than implicit trust.',
    },
    {
      id: 'incident',
      buttonLabel: 'Explain Incident Creation',
      question: 'How was the high-risk security incident correlated?',
      answer:
        'SentrixAI correlated repeated failed authentications from an untrusted subnet with anomalous telemetry. The platform provisioned Incident INC-4091, applied automated session containment, and recorded the cryptographic audit block so security operators have immediate, tamper-evident visibility.',
    },
    {
      id: 'audit',
      buttonLabel: 'Explain Tamper-Proof Audit',
      question: 'How is forensic evidence cryptographically guaranteed?',
      answer:
        'Every security evaluation, access decision, and containment action is hashed with the previous block SHA-256 signature into an append-only ledger. Any retroactive attempt to modify historical log entries invalidates subsequent block hashes, ensuring mathematically provable non-repudiation.',
    },
  ];

  const scenarios = [
    {
      id: 'normal' as DemoScenario,
      title: 'Normal Login',
      description: 'Show how trusted access is allowed',
      icon: CheckCircle2,
      risk: 18,
      decision: 'ALLOW',
      steps: ['Device verified', 'Known context', 'Low risk (18/100)', 'Access granted'],
    },
    {
      id: 'new-device' as DemoScenario,
      title: 'New Device',
      description: 'New device with monitoring',
      icon: Laptop,
      risk: 45,
      decision: 'ALLOW WITH MONITORING',
      steps: ['New device detected', 'Risk evaluation', 'ALLOW with monitoring', 'Security event logged'],
    },
    {
      id: 'failed-login' as DemoScenario,
      title: 'Repeated Failed Login',
      description: 'Multiple authentication failures',
      icon: XCircle,
      risk: 72,
      decision: 'DENY',
      steps: ['Multiple failures', 'Elevated risk', 'Security alert', 'Account locked'],
    },
    {
      id: 'unauthorized-access' as DemoScenario,
      title: 'Unauthorized File Access',
      description: 'Resource ownership check',
      icon: FileText,
      risk: 65,
      decision: 'DENY',
      steps: ['Resource requested', 'Ownership check', 'Access denied', 'Event recorded'],
    },
    {
      id: 'attack' as DemoScenario,
      title: 'High-Risk Attack Simulation',
      description: 'Full security response',
      icon: ShieldAlert,
      risk: 86,
      decision: 'DENY',
      steps: ['Risk evaluation', 'DENY', 'Alert created', 'Incident started', 'Containment applied', 'Audit recorded'],
    },
  ];

  const currentScenario = scenarios.find((s) => s.id === activeScenario);

  return (
    <div className="landing-page bg-slate-50 text-slate-800 antialiased selection:bg-indigo-500 selection:text-white">
      {/* 1. TOP NAVBAR */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-200/80 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
          {/* Brand Wordmark */}
          <div className="cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <BrandLogo size="md" />
          </div>

          {/* Desktop Nav Links */}
          <div className="hidden md:flex items-center gap-7">
            <a
              href="#how-it-works"
              className="text-xs font-semibold text-slate-600 hover:text-indigo-600 transition tracking-tight"
            >
              How It Works
            </a>
            <a
              href="#access-flow"
              className="text-xs font-semibold text-slate-600 hover:text-indigo-600 transition tracking-tight"
            >
              Access Flow
            </a>
            <a
              href="#ecosystem"
              className="text-xs font-semibold text-slate-600 hover:text-indigo-600 transition tracking-tight"
            >
              Ecosystem
            </a>
            <a
              href="#trinetra"
              className="text-xs font-semibold text-slate-600 hover:text-indigo-600 transition tracking-tight"
            >
              TRINETRA AI
            </a>
            <a
              href="#demo"
              className="text-xs font-semibold text-slate-600 hover:text-indigo-600 transition tracking-tight"
            >
              Interactive Demo
            </a>
          </div>

          {/* Right Action Buttons */}
          <div className="hidden sm:flex items-center gap-3">
            {/* Live Status Pill */}
            <div className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200/80 text-[11px] font-mono text-slate-700">
              <span
                className={`w-2 h-2 rounded-full ${
                  trinetraStatus.status === 'ONLINE' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              <span>
                {trinetraStatus.status === 'ONLINE' ? 'Ollama AI Active' : 'Fallback Engine'}
              </span>
            </div>

            <button
              onClick={onNavigateToSignIn}
              className="text-xs font-bold text-slate-700 hover:text-slate-900 px-3.5 py-2 rounded-lg hover:bg-slate-100 transition cursor-pointer"
            >
              Sign In
            </button>
            <button
              onClick={onNavigateToSignIn}
              className="text-xs font-bold text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 px-4 py-2 rounded-xl shadow-md shadow-indigo-500/20 transition-all hover:scale-102 cursor-pointer flex items-center gap-1.5"
            >
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile Hamburger Button */}
          <button
            onClick={() => setMobileMenu(!mobileMenu)}
            className="md:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Menu Dropdown */}
        {mobileMenu && (
          <div className="md:hidden bg-white border-b border-slate-200 px-4 pt-2 pb-6 space-y-3 shadow-xl">
            <a
              href="#how-it-works"
              onClick={() => setMobileMenu(false)}
              className="block text-sm font-semibold text-slate-700 hover:text-indigo-600 py-1"
            >
              How It Works
            </a>
            <a
              href="#access-flow"
              onClick={() => setMobileMenu(false)}
              className="block text-sm font-semibold text-slate-700 hover:text-indigo-600 py-1"
            >
              Access Flow
            </a>
            <a
              href="#ecosystem"
              onClick={() => setMobileMenu(false)}
              className="block text-sm font-semibold text-slate-700 hover:text-indigo-600 py-1"
            >
              Ecosystem
            </a>
            <a
              href="#trinetra"
              onClick={() => setMobileMenu(false)}
              className="block text-sm font-semibold text-slate-700 hover:text-indigo-600 py-1"
            >
              TRINETRA AI
            </a>
            <a
              href="#demo"
              onClick={() => setMobileMenu(false)}
              className="block text-sm font-semibold text-slate-700 hover:text-indigo-600 py-1"
            >
              Interactive Demo
            </a>
            <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
              <button
                onClick={() => {
                  setMobileMenu(false);
                  onNavigateToSignIn();
                }}
                className="w-full text-center text-xs font-bold text-slate-800 py-2.5 rounded-lg border border-slate-200 bg-slate-50"
              >
                Sign In
              </button>
              <button
                onClick={() => {
                  setMobileMenu(false);
                  onNavigateToSignIn();
                }}
                className="w-full text-center text-xs font-bold text-white py-2.5 rounded-lg bg-indigo-600"
              >
                Create Free Account
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* 2. HERO SECTION */}
      <section className="pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Column: Headline & Call To Action */}
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            {/* Top Pill Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50/80 border border-indigo-200/60 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span className="text-xs font-bold text-indigo-900 tracking-tight">
                AI-Powered Zero Trust Security Platform
              </span>
            </div>

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-[1.1] font-['Space_Grotesk']">
              SentrixAI:{' '}
              <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">
                Smarter Security
              </span>{' '}
              for a Safer Tomorrow
            </h1>

            {/* Subtitle */}
            <p className="text-base sm:text-lg text-slate-600 max-w-xl mx-auto lg:mx-0 leading-relaxed">
              SentrixAI continuously evaluates access risk, detects suspicious activity, protects digital resources, helps
              investigate incidents, and maintains tamper-evident security records.
            </p>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-2">
              <button
                onClick={onNavigateToSignIn}
                className="text-sm font-bold text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 px-6 py-3.5 rounded-xl shadow-lg shadow-indigo-500/25 transition-all hover:scale-102 flex items-center gap-2 cursor-pointer"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href="#demo"
                className="text-sm font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 px-6 py-3.5 rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer hover:border-slate-300"
              >
                <Play className="w-3.5 h-3.5 text-indigo-600 fill-indigo-600" />
                <span>Watch Demo</span>
              </a>
            </div>

            {/* Trust Chips */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 shadow-2xs text-xs font-semibold text-slate-700">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Zero Trust Continuous Evaluation</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 shadow-2xs text-xs font-semibold text-slate-700">
                <Blocks className="w-3.5 h-3.5 text-indigo-600" />
                <span>SHA-256 Tamper-Proof Audit</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 shadow-2xs text-xs font-semibold text-slate-700">
                <span
                  className={`w-2 h-2 rounded-full ${
                    trinetraStatus.status === 'ONLINE' ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span>
                  {trinetraStatus.status === 'ONLINE'
                    ? `Local AI: Ollama (${trinetraStatus.model || 'llama3.2:3b'})`
                    : 'Local AI: Rule Engine'}
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Holographic Pedestal & Luminous 3D Shield (Reference Design) */}
          <div className="lg:col-span-6 flex items-center justify-center">
            <HeroCenterpiece />
          </div>
        </div>
      </section>

      {/* 3. ACCESS FLOW COMPARISON BANNER (DUAL CARDS) */}
      <section id="access-flow" className="py-16 bg-slate-100/70 border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200 text-slate-700 text-[11px] font-mono font-bold uppercase mb-2">
              REAL-TIME ZERO TRUST EVALUATION
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-['Space_Grotesk']">
              Normal vs. Suspicious Access Comparison
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Traditional security authenticates once at login. SentrixAI evaluates every resource request continuously.
            </p>
          </div>

          {/* Dual Flow Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left Card: Normal Access Flow */}
            <div className="bg-emerald-50/70 border-2 border-emerald-300 rounded-2xl p-6 shadow-sm relative overflow-hidden transition-all hover:shadow-md">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500 text-white shadow-xs">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900 font-['Space_Grotesk']">Normal Access Flow</h3>
                    <p className="text-[11px] text-emerald-800 font-medium">Verified Identity & Clean Context</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  TRUSTED WORKFLOW
                </span>
              </div>

              {/* Steps Flow */}
              <div className="space-y-2.5 mb-6">
                <div className="flex items-center justify-between p-2.5 bg-white/80 rounded-xl border border-emerald-200/70 text-xs font-semibold text-slate-700">
                  <span>1. Device Posture Verified</span>
                  <span className="text-[10px] font-mono text-emerald-700">Known fingerprint</span>
                </div>
                <div className="flex items-center justify-between p-2.5 bg-white/80 rounded-xl border border-emerald-200/70 text-xs font-semibold text-slate-700">
                  <span>2. Access Context</span>
                  <span className="text-[10px] font-mono text-emerald-700">Whitelisted subnet</span>
                </div>
                <div className="flex items-center justify-between p-2.5 bg-white/80 rounded-xl border border-emerald-200/70 text-xs font-semibold text-slate-700">
                  <span>3. Risk Engine Evaluation</span>
                  <span className="text-xs font-mono font-bold text-emerald-700">Risk Score: 18 / 100</span>
                </div>
                <div className="flex items-center justify-between p-2.5 bg-emerald-600 text-white rounded-xl shadow-xs text-xs font-bold">
                  <span>4. Dynamic Zero Trust Decision</span>
                  <span className="tracking-widest">ALLOW</span>
                </div>
              </div>

              {/* Status Stamp */}
              <div className="pt-3 border-t border-emerald-200 flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  SAFE CONTINUE — Access Granted
                </span>
                <span className="text-[11px] text-emerald-700 font-mono">Ledger Block #102 Sealed</span>
              </div>
            </div>

            {/* Right Card: Suspicious Access Flow */}
            <div className="bg-rose-50/70 border-2 border-rose-300 rounded-2xl p-6 shadow-sm relative overflow-hidden transition-all hover:shadow-md">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-rose-500 text-white shadow-xs">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900 font-['Space_Grotesk']">Suspicious Access Flow</h3>
                    <p className="text-[11px] text-rose-800 font-medium">Anomalous Subnet & Unfamiliar Device</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                  THREAT BLOCKED
                </span>
              </div>

              {/* Steps Flow */}
              <div className="space-y-2.5 mb-6">
                <div className="flex items-center justify-between p-2.5 bg-white/80 rounded-xl border border-rose-200/70 text-xs font-semibold text-slate-700">
                  <span>1. New Hardware Fingerprint</span>
                  <span className="text-[10px] font-mono text-rose-700">Unknown device</span>
                </div>
                <div className="flex items-center justify-between p-2.5 bg-white/80 rounded-xl border border-rose-200/70 text-xs font-semibold text-slate-700">
                  <span>2. Context Deviation</span>
                  <span className="text-[10px] font-mono text-rose-700">Untrusted IP + 3 failed logins</span>
                </div>
                <div className="flex items-center justify-between p-2.5 bg-white/80 rounded-xl border border-rose-200/70 text-xs font-semibold text-slate-700">
                  <span>3. Risk Engine Evaluation</span>
                  <span className="text-xs font-mono font-bold text-rose-700">Risk Score: 86 / 100</span>
                </div>
                <div className="flex items-center justify-between p-2.5 bg-rose-600 text-white rounded-xl shadow-xs text-xs font-bold">
                  <span>4. Dynamic Zero Trust Decision</span>
                  <span className="tracking-widest">DENY</span>
                </div>
              </div>

              {/* Status Stamp */}
              <div className="pt-3 border-t border-rose-200 flex items-center justify-between text-xs">
                <span className="font-bold text-rose-900 flex items-center gap-1.5">
                  <XCircle className="w-4 h-4 text-rose-600" />
                  CONTAINMENT TRIGGERED — Alert Created
                </span>
                <span className="text-[11px] text-rose-700 font-mono">Incident Provisioned</span>
              </div>
            </div>
          </div>

          {/* Controlled Demonstration Badge */}
          <div className="mt-4 text-center">
            <span className="inline-block px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-white text-slate-500 border border-slate-200 shadow-2xs">
              CONTROLLED DEMONSTRATION — ZERO TRUST RISK ENGINE EVALUATION
            </span>
          </div>
        </div>
      </section>

      {/* 4. ENTERPRISE TRUST BAR */}
      <section className="py-8 bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 items-center">
            <div className="flex items-center justify-center gap-2 p-2 text-center text-slate-700">
              <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="text-xs font-bold font-['Space_Grotesk']">Enterprise Ready</span>
            </div>
            <div className="flex items-center justify-center gap-2 p-2 text-center text-slate-700">
              <Cpu className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="text-xs font-bold font-['Space_Grotesk']">On-Premise AI</span>
            </div>
            <div className="flex items-center justify-center gap-2 p-2 text-center text-slate-700">
              <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="text-xs font-bold font-['Space_Grotesk']">Your Data. Your Control.</span>
            </div>
            <div className="flex items-center justify-center gap-2 p-2 text-center text-slate-700">
              <Activity className="w-4 h-4 text-purple-600 shrink-0" />
              <span className="text-xs font-bold font-['Space_Grotesk']">Built for Real-World Security</span>
            </div>
            <div className="col-span-2 md:col-span-1 flex items-center justify-center gap-2 p-2 text-center text-slate-700">
              <UserRound className="w-4 h-4 text-cyan-600 shrink-0" />
              <span className="text-xs font-bold font-['Space_Grotesk']">Trusted by Security Teams</span>
            </div>
          </div>
        </div>
      </section>

      {/* 5. COMPLETE SECURITY ECOSYSTEM (6 CARDS) */}
      <section id="ecosystem" className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-mono font-bold uppercase mb-2">
              COMPREHENSIVE DEFENSIVE SUITE
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight font-['Space_Grotesk']">
              Complete Security Ecosystem
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              SentrixAI integrates Zero Trust verification, cryptographic file protection, real-time threat intelligence, and local AI reasoning.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Card 1: Zero Trust */}
            <div className="bg-white p-7 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-blue-300 transition group">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform border border-blue-100">
                <LockKeyhole className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2 font-['Space_Grotesk']">Zero Trust Security</h3>
              <p className="text-xs text-slate-500 leading-relaxed mb-4">
                Continuous identity and context evaluation. Never trust, always verify every single request with real-time risk scoring (0-100).
              </p>
              <div className="flex items-center gap-1.5 text-xs font-bold text-blue-600">
                <span>Multi-factor telemetry</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Card 2: Secure File Vault */}
            <div className="bg-white p-7 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-emerald-300 transition group">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform border border-emerald-100">
                <FileCheck className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2 font-['Space_Grotesk']">Secure File Vault</h3>
              <p className="text-xs text-slate-500 leading-relaxed mb-4">
                Encrypted personal and workspace storage with cryptographic SHA-256 integrity validation and strict resource isolation.
              </p>
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                <span>Tamper-evident files</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Card 3: Threat Detection */}
            <div className="bg-white p-7 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-amber-300 transition group">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform border border-amber-100">
                <Radar className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2 font-['Space_Grotesk']">Threat Detection</h3>
              <p className="text-xs text-slate-500 leading-relaxed mb-4">
                Rapid anomaly identification tracking unknown device fingerprints, brute-force attempts, and high-risk subnet deviations.
              </p>
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600">
                <span>Sub-second alerts</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Card 4: Blockchain Audit */}
            <div className="bg-white p-7 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-cyan-300 transition group">
              <div className="w-12 h-12 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform border border-cyan-100">
                <Blocks className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2 font-['Space_Grotesk']">Blockchain Audit</h3>
              <p className="text-xs text-slate-500 leading-relaxed mb-4">
                Append-only SHA-256 hash chains guarantee non-repudiation. Every security decision leaves an immutable forensic trace.
              </p>
              <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-600">
                <span>Cryptographic proof</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Card 5: Incident Response */}
            <div className="bg-white p-7 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-rose-300 transition group">
              <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform border border-rose-100">
                <Siren className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2 font-['Space_Grotesk']">Incident Response</h3>
              <p className="text-xs text-slate-500 leading-relaxed mb-4">
                Automated containment protocols: session termination, IP quarantine, and incident escalation with one-click operator control.
              </p>
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600">
                <span>Containment workflows</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Card 6: TRINETRA AI */}
            <div className="bg-white p-7 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-purple-300 transition group">
              <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform border border-purple-100">
                <BrainCircuit className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2 font-['Space_Grotesk']">TRINETRA AI</h3>
              <p className="text-xs text-slate-500 leading-relaxed mb-4">
                Air-gapped on-premises security intelligence running locally on Ollama. Explains incidents and risk without data leaks.
              </p>
              <div className="flex items-center gap-1.5 text-xs font-bold text-purple-600">
                <span>Local Ollama LLM</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. HOW IT WORKS (6-STEP PIPELINE) */}
      <section id="how-it-works" className="py-20 bg-white border-t border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-mono font-bold uppercase mb-2">
              CONTINUOUS SECURITY PIPELINE
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight font-['Space_Grotesk']">
              How SentrixAI Works
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              From the instant an access request arrives to the sealing of the cryptographic audit block.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            {[
              { step: '01', title: 'Detect', description: 'Suspicious login, unfamiliar device fingerprint, or unexpected IP detected.', icon: Eye, color: 'text-cyan-600' },
              { step: '02', title: 'Verify', description: 'Continuous identity and hardware posture validation under Zero Trust principles.', icon: Fingerprint, color: 'text-blue-600' },
              { step: '03', title: 'Evaluate', description: 'Risk engine computes real-time composite score based on 12+ live signals.', icon: Activity, color: 'text-indigo-600', special: true },
              { step: '04', title: 'Respond', description: 'High-risk triggers immediate session containment and IP isolation.', icon: ShieldAlert, color: 'text-rose-600' },
              { step: '05', title: 'Investigate', description: 'TRINETRA AI correlates threat timeline and guides operator decisions.', icon: SearchCode, color: 'text-purple-600' },
              { step: '06', title: 'Prove', description: 'Security event cryptographically sealed into the SHA-256 audit ledger.', icon: Blocks, color: 'text-emerald-600' },
            ].map((item) => (
              <div
                key={item.step}
                className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-between hover:bg-white hover:shadow-md transition relative group"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-xs font-bold text-slate-400 group-hover:text-indigo-600 transition">
                      {item.step}
                    </span>
                    <div className={`p-2 rounded-xl bg-white shadow-2xs ${item.color}`}>
                      <item.icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 mb-1 font-['Space_Grotesk']">{item.title}</h3>
                  <p className="text-[11px] text-slate-500 leading-snug">{item.description}</p>
                </div>

                {item.special && (
                  <div className="mt-4 pt-3 border-t border-slate-200">
                    <div className="flex items-center justify-between text-[11px] font-mono font-bold">
                      <span className="text-slate-500">Risk Score</span>
                      <span className="text-rose-600">86 / 100</span>
                    </div>
                    <div className="mt-1 text-center py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                      DENY ACCESS
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. INTERACTIVE DEMO SIMULATION */}
      <section id="demo" className="py-20 bg-slate-100/60 border-t border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-[11px] font-mono font-bold uppercase mb-2">
              TEST BEFORE DEPLOYING
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight font-['Space_Grotesk']">
              Experience SentrixAI in Action
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              Select an access scenario to see how Zero Trust evaluates identity, signals, and security containment.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Scenarios Picker */}
            <div className="lg:col-span-5 space-y-3">
              {scenarios.map((scenario) => {
                const Icon = scenario.icon;
                const isSelected = activeScenario === scenario.id;
                return (
                  <button
                    key={scenario.id}
                    onClick={() => setActiveScenario(scenario.id)}
                    className={`w-full p-4 rounded-xl border text-left transition flex items-center gap-3.5 cursor-pointer ${
                      isSelected
                        ? 'bg-white border-indigo-500 shadow-md ring-1 ring-indigo-500/20'
                        : 'bg-white/80 border-slate-200 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`p-2.5 rounded-lg ${
                        isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <strong className="text-xs font-bold text-slate-900 font-['Space_Grotesk']">
                          {scenario.title}
                        </strong>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                            scenario.risk > 50 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {scenario.decision}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{scenario.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Animation & Simulation Result Panel */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-7 shadow-sm">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-indigo-600" />
                  <span className="text-xs font-bold text-slate-800 font-mono uppercase tracking-wider">
                    Execution Pipeline
                  </span>
                </div>
                <span className="text-[10px] font-mono font-semibold text-slate-400">
                  Simulation Engine · No real attack
                </span>
              </div>

              {currentScenario && (
                <div>
                  {/* Step Sequence */}
                  <div className="space-y-3 mb-6">
                    {currentScenario.steps.map((step, idx) => (
                      <div key={idx} className="flex items-center gap-3">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${
                            idx === currentScenario.steps.length - 1
                              ? currentScenario.decision === 'ALLOW'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-rose-600 text-white'
                              : 'bg-indigo-100 text-indigo-700'
                          }`}
                        >
                          {idx + 1}
                        </div>
                        <div className="flex-1 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-between">
                          <span>{step}</span>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Verdict Output Box */}
                  <div className="p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">
                        Computed Zero Trust Risk Score
                      </div>
                      <div className="text-2xl font-bold font-mono text-white mt-0.5">
                        {currentScenario.risk} <span className="text-xs text-slate-400 font-normal">/ 100</span>
                      </div>
                    </div>
                    <div
                      className={`px-4 py-2 rounded-lg font-bold text-xs tracking-wider ${
                        currentScenario.decision === 'ALLOW' || currentScenario.decision === 'ALLOW WITH MONITORING'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-rose-500 text-white'
                      }`}
                    >
                      {currentScenario.decision}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 8. TRINETRA AI SECTION (DARK HIGH-TECH STYLE) */}
      <section id="trinetra" className="py-20 bg-slate-950 text-white relative overflow-hidden">
        {/* Ambient Dark Glows */}
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-cyan-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Header */}
          <div className="text-center max-w-3xl mx-auto mb-14">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-950/80 border border-indigo-800/60 text-xs font-mono text-indigo-300 mb-4">
              <span
                className={`w-2 h-2 rounded-full ${
                  trinetraStatus.status === 'ONLINE' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span>
                {trinetraStatus.status === 'ONLINE'
                  ? `● Local AI Online · Ollama (${trinetraStatus.model || 'llama3.2:3b'})`
                  : '● Fallback Analysis Engine'}
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-['Space_Grotesk'] text-white">
              TRINETRA AI — Local Security Intelligence
            </h2>
            <p className="text-sm text-slate-400 mt-2">
              On-device reasoning with Zero Cloud Leakage. Incident telemetry and prompts never exit your security perimeter.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Air-Gapped Architecture & Feature Chips */}
            <div className="lg:col-span-5 space-y-6">
              {/* Zero Cloud Leakage Card */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm">
                <div className="flex items-center gap-2.5 mb-3 text-emerald-400">
                  <ShieldCheck className="w-5 h-5" />
                  <h3 className="font-bold text-sm text-white">Zero Cloud Telemetry Leakage</h3>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed mb-5">
                  TRINETRA executes locally on Ollama using{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono text-[11px]">
                    {trinetraStatus.model || 'llama3.2:3b'}
                  </code>
                  . Incident investigation, file metadata, and access logs remain 100% on-premises.
                </p>

                {/* Architecture Diagram */}
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 flex items-center justify-between text-xs font-mono">
                  <span className="px-2 py-1 rounded bg-slate-800 text-slate-300">Operator</span>
                  <span className="text-indigo-400 font-bold">⇄</span>
                  <span className="px-2 py-1 rounded bg-indigo-900/70 text-indigo-200 border border-indigo-700/50">
                    SentrixAI
                  </span>
                  <span className="text-indigo-400 font-bold">⇄</span>
                  <span className="px-2 py-1 rounded bg-emerald-950 text-emerald-300 border border-emerald-800/50">
                    Local Ollama
                  </span>
                </div>
              </div>

              {/* TRINETRA Capability Points */}
              <div className="space-y-3">
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5 flex items-start gap-3">
                  <BrainCircuit className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-white">Contextual Security Reasoning</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Grounds its analysis in live Zero Trust risk scores and active session metadata.
                    </p>
                  </div>
                </div>
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5 flex items-start gap-3">
                  <SearchCode className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-white">Forensic Evidence Correlation</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Correlates anomaly timestamps with append-only SHA-256 ledger blocks.
                    </p>
                  </div>
                </div>
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-white">Advisory Containment Guidance</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Provides explainable operator recommendations without unsafe automated actions.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Interactive TRINETRA Explainer Console */}
            <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-5">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600/30 text-indigo-400 flex items-center justify-center border border-indigo-500/40">
                    <BrainCircuit className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white font-['Space_Grotesk']">TRINETRA AI ADVISOR</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {trinetraStatus.status === 'ONLINE'
                        ? `Local Ollama · ${trinetraStatus.model || 'llama3.2:3b'}`
                        : 'Rule-based Analysis Engine'}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  AI READY
                </span>
              </div>

              {/* Explanation Prompt Tabs */}
              <div className="flex flex-wrap gap-2 mb-4">
                {trinetraExplanations.map((exp, idx) => (
                  <button
                    key={exp.id}
                    onClick={() => setActiveTrinetraIndex(idx)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      activeTrinetraIndex === idx
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
                    }`}
                  >
                    {exp.buttonLabel}
                  </button>
                ))}
              </div>

              {/* Analysis Query Box */}
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 mb-4">
                <div className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest mb-1">
                  QUERY INPUT
                </div>
                <div className="text-xs font-semibold text-slate-200">
                  {trinetraExplanations[activeTrinetraIndex].question}
                </div>
              </div>

              {/* AI Response Output Box */}
              <div className="p-4 bg-slate-950/80 rounded-xl border-l-4 border-indigo-500 border-y border-r border-slate-800 mb-4">
                <div className="text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-widest mb-1.5">
                  TRINETRA REASONING ENGINE
                </div>
                <p className="text-xs text-slate-300 leading-relaxed font-sans">
                  {trinetraExplanations[activeTrinetraIndex].answer}
                </p>
              </div>

              {/* Grounding Footer */}
              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>Grounding: Risk Score 86/100 · 3 Indicator Flags</span>
                <span className="text-indigo-400 font-bold">Ledger Block #104 Verified</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 9. TAMPER-PROOF AUDIT LEDGER SECTION */}
      <section className="py-20 bg-slate-50 border-t border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-100 text-cyan-800 text-[11px] font-mono font-bold uppercase mb-2">
              CRYPTOGRAPHIC NON-REPUDIATION
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight font-['Space_Grotesk']">
              Every Important Action Leaves a Trace
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              SentrixAI uses a SHA-256 hash-linked audit chain to make security history tamper-evident and mathematically verifiable.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-xs max-w-4xl mx-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
              <span className="text-xs font-mono font-bold text-slate-400 uppercase">Demonstration Proof Ledger</span>
              <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                CHAIN VERIFIED
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {[
                { index: 101, event: 'USER_LOGIN', hash: 'a7f39c2e...' },
                { index: 102, event: 'RISK_EVALUATION', hash: 'b8e45a1f...' },
                { index: 103, event: 'ALERT_CREATED', hash: 'c9f56b3d...' },
                { index: 104, event: 'INCIDENT_OPENED', hash: 'd0a78c4e...' },
              ].map((block) => (
                <div key={block.index} className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center">
                  <div className="text-[10px] font-mono font-bold text-slate-400 uppercase mb-1">
                    Block #{block.index}
                  </div>
                  <div className="text-xs font-bold text-slate-800 font-mono mb-2">{block.event}</div>
                  <div className="text-[10px] font-mono text-indigo-600 bg-white py-1 px-2 rounded border border-slate-200">
                    {block.hash}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-center text-xs text-slate-500 font-mono">
              Any attempt to alter past actions breaks subsequent hash links, alerting operators instantly.
            </p>
          </div>
        </div>
      </section>

      {/* 10. CTA SECTION */}
      <section className="py-20 bg-gradient-to-br from-indigo-900 via-slate-900 to-slate-950 text-white text-center relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-6">
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight font-['Space_Grotesk'] leading-tight">
            Ready to Enter the Security Workspace?
          </h2>
          <p className="text-base sm:text-lg text-slate-300 max-w-xl mx-auto">
            Manage your personal files, monitor active device sessions, and experience Zero Trust security in real-time.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
            <button
              onClick={onNavigateToSignIn}
              className="text-sm font-bold text-slate-950 bg-white hover:bg-slate-100 px-7 py-3.5 rounded-xl shadow-lg transition-all hover:scale-102 cursor-pointer"
            >
              Sign In to Workspace
            </button>
            <button
              onClick={onNavigateToSignIn}
              className="text-sm font-bold text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 px-7 py-3.5 rounded-xl shadow-lg shadow-indigo-500/25 transition-all hover:scale-102 cursor-pointer"
            >
              Create Account
            </button>
          </div>
        </div>
      </section>

      {/* 11. PREMIUM DARK FOOTER */}
      <footer className="bg-slate-950 text-slate-400 py-16 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8 pb-12 border-b border-slate-800">
            {/* Brand Logo in Dark Mode */}
            <div>
              <BrandLogo size="md" dark={true} />
              <p className="text-xs text-slate-500 mt-2 font-mono">Verify. Detect. Respond. Prove.</p>
            </div>

            {/* Quick Links */}
            <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-semibold">
              <a href="#how-it-works" className="hover:text-white transition">
                How It Works
              </a>
              <a href="#access-flow" className="hover:text-white transition">
                Access Flow
              </a>
              <a href="#ecosystem" className="hover:text-white transition">
                Ecosystem
              </a>
              <a href="#trinetra" className="hover:text-white transition">
                TRINETRA AI
              </a>
              <a href="#demo" className="hover:text-white transition">
                Interactive Demo
              </a>
              <button onClick={onNavigateToSignIn} className="hover:text-white transition cursor-pointer">
                Sign In
              </button>
            </div>

            {/* Live Status Pill */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-xs font-mono text-slate-300">
              <span
                className={`w-2 h-2 rounded-full ${
                  trinetraStatus.status === 'ONLINE' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span>
                {trinetraStatus.status === 'ONLINE'
                  ? `TRINETRA AI: Local Ollama (${trinetraStatus.model || 'llama3.2:3b'}) Active`
                  : 'TRINETRA AI: Fallback Rule-Based Mode'}
              </span>
            </div>
          </div>

          {/* Bottom Copyright */}
          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500 font-mono">
            <div>
              © {new Date().getFullYear()} SentrixAI. AI-Powered Zero Trust Security Platform. All rights reserved.
            </div>
            <div>Designed for Enterprise Cybersecurity & Personal File Vaults</div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Landing;
