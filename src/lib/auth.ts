import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getDb } from './db';
import { getClientIp } from './security';

export const ADMIN_COOKIE_NAME = 'mb_admin_session';
export const CUSTOMER_COOKIE_NAME = 'mb_customer_session';

// Non-obvious admin portal path (customizable via ADMIN_ROUTE_SLUG env var? Next App Router segment is /mgt-7x9k2p)
export const ADMIN_BASE_PATH = '/mgt-7x9k2p';
export const ADMIN_API_BASE = '/api/mgt-7x9k2p';

const ADMIN_INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const ADMIN_ABSOLUTE_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const CUSTOMER_SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export interface AdminSessionRecord {
  sessionIdHash: string;
  adminId: number;
  username: string;
  displayName: string;
  role: string;
  csrfToken: string;
}

export interface CustomerSessionPayload {
  sessionId: string;
  exp: number;
}

declare global {
  var __midnightBurgerSessionSecret: string | undefined;
}

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) {
    return process.env.SESSION_SECRET;
  }
  if (globalThis.__midnightBurgerSessionSecret) {
    return globalThis.__midnightBurgerSessionSecret;
  }
  const secretPath = path.join(process.cwd(), 'data', '.session-secret');
  fs.mkdirSync(path.dirname(secretPath), { recursive: true });
  if (fs.existsSync(secretPath)) {
    const existing = fs.readFileSync(secretPath, 'utf8').trim();
    if (existing.length >= 32) {
      globalThis.__midnightBurgerSessionSecret = existing;
      return existing;
    }
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretPath, generated, { mode: 0o600 });
  globalThis.__midnightBurgerSessionSecret = generated;
  return generated;
}

function signValue(domain: 'admin' | 'customer', value: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${domain}:${value}`)
    .digest('base64url');
}

function hashSessionId(rawSessionId: string): string {
  return crypto.createHash('sha256').update(rawSessionId).digest('hex');
}

function verifySignedRawId(
  domain: 'admin' | 'customer',
  token: string | undefined | null
): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [rawId, providedSig] = parts;
  if (!rawId || !providedSig) return null;

  const expectedSig = signValue(domain, rawId);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return rawId;
}

/**
 * Creates a brand-new server-managed session in SQLite (session ID regeneration on login).
 */
export function createAdminSession(
  admin: { id: number; username: string; displayName: string; role: string },
  request: Request
): { cookieToken: string; csrfToken: string } {
  const db = getDb();
  const rawSessionId = crypto.randomBytes(32).toString('base64url');
  const idHash = hashSessionId(rawSessionId);
  const csrfToken = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  const expiresAt = now + ADMIN_ABSOLUTE_TTL_MS;

  // Prune expired sessions opportunistically
  db.prepare(
    'DELETE FROM admin_sessions WHERE expires_at < ? OR last_activity_at < ?'
  ).run(now, now - ADMIN_INACTIVITY_TIMEOUT_MS);

  db.prepare(
    `INSERT INTO admin_sessions (
      id_hash, admin_id, csrf_token, ip_address, user_agent,
      created_at, last_activity_at, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    idHash,
    admin.id,
    csrfToken,
    getClientIp(request),
    (request.headers.get('user-agent') ?? '').slice(0, 240),
    now,
    now,
    expiresAt
  );

  const sig = signValue('admin', rawSessionId);
  return {
    cookieToken: `${rawSessionId}.${sig}`,
    csrfToken,
  };
}

function lookupAndRefreshAdminSession(
  cookieToken: string | undefined | null
): AdminSessionRecord | null {
  const rawId = verifySignedRawId('admin', cookieToken);
  if (!rawId) return null;

  const idHash = hashSessionId(rawId);
  const db = getDb();
  const now = Date.now();

  const row = db
    .prepare(
      `SELECT s.id_hash, s.admin_id, s.csrf_token, s.last_activity_at, s.expires_at,
              a.username, a.display_name, a.role
       FROM admin_sessions s
       JOIN admins a ON a.id = s.admin_id
       WHERE s.id_hash = ?`
    )
    .get(idHash) as
    | {
        id_hash: string;
        admin_id: number;
        csrf_token: string;
        last_activity_at: number;
        expires_at: number;
        username: string;
        display_name: string;
        role: string;
      }
    | undefined;

  if (!row) return null;

  const isExpired =
    row.expires_at < now ||
    now - row.last_activity_at > ADMIN_INACTIVITY_TIMEOUT_MS;

  if (isExpired) {
    db.prepare('DELETE FROM admin_sessions WHERE id_hash = ?').run(idHash);
    return null;
  }

  // Sliding 30-minute inactivity timeout update
  db.prepare(
    'UPDATE admin_sessions SET last_activity_at = ? WHERE id_hash = ?'
  ).run(now, idHash);

  return {
    sessionIdHash: row.id_hash,
    adminId: Number(row.admin_id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: String(row.role),
    csrfToken: String(row.csrf_token),
  };
}

export async function getAdminSession(): Promise<AdminSessionRecord | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return lookupAndRefreshAdminSession(token);
}

