# SENTRIXAI — Zero Trust Cybersecurity Platform

SENTRIXAI is an enterprise-grade, server-authoritative Zero Trust cybersecurity operations platform featuring continuous risk scoring, automated threat containment, cryptographic SHA-256 blockchain audit trails, and TRINETRA AI local security copilot.

## Quick Start & Local AI (Ollama)

### 1. Prerequisites
- Node.js 20+
- MongoDB Atlas cluster
- [Ollama](https://ollama.com/) (for TRINETRA AI local inference)

### 2. Local AI Setup (One-time)
Pull the default lightweight instruction-tuned model for TRINETRA AI:
```bash
ollama pull llama3.2:3b
```
Ensure the Ollama background service is running (`http://localhost:11434`).

> **Privacy & Security Note**: TRINETRA AI runs 100% locally on your machine via Ollama. It introduces zero external network calls, zero API keys, and transmits zero telemetry off-premise. If Ollama is offline, TRINETRA AI automatically falls back to deterministic rule-based explainers.

### 3. Environment Configuration
Configure `artifacts/api-server/.env`:
```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/sentrixai?retryWrites=true&w=majority
PORT=5000
OLLAMA_HOST=http://localhost:11434
OLLAMA_MODEL=llama3.2:3b
```

### 4. Build and Run
```bash
pnpm install
pnpm --filter @workspace/api-server build
pnpm --filter @workspace/sentrixai build
```
## Project Screenshots

### Home Page
![Home Page](docs/images/home.png)

### Login Page
![Login Page](docs/images/login.png)

### Admin Dashboard
![Admin Dashboard](docs/images/dashboard.png)

### Zero Trust
![Zero Trust](docs/images/zero-trust.png)

### Signin Activity
![Signin Activity](docs/images/signin_activity.png)

### Threat Intelligence
![Threat Intelligence](docs/images/threat-intelligence.png)

### Audit Integrity
![Audit Integrity](docs/images/audit.png)

### Security Notifications
![Notifications](docs/images/security-notification.png)

