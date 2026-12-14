import { isIP } from 'node:net';

/**
 * The address of the person making a request, for rate limits and the agency lockout.
 *
 * `trustedHops` is how many reverse proxies sit between the internet and this server (0 = none, connect directly).
 * Each proxy appends the address it saw to X-Forwarded-For, so with N trusted proxies the real client is the Nth entry
 * from the END of the list. Entries further left were written by the client and can be anything, so they are never used.
 * If the header is missing, too short or not an IP address, the socket address is used.
 */
export function resolveClientIp(forwardedFor: string | string[] | undefined, socketAddress: string | undefined, trustedHops: number): string {
  const fallback = socketAddress || 'unknown';
  if (!(trustedHops >= 1)) return fallback;
  const raw = Array.isArray(forwardedFor) ? forwardedFor.join(',') : forwardedFor ?? '';
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length < trustedHops) return fallback;
  const candidate = parts[parts.length - trustedHops];
  return isIP(candidate) ? candidate : fallback;
}

/** Reads TRUST_PROXY: "1" or "true" = one proxy, "2" = two proxies, anything else = none. Capped at 5. */
export function parseTrustProxy(v: string | undefined): number {
  if (!v) return 0;
  if (v === 'true') return 1;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, 5) : 0;
}
