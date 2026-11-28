import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  checkLoginRateLimit,
  logAuditEvent,
  recordFailedLoginAttempt,
  resetLoginAttempts,
  verifyTurnstileToken,
} from '@/lib/audit';
import {
  ADMIN_COOKIE_NAME,
  createAdminSession,
  isSameOriginRequest,
  shouldUseSecureCookie,
} from '@/lib/auth';
import { getDb, verifyPasswordHash } from '@/lib/db';
import { getClientIp } from '@/lib/security';

// Precomputed dummy Argon2id hash to keep response timing uniform when username does not exist
const DUMMY_ARGON2ID_HASH =
  '$argon2id$v=19$m=65536,t=3,p=1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const ua = request.headers.get('user-agent') ?? '';

  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: 'مرفوض: طلب خارج النطاق المسموح' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      username?: string;
      password?: string;
      turnstileToken?: string;
    };

    const username = body.username?.trim() ?? '';
    const password = body.password ?? '';

    if (!username || !password) {
      return NextResponse.json(
        { error: 'بيانات الدخول غير صحيحة' },
        { status: 400 }
      );
    }

    const rate = checkLoginRateLimit(ip, username);
    if (!rate.allowed) {
      logAuditEvent({
        eventType: 'login_rate_limited',
        actor: username,
        ipAddress: ip,
        userAgent: ua,
        details: { retryAfterSeconds: rate.retryAfterSeconds },
      });
      return NextResponse.json(
        {
          error: `تم تجاوز عدد المحاولات المسموح بها. يرجى الانتظار ${rate.retryAfterSeconds} ثانية.`,
          retryAfterSeconds: rate.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rate.retryAfterSeconds) },
        }
      );
    }

    const turnstileOk = await verifyTurnstileToken(body.turnstileToken, ip);
    if (!turnstileOk) {
      logAuditEvent({
        eventType: 'login_turnstile_failed',
        actor: username,
        ipAddress: ip,
        userAgent: ua,
      });
      return NextResponse.json(
        { error: 'فشل التحقق الأمني، أعد المحاولة' },
        { status: 403 }
      );
    }

    const db = getDb();
    const admin = db
      .prepare(
        'SELECT id, username, display_name, role, password_hash FROM admins WHERE username = ?'
      )
      .get(username) as
      | {
          id: number;
          username: string;
          display_name: string;
          role: string;
          password_hash: string;
        }
      | undefined;

    const hashToCheck = admin ? admin.password_hash : DUMMY_ARGON2ID_HASH;
    const valid = verifyPasswordHash(password, hashToCheck) && Boolean(admin);

    if (!valid || !admin) {
      const failure = recordFailedLoginAttempt(ip, username);
      logAuditEvent({
        eventType: 'login_failed',
        actor: username,
        ipAddress: ip,
        userAgent: ua,
        details: {
          failedCount: failure.failedCount,
          locked: failure.locked,
          retryAfterSeconds: failure.retryAfterSeconds,
        },
      });

      if (failure.locked) {
        return NextResponse.json(
          {
            error: `بيانات الدخول غير صحيحة. تم تفعيل مهلة انتظار (${failure.retryAfterSeconds} ثانية).`,
            retryAfterSeconds: failure.retryAfterSeconds,
          },
          {
            status: 429,
            headers: { 'Retry-After': String(failure.retryAfterSeconds) },
          }
        );
      }

      return NextResponse.json(
        { error: 'بيانات الدخول غير صحيحة' },
        { status: 401 }
      );
    }

    resetLoginAttempts(ip, username);

    const { cookieToken, csrfToken } = createAdminSession(
      {
        id: admin.id,
        username: admin.username,
        displayName: admin.display_name,
        role: admin.role,
      },
      request
    );

    logAuditEvent({
      eventType: 'login_success',
      actor: admin.username,
      ipAddress: ip,
      userAgent: ua,
      details: { role: admin.role },
    });

    const response = NextResponse.json({
      admin: {
        id: admin.id,
        username: admin.username,
        displayName: admin.display_name,
        role: admin.role,
      },
      csrfToken,
    });

    response.cookies.set(ADMIN_COOKIE_NAME, cookieToken, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 8,
      secure: shouldUseSecureCookie(request),
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: 'تعذر تسجيل الدخول حالياً' },
      { status: 500 }
    );
  }
}
