import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { logAuditEvent } from '@/lib/audit';
import {
  ADMIN_COOKIE_NAME,
  requireAdminApi,
  revokeAdminSessionByToken,
} from '@/lib/auth';
import { getClientIp } from '@/lib/security';

export async function POST(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) {
    return auth.response;
  }

  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  revokeAdminSessionByToken(token);

  logAuditEvent({
    eventType: 'logout',
    actor: auth.session.username,
    ipAddress: getClientIp(request),
    userAgent: request.headers.get('user-agent'),
  });

  const response = NextResponse.json({ ok: true });
  response.cookies.delete(ADMIN_COOKIE_NAME);
  return response;
}
