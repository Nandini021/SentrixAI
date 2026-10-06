import type { EvidenceFinding, EvidenceIndicator, EvidenceTimelineEvent, RiskLevel } from "@workspace/db";

export interface LogAnalysisResult {
  riskScore: number;
  riskLevel: RiskLevel;
  summary: string;
  findings: EvidenceFinding[];
  indicators: EvidenceIndicator[];
  eventTimeline: EvidenceTimelineEvent[];
  recommendedActions: string[];
}

const IPV4_REGEX = /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g;
const USERNAME_REGEX = /(?:user(?:name)?|account|for\s+(?:invalid\s+user\s+)?|auth\s+failed\s+for\s+)["':=\s]*([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+|[a-zA-Z0-9._-]{3,32})/gi;
const FAILED_AUTH_PATTERNS = /(?:failed|failure|invalid\s+(?:password|credentials|user)|access\s+denied|forbidden|unauthorized|401|403|bad\s+login)/i;
const SUCCESS_AUTH_PATTERNS = /(?:accepted|success|successful|authorized|200\s+ok|login\s+succeeded)/i;

export function analyzeEvidenceContent(
  filename: string,
  buffer: Buffer,
  mimeType: string
): LogAnalysisResult {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  const isBinary =
    ["exe", "dll", "bin", "elf", "so", "sys", "msi", "dmg"].includes(ext) ||
    mimeType.includes("application/octet-stream") ||
    mimeType.includes("application/x-msdownload");

  if (isBinary) {
    return analyzeStaticBinary(filename, buffer);
  }

  const text = buffer.toString("utf8");
  return analyzeTextOrLog(filename, text);
}

function analyzeStaticBinary(filename: string, buffer: Buffer): LogAnalysisResult {
  const magic = buffer.subarray(0, 4).toString("hex");
  let format = "Unknown binary";
  if (magic.startsWith("4d5a")) format = "Windows PE executable (MZ)";
  else if (magic.startsWith("7f454c46")) format = "Linux ELF binary";
  else if (magic.startsWith("cafebabe") || magic.startsWith("feedface")) format = "Mach-O binary";

  return {
    riskScore: 65,
    riskLevel: "HIGH",
    summary: `Static binary analysis completed for "${filename}". Format: ${format}. Zero Trust security policy enforces strict execution prohibition.`,
    findings: [
      {
        title: "Executable Binary Stored",
        detail: `File matches binary header (${format}). Static inspection performed without execution.`,
        severity: "High",
        count: 1,
      },
      {
        title: "Containment Policy Active",
        detail: "Automated safe containment: uploaded binary code is strictly quarantined and execution is disabled.",
        severity: "Info",
        count: 1,
      },
    ],
    indicators: [
      { type: "FORMAT", value: format },
      { type: "SIZE", value: `${buffer.length} bytes` },
    ],
    eventTimeline: [
      {
        timestamp: new Date().toISOString(),
        event: `Static binary inspection completed for ${filename}`,
        status: "QUARANTINED",
      },
    ],
    recommendedActions: [
      "Preserve evidence file in private secure vault.",
      "Review source origin and submit hash to threat intelligence if an external provider is configured.",
      "Do not attempt to execute or decompress binary on operational hosts.",
    ],
  };
}

function analyzeTextOrLog(filename: string, text: string): LogAnalysisResult {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const totalLines = lines.length;

  const ipCounts = new Map<string, number>();
  const userCounts = new Map<string, number>();
  let failedAuthCount = 0;
  let successAuthCount = 0;
  let accessDeniedCount = 0;
  const timeline: EvidenceTimelineEvent[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Extract IPs
    const ips = line.match(IPV4_REGEX) || [];
    for (const ip of ips) {
      if (ip !== "127.0.0.1" && ip !== "0.0.0.0") {
        ipCounts.set(ip, (ipCounts.get(ip) || 0) + 1);
      }
    }

    // Extract Usernames
    let userMatch: RegExpExecArray | null;
    USERNAME_REGEX.lastIndex = 0;
    while ((userMatch = USERNAME_REGEX.exec(line)) !== null) {
      const u = userMatch[1].trim();
      if (u.length > 2 && !/^(?:the|and|for|from|with|host|port|type|log|info|warn|error)$/i.test(u)) {
        userCounts.set(u, (userCounts.get(u) || 0) + 1);
      }
    }

    // Failure / Success counts
    const isFailed = FAILED_AUTH_PATTERNS.test(line);
    const isSuccess = SUCCESS_AUTH_PATTERNS.test(line);
    if (isFailed) {
      failedAuthCount++;
      if (line.includes("403") || /denied|forbidden/i.test(line)) accessDeniedCount++;
    } else if (isSuccess) {
      successAuthCount++;
    }

    // Capture timeline events (first 25 meaningful events)
    if (timeline.length < 25 && (isFailed || isSuccess || ips.length > 0)) {
      const timestampMatch = line.match(/\b(?:\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}|\w{3}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\b/);
      timeline.push({
        timestamp: timestampMatch ? timestampMatch[0] : new Date().toISOString(),
        event: line.slice(0, 160),
        ip: ips[0] || undefined,
        status: isFailed ? "FAILED" : isSuccess ? "SUCCESS" : "LOG_ENTRY",
      });
    }
  }

  // Determine top indicators
  const sortedIps = Array.from(ipCounts.entries()).sort((a, b) => b[1] - a[1]);
  const sortedUsers = Array.from(userCounts.entries()).sort((a, b) => b[1] - a[1]);
  const primaryIp = sortedIps[0]?.[0];

  const findings: EvidenceFinding[] = [];
  let riskScore = 15;
  const recommendedActions: string[] = [];

  if (failedAuthCount >= 5) {
    riskScore += 45;
    findings.push({
      title: "Repeated Authentication Failures",
      detail: `Detected ${failedAuthCount} failed login attempts in ${totalLines} total log events.`,
      severity: failedAuthCount > 20 ? "Critical" : "High",
      count: failedAuthCount,
    });
    if (primaryIp && sortedIps[0][1] >= 4) {
      riskScore += 25;
      findings.push({
        title: "Concentrated Source IP Anomaly",
        detail: `IP address ${primaryIp} generated ${sortedIps[0][1]} events in this sample.`,
        severity: "Critical",
        count: sortedIps[0][1],
      });
      recommendedActions.push(`Investigate IP ${primaryIp} in Threat Intelligence.`);
      recommendedActions.push(`Consider automated containment/blocking for source IP ${primaryIp}.`);
    }
  }

  if (userCounts.size >= 3 && failedAuthCount >= 5) {
    riskScore += 15;
    findings.push({
      title: "Multi-Account Target Pattern",
      detail: `${userCounts.size} distinct user accounts were targeted in authentication events.`,
      severity: "High",
      count: userCounts.size,
    });
    recommendedActions.push("Verify password policy and audit recent successful logins for targeted accounts.");
  }

  if (accessDeniedCount >= 3) {
    riskScore += 20;
    findings.push({
      title: "Unauthorized Resource Access Spikes",
      detail: `${accessDeniedCount} authorization refusals (HTTP 403 / Access Denied) were observed.`,
      severity: "High",
      count: accessDeniedCount,
    });
    recommendedActions.push("Review access control rules and audit resource ownership permissions.");
  }

  if (findings.length === 0) {
    findings.push({
      title: "Standard Operational Telemetry",
      detail: `Parsed ${totalLines} log lines. No anomalous authentication clusters or high-frequency failures identified.`,
      severity: "Low",
      count: totalLines,
    });
    recommendedActions.push("Continue continuous Zero Trust baseline monitoring.");
  }

  const boundedScore = Math.min(100, Math.max(0, riskScore));
  const riskLevel: RiskLevel =
    boundedScore >= 80 ? "CRITICAL" : boundedScore >= 60 ? "HIGH" : boundedScore >= 30 ? "MEDIUM" : "LOW";

  const indicators: EvidenceIndicator[] = [];
  for (const [ip, count] of sortedIps.slice(0, 5)) {
    indicators.push({ type: "IP", value: ip, count });
  }
  for (const [user, count] of sortedUsers.slice(0, 5)) {
    indicators.push({ type: "ACCOUNT", value: user, count });
  }

  const summary =
    failedAuthCount >= 5
      ? `Analysis of ${filename} revealed ${failedAuthCount} authentication failures with high concentration from ${primaryIp || "external source"}. Risk score: ${boundedScore}/100.`
      : `Log analysis of ${filename} processed ${totalLines} events. No malicious brute-force patterns identified. Risk score: ${boundedScore}/100.`;

  return {
    riskScore: boundedScore,
    riskLevel,
    summary,
    findings,
    indicators,
    eventTimeline: timeline,
    recommendedActions,
  };
}