export function getAdminSessionFromRequest(
  request: NextRequest
): AdminSessionRecord | null {
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return lookupAndRefreshAdminSession(token);
}

export function revokeAdminSessionByToken(
  cookieToken: string | undefined | null
): void {
  const rawId = verifySignedRawId('admin', cookieToken);
  if (!rawId) return;
  const db = getDb();
  db.prepare('DELETE FROM admin_sessions WHERE id_hash = ?').run(
    hashSessionId(rawId)
  );
}

export function revokeAllAdminSessions(adminId: number): void {
  const db = getDb();
  db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(adminId);
}

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host =
    request.headers.get('x-forwarded-host') ?? request.headers.get('host');

  if (!origin) {
    // Allow non-browser or same-origin calls with matching referer if present
    const referer = request.headers.get('referer');
    if (!referer || !host) return true;
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }

  try {
    const originHost = new URL(origin).host;
    if (host && originHost === host) return true;
    const allowedExtra = (process.env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return allowedExtra.includes(origin) || allowedExtra.includes(originHost);
  } catch {
    return false;
  }
}

export type AdminApiAuthResult =
  | { ok: true; session: AdminSessionRecord }
  | { ok: false; response: NextResponse };

/**
 * Protects every admin API endpoint:
 * - Unauthenticated -> 401
 * - Authenticated non-admin (e.g. customer session or insufficient role) -> 403
 * - Missing/invalid CSRF token or cross-origin mutation -> 403
 */
export function requireAdminApi(
  request: NextRequest,
  options: { csrf?: boolean } = {}
): AdminApiAuthResult {
  const adminSession = getAdminSessionFromRequest(request);

  if (!adminSession) {
    // Distinguish authenticated non-admin (customer) from completely unauthenticated
    const customerSession = getCustomerSessionFromRequest(request);
    if (customerSession) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'ممنوع: صلاحيات المدير مطلوبة' },
          { status: 403 }
        ),
      };
    }
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'غير مصرح: يرجى تسجيل الدخول' },
        { status: 401 }
      ),
    };
  }

  if (adminSession.role !== 'admin' && adminSession.role !== 'owner') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'ممنوع: صلاحيات غير كافية' },
        { status: 403 }
      ),
    };
  }

  const method = request.method.toUpperCase();
  const isStateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  const checkCsrf = options.csrf ?? isStateChanging;

  if (checkCsrf) {
    if (!isSameOriginRequest(request)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'مرفوض: طلب خارج النطاق المسموح (Origin)' },
          { status: 403 }
        ),
      };
    }

    const headerToken = request.headers.get('x-csrf-token') ?? '';
    const a = Buffer.from(headerToken, 'utf8');
    const b = Buffer.from(adminSession.csrfToken, 'utf8');
    if (a.length === 0 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'مرفوض: رمز الحماية CSRF غير صالح' },
          { status: 403 }
        ),
      };
    }
  }

  return { ok: true, session: adminSession };
}

// --- Customer Signed Session Helpers ---

export function createCustomerSessionToken(
  sessionId: string = crypto.randomUUID()
): { token: string; sessionId: string } {
  const payload: CustomerSessionPayload = {
    sessionId,
    exp: Date.now() + CUSTOMER_SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = signValue('customer', payloadB64);
  return { token: `${payloadB64}.${sig}`, sessionId };
}

export function verifyCustomerSessionToken(
  token: string | undefined | null
): CustomerSessionPayload | null {
  const payloadB64 = verifySignedRawId('customer', token);
  if (!payloadB64) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as CustomerSessionPayload;
    if (!decoded.sessionId || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function getCustomerSession(): Promise<CustomerSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value;
  return verifyCustomerSessionToken(token);
}

export function getCustomerSessionFromRequest(
  request: NextRequest
): CustomerSessionPayload | null {
  const token = request.cookies.get(CUSTOMER_COOKIE_NAME)?.value;
  return verifyCustomerSessionToken(token);
}

export function isHttpsRequest(request: Request): boolean {
  return (
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.url.startsWith('https://')
  );
}

export function shouldUseSecureCookie(request: Request): boolean {
  if (isHttpsRequest(request)) return true;
  if (process.env.NODE_ENV === 'production') {
    return process.env.ALLOW_INSECURE_LOCAL_HTTP !== 'true';
  }
  return false;
}
