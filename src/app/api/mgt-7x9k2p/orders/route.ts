import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { requireAdminApi } from '@/lib/auth';
import { getAdminStats, listOrders } from '@/lib/queries';

export async function GET(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: false });
  if (!auth.ok) return auth.response;

  const status = request.nextUrl.searchParams.get('status') ?? 'all';
  const search = request.nextUrl.searchParams.get('search') ?? '';
  const orders = listOrders({ status, search });
  const stats = getAdminStats();

  return NextResponse.json(
    { orders, stats },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
