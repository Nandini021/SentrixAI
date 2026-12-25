# SentrixAI

### AI-Powered Zero Trust Cybersecurity Platform

**Secure Today. Smarter Tomorrow.**

## About SentrixAI

SentrixAI is a web-based cybersecurity platform designed to help administrators view security activity, review access risks, and understand unusual events from a single workspace.

It is an academic project that brings security monitoring, AI-assisted explanations, machine learning, and audit records together in one application.

Regular users have access to their account features, while administrators have access to the security management modules.

## Key Features

### User Features

- **Account Management:** Register, sign in, and sign out.
- **Security Notifications:** View notifications related to account activity.
- **Device Management:** View active sessions and recognized devices.
- **Sign-in Activity:** Review recent account sign-in information.

### Administrator Features

- **Admin Dashboard:** View security information from a central workspace.
- **Zero Trust:** Review risk scores and access decisions.
- **Security Alerts:** View recorded alerts and their severity.
- **Incident Management:** Review security incidents and their status.
- **Threat Intelligence:** View IP reputation information from AbuseIPDB.
- **Vulnerability Information:** Look up public vulnerability records through NVD.
- **Digital Forensics:** Review recorded security events and related details.
- **TRINETRA AI:** View AI-assisted explanations of supplied security information.
- **Machine Learning:** Demonstrate classification using a Random Forest model.
- **Audit Integrity:** Verify linked audit records using SHA-256 hashes.

## Project Screenshots

### 1. Home Page

The home page introduces SentrixAI and its main features.

![Home Page](docs/images/home.png)

### 2. Login Page

The login page allows users to access their SentrixAI accounts.

![Login Page](docs/images/login.png)

### 3. Admin Dashboard

The dashboard displays security information in one workspace.

![Admin Dashboard](docs/images/dashboard.png)

### 4. Zero Trust

This screen displays risk scores and access decisions.

![Zero Trust](docs/images/zero-trust.png)

### 5. Sign-in Activity

This screen shows recorded sign-in activity.

![Sign-in Activity](docs/images/signin_activity.png)

### 6. Threat Intelligence

This screen displays information returned by the configured external service.

![Threat Intelligence](docs/images/threat-intelligence.png)

### 7. Audit Integrity

This screen displays the result of checking the linked audit records.

![Audit Integrity](docs/images/audit.png)

### 8. Security Notifications

This screen displays notifications about account activity.

![Security Notifications](docs/images/security-notification.png)

## Technologies Used

| Technology | Purpose |
|---|---|
| React | Frontend interface |
| TypeScript | Application development |
| Vite | Frontend development and build |
| Node.js | Backend runtime |
| Express | Backend API |
| MongoDB Atlas | Database storage |
| Mongoose | Database models and data access |
| Python | Machine-learning operations |
| scikit-learn | Random Forest model |
| Ollama | Language model integration |
| Llama 3.2:3B | TRINETRA AI language model |
| SHA-256 | Audit record integrity |
| AbuseIPDB | IP reputation information |
| NVD | Public vulnerability information |
| Vercel | Frontend hosting |
| Render | Backend hosting |

## AI and Machine Learning

### TRINETRA AI

TRINETRA AI is the assistant module in SentrixAI. It uses Llama 3.2:3B through Ollama, when available, to explain supplied security information. A rule-based fallback is available when the model cannot be used.

### Random Forest

The project includes a Python Random Forest demonstration built with scikit-learn. It uses synthetic data for the academic demonstration. Its performance on real security data has not been established.

### SHA-256 Audit Integrity

SHA stands for Secure Hash Algorithm. SentrixAI uses SHA-256 hashes to link audit records. Verification helps identify changes in the record chain.

## How It Works

1. The user signs in to SentrixAI.
2. The application checks the user's permissions.
3. Relevant activity is evaluated using available information.
4. Security events are recorded for review.
5. Administrators can view the relevant information in the dashboard.
6. TRINETRA AI can explain supplied information when Ollama is available.
7. Audit verification checks the linked records for changes.

## System Architecture

SentrixAI uses a React frontend, an Express backend, and MongoDB Atlas for data storage. The backend also connects to a Python machine-learning service and the configured Ollama integration.

## Project Structure

```text
SentrixAI/
├── artifacts/
│   ├── sentrixai/       # Frontend application
│   └── api-server/      # Backend and Python ML service
├── lib/                 # Shared libraries and database models
├── scripts/             # Project support scripts
├── docs/
│   └── images/          # Project screenshots
└── README.md
```

## Live Project

[Visit SentrixAI](https://sentrix-ai-zero-trust.vercel.app/)

Some features require administrator permissions or external services to be available.

## Project Purpose

SentrixAI was developed as an academic project to demonstrate how access evaluation, security monitoring, AI-assisted explanations, and audit verification can work together in one platform.

## Future Scope

- Evaluate the machine-learning model using real labelled data.
- Improve the reliability of security notifications.
- Use a reliable hosted AI service for TRINETRA.
- Improve reporting and audit record backups.
- Expand project testing.

## References

- [NIST — Zero Trust Architecture](https://doi.org/10.6028/NIST.SP.800-207)
- [Ollama — Chat API](https://docs.ollama.com/api/chat)
- [AbuseIPDB — API Documentation](https://docs.abuseipdb.com/)
- [NVD — Vulnerability API](https://nvd.nist.gov/developers/vulnerabilities)
- [scikit-learn — Random Forest](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.RandomForestClassifier.html)

---

**SentrixAI — Secure Today. Smarter Tomorrow.**