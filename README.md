# SentrixAI

**AI-Powered Zero Trust Cybersecurity Platform**

SentrixAI is a web-based cybersecurity platform designed to help administrators monitor security activity, review access risks, and understand unusual events from a single dashboard.

Think of SentrixAI as a digital security workspace. Regular users can access their permitted features, while administrators have access to the security monitoring and management modules.

## Key Features

### User Features

- **Dashboard:** View security activity and information from a central workspace.
- **Account Management:** Register, sign in, and manage sessions.
- **Security Notifications:** Review notifications about account activity.
- **Device Management:** View active sessions and recognize signed-in devices.

### Administrator Features

- **Dashboard:** View security activity and information from a central workspace.
- **Zero Trust:** Review risk scores and access decisions.
- **Security Alerts:** View alerts about unusual activity.
- **Incident Management:** Review and manage recorded security incidents.
- **Threat Intelligence:** View IP reputation and known vulnerability information through external services.
- **Digital Forensics:** Review recorded security events and their details.
- **TRINETRA AI:** Receive explanations and suggested actions based on supplied security information.
- **Audit Integrity:** Verify linked audit records using SHA-256 hashes to help detect changes.
- **Machine Learning:** Demonstrate security classification using a Random Forest model.

## Technologies Used

| Technology | Purpose |
|---|---|
| React | Frontend interface |
| TypeScript | Application development |
| Node.js | Backend runtime |
| Express | Backend API |
| MongoDB Atlas | Database storage |
| Mongoose | Database management |
| Python | Machine learning |
| scikit-learn | Random Forest model |
| Ollama | Local AI model integration |
| Llama 3.2:3B | TRINETRA AI language model |
| SHA-256 | Audit record integrity |
| AbuseIPDB | IP reputation information |
| NVD | Vulnerability information |
| Vercel | Frontend hosting |
| Render | Backend hosting |

## How It Works

1. A user signs in to SentrixAI.
2. The application checks the user's permissions.
3. Relevant activity is evaluated using available security information.
4. Security events are recorded for review.
5. Administrators can view security alerts, incidents, and risk information.
6. TRINETRA AI can explain supplied security information when Ollama is available.
7. Audit verification helps identify changes to linked records.

## AI and Machine Learning

**TRINETRA AI** uses the Llama 3.2:3B language model through Ollama to explain security information.

The **Random Forest** machine-learning module demonstrates classification using synthetic data. Its performance on real security data has not been established by this demonstration.

## Project Structure

- `artifacts/sentrixai` — Frontend application
- `artifacts/api-server` — Backend API and machine-learning service
- `lib` — Shared libraries and database models
- `scripts` — Project support scripts

## Live Project

[Visit SentrixAI](https://sentrix-ai-zero-trust.vercel.app/)

## Project Purpose

SentrixAI was developed as an academic project to demonstrate how access evaluation, security monitoring, AI-assisted explanations, and audit verification can work together in one platform.

Some features require administrator permissions or configured external services.

---

**SentrixAI — Secure Today. Smarter Tomorrow.**
