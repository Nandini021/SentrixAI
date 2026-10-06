/**
 * Minimal in-process event bus for real-time security event fan-out.
 *
 * Scope: this process only (single-node demo deployment). Events are emitted
 * exclusively AFTER their real database record (notification / alert / risk
 * evaluation) has been persisted — the bus carries references to real records,
 * never synthetic ones.
 */

export type SecurityEventKind =
  | "notification"
  | "alert"
  | "incident";

export interface SecurityEventPayload {
  kind: SecurityEventKind;
  /** Target user for user-scoped events; null/omitted for admin-scope events. */
  userId: number | null;
  /** Persisted record id used by clients for reconnect deduplication. */
  eventId: string;
  /** Monotonic sequence for Last-Event-ID support. */
  seq: number;
  /** When the underlying record was created. */
  at: string;
}

type Listener = (payload: SecurityEventPayload) => void;

let seqCounter = 0;
const listeners = new Set<Listener>();

export function subscribeSecurityEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Publishes an event to all connected SSE subscribers. Fire-and-forget. */
export function publishSecurityEvent(payload: Omit<SecurityEventPayload, "seq">): void {
  seqCounter += 1;
  const event: SecurityEventPayload = { ...payload, seq: seqCounter };
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // A broken subscriber must never break the security pipeline.
    }
  }
}

/** Current sequence counter (used as the SSE Last-Event-ID watermark). */
export function currentSecurityEventSeq(): number {
  return seqCounter;
}
