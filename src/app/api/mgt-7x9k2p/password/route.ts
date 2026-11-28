import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { logAuditEvent } from '@/lib/audit';
import {
  ADMIN_COOKIE_NAME,
  createAdminSession,
  requireAdminApi,
  revokeAllAdminSessions,
  shouldUseSecureCookie,
} from '@/lib/auth';
import { getDb, hashPasswordArgon2id, verifyPasswordHash } from '@/lib/db';
import { getClientIp, validateStrongPassword } from '@/lib/security';

export async function POST(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const body = (await request.json()) as {
      currentPassword?: string;
      newPassword?: string;
    };

    const currentPassword = body.currentPassword ?? '';
    const newPassword = body.newPassword ?? '';

    const policyError = validateStrongPassword(newPassword);
    if (policyError) {
      return NextResponse.json({ error: policyError }, { status: 400 });
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { error: 'كلمة المرور الجديدة لازم تكون مختلفة عن الحالية' },
        { status: 400 }
      );
    }

    const db = getDb();
    const admin = db
      .prepare(
        'SELECT id, username, display_name, role, password_hash FROM admins WHERE id = ?'
      )
      .get(auth.session.adminId) as
      | {
          id: number;
          username: string;
          display_name: string;
          role: string;
          password_hash: string;
        }
      | undefined;

    if (!admin || !verifyPasswordHash(currentPassword, admin.password_hash)) {
      logAuditEvent({
        eventType: 'password_change_failed',
        actor: auth.session.username,
        ipAddress: getClientIp(request),
        userAgent: request.headers.get('user-agent'),
      });
      return NextResponse.json(
        { error: 'كلمة المرور الحالية غير صحيحة' },
        { status: 400 }
      );
    }

    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(
      hashPasswordArgon2id(newPassword),
      admin.id
    );

    // Invalidate all existing sessions across every device, then issue a fresh regenerated session
    revokeAllAdminSessions(admin.id);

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
      eventType: 'password_changed',
      actor: admin.username,
      ipAddress: getClientIp(request),
      userAgent: request.headers.get('user-agent'),
    });

    const response = NextResponse.json({ ok: true, csrfToken });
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
      { error: 'حدث خطأ أثناء تحديث كلمة المرور' },
      { status: 500 }
    );
  }
}
