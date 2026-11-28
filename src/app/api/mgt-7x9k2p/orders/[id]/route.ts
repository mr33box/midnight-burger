import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { logAuditEvent } from '@/lib/audit';
import { requireAdminApi } from '@/lib/auth';
import { updateOrderStatusInDb } from '@/lib/queries';
import { publishRealtime } from '@/lib/realtime';
import { getClientIp } from '@/lib/security';
import type { OrderStatus } from '@/lib/types';

const VALID_STATUSES: OrderStatus[] = [
  'new',
  'accepted',
  'preparing',
  'ready',
  'delivered',
  'rejected',
  'cancelled',
];

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const orderId = Number.parseInt(id, 10);
  if (Number.isNaN(orderId)) {
    return NextResponse.json({ error: 'معرف الطلب غير صالح' }, { status: 400 });
  }

  const body = (await request.json()) as { status?: OrderStatus };
  if (!body.status || !VALID_STATUSES.includes(body.status)) {
    return NextResponse.json({ error: 'حالة الطلب غير صالحة' }, { status: 400 });
  }

  const updated = updateOrderStatusInDb(orderId, body.status);
  if (!updated) {
    return NextResponse.json({ error: 'الطلب غير موجود' }, { status: 404 });
  }

  logAuditEvent({
    eventType: 'order_status_updated',
    actor: auth.session.username,
    ipAddress: getClientIp(request),
    userAgent: request.headers.get('user-agent'),
    details: { orderId, orderNumber: updated.orderNumber, status: body.status },
  });

  publishRealtime({ type: 'order:updated', order: updated });
  return NextResponse.json({ order: updated });
}
