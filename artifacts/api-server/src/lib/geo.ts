/**
 * Offline IP-to-approximate-location lookup using geoip-lite.
 * geoip-lite bundles a compressed MaxMind GeoLite2 City database locally —
 * no external API calls, no account required, no outbound network traffic.
 *
 * Only city/region/country level data is returned.
 * Never returns exact coordinates or physical addresses.
 * If the IP cannot be resolved (private/loopback/unknown), returns null.
 */

let geoip: typeof import("geoip-lite") | null = null;

// Lazy-load to avoid crashing on import if the package is absent.
function getGeoip() {
  if (geoip !== null) return geoip;
  try {
    // Using require here because geoip-lite is a CommonJS package.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    geoip = require("geoip-lite") as typeof import("geoip-lite");
    return geoip;
  } catch {
    return null;
  }
}

export interface ApproxLocation {
  city: string | null;
  region: string | null;
  country: string | null;
  /** Human-readable summary, e.g. "Mumbai, Maharashtra, IN" */
  display: string;
}

const PRIVATE_RANGES = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^::1$/,
  /^fe80:/i,
];

function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, ""); // IPv4-mapped IPv6
  return PRIVATE_RANGES.some((r) => r.test(clean));
}

/**
 * Returns an approximate location for the given IP address, or null if:
 * - the IP is private/loopback (development)
 * - geoip-lite is not available
 * - the database does not contain an entry for this IP
 *
 * UI should display "Approximate location unavailable" when null is returned.
 */
export function lookupApproxLocation(ip: string): ApproxLocation | null {
  if (!ip || ip === "unknown-ip" || isPrivateIp(ip)) return null;

  const geo = getGeoip();
  if (!geo) return null;

  try {
    const clean = ip.replace(/^::ffff:/, "");
    const result = geo.lookup(clean);
    if (!result) return null;

    const city = result.city || null;
    const region = result.region || null;
    const country = result.country || null;

    const parts = [city, region, country].filter(Boolean);
    const display = parts.length > 0 ? parts.join(", ") : "Approximate location unavailable";

    return { city, region, country, display };
  } catch {
    return null;
  }
}

/**
 * Returns a compact display string for use in audit records and notifications.
 * Examples:
 *   "Mumbai, MH, IN"
 *   "Approximate location unavailable"
 */
export function approxLocationString(ip: string): string {
  const clean = ip.replace(/^::ffff:/, "");
  if (clean === "::1" || clean === "127.0.0.1") return "Local development environment";
  const loc = lookupApproxLocation(ip);
  return loc?.display ?? "Approximate location unavailable";
}
