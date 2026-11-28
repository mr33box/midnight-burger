import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  CUSTOMER_COOKIE_NAME,
  createCustomerSessionToken,
  getCustomerSessionFromRequest,
  shouldUseSecureCookie,
} from '@/lib/auth';
import { listCustomerOrders } from '@/lib/queries';

export async function GET(request: NextRequest) {
  const existing = getCustomerSessionFromRequest(request);
  if (!existing) {
    const issued = createCustomerSessionToken();
    const res = NextResponse.json(
      { orders: [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set(CUSTOMER_COOKIE_NAME, issued.token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 90,
      secure: shouldUseSecureCookie(request),
    });
    return res;
  }

  const orders = listCustomerOrders(existing.sessionId).map((o) => ({
    ...o,
    customerSessionId: undefined,
  }));

  return NextResponse.json(
    { orders },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
