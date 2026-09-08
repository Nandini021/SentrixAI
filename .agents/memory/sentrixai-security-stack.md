---
name: SentrixAI security stack
description: Durable constraints and decisions for the SentrixAI security operations product.
---

The product must keep security decisions server-authoritative: the UI reads persisted alerts, incidents, risk evaluations, blocks, and audit-chain records rather than inventing operational events locally.

**Why:** A local-only dashboard can look complete while bypassing authentication, authorization, model execution, and evidence integrity.

**How to apply:** New detection, response, intelligence, compliance, and copilot features should expose validated server routes, persist meaningful state, append audit records for security actions, and render explicit unavailable/configuration states instead of fabricated external or AI data.