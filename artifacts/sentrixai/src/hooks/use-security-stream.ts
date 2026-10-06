import { useEffect, useRef, useState } from 'react';

/**
 * Live security event stream (SSE). Connects to the authenticated
 * GET /api/notifications/stream endpoint and reports connection state honestly:
 *   'connecting'    — initial connection in progress
 *   'live'          — connected; events arrive in real time
 *   'reconnecting'  — connection lost; EventSource retries automatically
 *
 * The backend only ever sends the PERSISTED event reference (kind + eventId +
 * timestamp). The hook dedupes by eventId so reconnects/catch-up replay never
 * double-fire, and exposes a bounded in-memory log of the most recent events.
 */

export type SecurityStreamState = 'connecting' | 'live' | 'reconnecting';

export type SecurityStreamEvent = {
  kind: 'notification' | 'alert' | 'incident';
  eventId: string;
  at: string;
  receivedAt: number;
};

const MAX_LOG = 50;

export function useSecurityStream(enabled: boolean): {
  state: SecurityStreamState;
  events: SecurityStreamEvent[];
  lastEvent: SecurityStreamEvent | null;
} {
  const [state, setState] = useState<SecurityStreamState>('connecting');
  const [events, setEvents] = useState<SecurityStreamEvent[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const eventsRef = useRef<SecurityStreamEvent[]>([]);

  useEffect(() => {
    if (!enabled) return;

    let es: EventSource | null = null;
    let disposed = false;
    let retryTimer: number | null = null;
    let watchdogTimer: number | null = null;
    // Liveness: any frame (ready/ping/security-event) refreshes this. The server
    // heartbeats every 25s, so silence beyond the stall window means the stream
    // is dead even when the browser never fires an error — state must say so.
    let lastFrameAt = Date.now();
    const STALL_MS = 45_000;

    const connect = () => {
      if (disposed) return;
      lastFrameAt = Date.now();
      setState((prev) => (prev === 'live' ? 'reconnecting' : prev === 'reconnecting' ? 'reconnecting' : 'connecting'));
      es = new EventSource('/api/notifications/stream', { withCredentials: true });

      es.addEventListener('ready', () => {
        if (!disposed) {
          lastFrameAt = Date.now();
          setState('live');
        }
      });

      es.addEventListener('ping', () => {
        if (!disposed) {
          lastFrameAt = Date.now();
          if (es && es.readyState === EventSource.OPEN) setState('live');
        }
      });

      es.addEventListener('security-event', (evt) => {
        if (disposed) return;
        lastFrameAt = Date.now();
        try {
          const data = JSON.parse((evt as MessageEvent).data) as {
            kind?: SecurityStreamEvent['kind'];
            eventId?: string;
            at?: string;
          };
          if (!data.eventId) return;
          // Dedupe by the persisted event id — reconnect replay never double-fires.
          if (seenIdsRef.current.has(data.eventId)) return;
          seenIdsRef.current.add(data.eventId);
          if (seenIdsRef.current.size > 500) {
            // Bound the dedupe set; oldest ids are irrelevant by then.
            seenIdsRef.current = new Set(Array.from(seenIdsRef.current).slice(-200));
          }
          const item: SecurityStreamEvent = {
            kind: data.kind ?? 'notification',
            eventId: data.eventId,
            at: data.at ?? new Date().toISOString(),
            receivedAt: Date.now(),
          };
          eventsRef.current = [item, ...eventsRef.current].slice(0, MAX_LOG);
          setEvents(eventsRef.current);
        } catch {
          // Malformed frame — ignore; the refetch path remains authoritative.
        }
      });

      es.onerror = () => {
        if (disposed) return;
        // EventSource auto-retries; reflect the honest state until it succeeds.
        setState('reconnecting');
        // A hard server kill can leave this EventSource CLOSED with no further
        // retries — the watchdog below recreates the connection.
        lastFrameAt = Math.min(lastFrameAt, Date.now() - STALL_MS);
      };
    };

    connect();

    // Watchdog: every 5s verify the EventSource is still open and frames are
    // still arriving; otherwise tear down and reconnect so the UI honestly
    // shows RECONNECTING instead of a stale LIVE state.
    watchdogTimer = window.setInterval(() => {
      if (disposed || !es) return;
      const dead = es.readyState === EventSource.CLOSED || Date.now() - lastFrameAt > STALL_MS;
      if (dead) {
        setState('reconnecting');
        es.close();
        es = null;
        connect();
      }
    }, 5_000);

    return () => {
      disposed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (watchdogTimer !== null) window.clearInterval(watchdogTimer);
      es?.close();
      setState('connecting');
    };
  }, [enabled]);

  return { state, events, lastEvent: events[0] ?? null };
}
