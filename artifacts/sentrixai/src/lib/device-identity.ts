/**
 * Stable per-browser device identity for Zero Trust device recognition.
 *
 * Honest by design:
 * - NOT a cryptographic machine fingerprint. It is a random token generated
 *   ONCE per browser profile and persisted in localStorage, prefixed with the
 *   browser brands the browser itself reports via the standard `userAgentData`
 *   client hint (same data the Sec-CH-UA header carries).
 * - Chrome and Edge use separate profiles/storage, so each browser generates
 *   its own token — that is what makes "new device" detection work across
 *   browsers even when their Sec-CH-UA headers look similar.
 * - Nothing is invented: if the browser does not expose userAgentData, the
 *   stored token stands alone. If storage is unavailable (private mode), the
 *   token is kept in memory for the session and is intentionally less stable.
 */

const STORAGE_KEY = 'sentrixai-device-id';

let cachedId: string | null = null;

function randomToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Browser brands as self-reported by the browser (GREASE brands filtered out). */
function reportedBrands(): string {
  const userAgentData = (
    navigator as Navigator & { userAgentData?: { brands?: { brand: string; version: string }[] } }
  ).userAgentData;
  const brands = (userAgentData?.brands ?? []).filter((b) => !/Not.?A.?Brand/i.test(b.brand));
  return brands.map((b) => `${b.brand} ${b.version}`).join(', ');
}

/** Returns the stable per-browser device id sent as the `x-device-id` header. */
export function getDeviceId(): string {
  if (cachedId) return cachedId;
  if (typeof window === 'undefined') return 'sentrixai-device';

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) {
      cachedId = stored;
      return cachedId;
    }
    const brands = reportedBrands();
    const id = brands ? `${brands} :: ${randomToken()}` : randomToken();
    window.localStorage.setItem(STORAGE_KEY, id);
    cachedId = id;
    return id;
  } catch {
    // Storage unavailable (e.g. private mode): session-stable fallback only.
    const w = window as typeof window & { __sentrixaiDeviceId?: string };
    w.__sentrixaiDeviceId ||= randomToken();
    return w.__sentrixaiDeviceId;
  }
}
