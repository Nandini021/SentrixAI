import { getDeviceId } from '@/lib/device-identity';

export async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'x-device-id': getDeviceId(), ...(init?.headers ?? {}) },
    ...init,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Request failed (${response.status})`);
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

export type PersonalFileCategory =
  | 'document'
  | 'image'
  | 'video'
  | 'audio'
  | 'code'
  | 'archive'
  | 'other';

export type PersonalFile = {
  fileId: string;
  ownerId: number;
  ownerEmail: string;
  originalFilename: string;
  safeFilename: string;
  mimeType: string;
  size: number;
  sha256: string;
  category: PersonalFileCategory;
  uploadedAt: string;
  lastAccessedAt: string | null;
};

/** Persisted security context the backend resolves from the DB for this exact event. */
export type NotificationSecurityContext = {
  resolved: boolean;
  sessionId: number;
  eventType: string;
  device: string | null;
  ipAddress: string | null;
  approxLocation: string | null;
  localNetwork: boolean;
  riskScore: number | null;
  riskLevel: string | null;
  accessDecision: string | null;
  riskFactors: string[];
  timestamp: string | null;
};

export type SecurityNotification = {
  id: number;
  userId: number;
  type: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  approxLocation: string | null;
  createdAt: string;
  readAt: string | null;
  /** Server-resolved from this notification's own session/risk evaluation — not computed client-side. */
  context?: NotificationSecurityContext | null;
};

export type ActiveSession = {
  id: number;
  deviceIdentifier: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  /** Server-resolved approximate location from the session IP ("Local development environment" for loopback). */
  approxLocation?: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
};

export type LoginActivity = {
  id: number;
  eventType: string;
  ipAddress: string | null;
  deviceIdentifier: string | null;
  userAgent: string | null;
  success: string;
  reason: string | null;
  approxLocation: string | null;
  createdAt: string;
};

export type SecuritySummary = {
  activeSessions: number;
  recentLogins: number;
  recentFailedLogins: number;
  unreadNotifications: number;
  emailVerified: boolean;
  accountActive: boolean;
  accountBlocked: boolean;
};

export type UserAuth = {
  id: number;
  email: string;
  fullName: string;
  role: 'USER' | 'ADMIN';
  isEmailVerified: boolean;
  isActive: boolean;
  isBlocked: boolean;
  createdAt: string;
  lastLoginAt: string | null;
};

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export function formatDate(dateString: string): string {
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateString;
  }
}
