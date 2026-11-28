import { getDb } from './db';

const MAX_FAILED_BEFORE_COOLDOWN = 5;
// Progressive cooldowns in seconds after 5 consecutive failures
const COOLDOWN_STEPS_SECONDS = [30, 120, 300, 900]; // 30s, 2m, 5m, 15m

export interface RateLimitCheck {
  allowed: boolean;
  retryAfterSeconds: number;
  failedCount: number;
}

function getAttemptKey(ip: string, username: string): string {
  return `${ip}::${username.trim().toLowerCase()}`;
}

export function checkLoginRateLimit(
  ip: string,
  username: string
): RateLimitCheck {
  const db = getDb();
  const key = getAttemptKey(ip, username);
  const now = Date.now();

  const row = db
    .prepare(
      'SELECT failed_count, locked_until FROM login_attempts WHERE attempt_key = ?'
    )
    .get(key) as
    | { failed_count: number; locked_until: number | null }
    | undefined;

  // Also check aggregate IP-only rate limit to stop username-spraying brute force
  const ipKey = `ip::${ip}`;
  const ipRow = db
    .prepare(
      'SELECT failed_count, locked_until FROM login_attempts WHERE attempt_key = ?'
    )
    .get(ipKey) as
    | { failed_count: number; locked_until: number | null }
    | undefined;

  const lockA = row?.locked_until ?? 0;
  const lockB = ipRow?.locked_until ?? 0;
  const maxLockedUntil = Math.max(lockA, lockB);

  if (maxLockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)),
      failedCount: Math.max(row?.failed_count ?? 0, ipRow?.failed_count ?? 0),
    };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    failedCount: row?.failed_count ?? 0,
  };
}

export function recordFailedLoginAttempt(
  ip: string,
  username: string
): { locked: boolean; retryAfterSeconds: number; failedCount: number } {
  const db = getDb();
  const now = Date.now();
  const keys = [getAttemptKey(ip, username), `ip::${ip}`];

  let maxCooldown = 0;
  let maxCount = 0;

  for (const key of keys) {
    const isIpWide = key.startsWith('ip::');
    const threshold = isIpWide
      ? MAX_FAILED_BEFORE_COOLDOWN * 2
      : MAX_FAILED_BEFORE_COOLDOWN;

    const existing = db
      .prepare(
        'SELECT failed_count, last_attempt_at FROM login_attempts WHERE attempt_key = ?'
      )
      .get(key) as
      | { failed_count: number; last_attempt_at: number }
      | undefined;

    // Reset counter if last failure was over 2 hours ago
    const resetWindowMs = 2 * 60 * 60 * 1000;
    const prevCount =
      existing && now - existing.last_attempt_at < resetWindowMs
        ? Number(existing.failed_count)
        : 0;
    const nextCount = prevCount + 1;

    let lockedUntil: number | null = null;
    if (nextCount >= threshold) {
      const overage = nextCount - threshold;
      const stepIdx = Math.min(overage, COOLDOWN_STEPS_SECONDS.length - 1);
      const cooldownSec = COOLDOWN_STEPS_SECONDS[stepIdx];
      lockedUntil = now + cooldownSec * 1000;
      maxCooldown = Math.max(maxCooldown, cooldownSec);
    }

    db.prepare(
      `INSERT INTO login_attempts (attempt_key, failed_count, last_attempt_at, locked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(attempt_key) DO UPDATE SET
         failed_count = excluded.failed_count,
         last_attempt_at = excluded.last_attempt_at,
         locked_until = excluded.locked_until`
    ).run(key, nextCount, now, lockedUntil);

    if (!isIpWide) maxCount = nextCount;
  }

  return {
    locked: maxCooldown > 0,
    retryAfterSeconds: maxCooldown,
    failedCount: maxCount,
  };
}

export function resetLoginAttempts(ip: string, username: string): void {
  const db = getDb();
  db.prepare('DELETE FROM login_attempts WHERE attempt_key = ?').run(
    getAttemptKey(ip, username)
  );
  db.prepare('DELETE FROM login_attempts WHERE attempt_key = ?').run(
    `ip::${ip}`
  );
}

/**
 * Logs administrative & authentication activity without ever storing passwords or tokens.
 */
export function logAuditEvent(params: {
  eventType: string;
  actor: string;
  ipAddress: string;
  userAgent?: string | null;
  details?: Record<string, unknown>;
}): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (event_type, actor, ip_address, user_agent, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      params.eventType,
      params.actor,
      params.ipAddress,
      (params.userAgent ?? '').slice(0, 240),
      JSON.stringify(params.details ?? {}),
      new Date().toISOString()
    );
  } catch {
    // Never crash core operations if audit insert fails
  }
}

export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    // Turnstile is optional — only enforced when configured via env
    return true;
  }
  if (!token || token.trim().length === 0) {
    return false;
  }

  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token.trim());
    form.set('remoteip', remoteIp);

    const res = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}
