import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  getAdminSessionFromRequest,
  getCustomerSessionFromRequest,
} from '@/lib/auth';
import { getOrderByNumber } from '@/lib/queries';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const order = getOrderByNumber(orderNumber);
  if (!order) {
    return NextResponse.json({ error: 'الطلب غير موجود' }, { status: 404 });
  }

  const adminSession = getAdminSessionFromRequest(request);
  const customerSession = getCustomerSessionFromRequest(request);

  const isOwner =
    Boolean(customerSession?.sessionId) &&
    order.customerSessionId === customerSession!.sessionId;

  if (!adminSession && !isOwner) {
    return NextResponse.json(
      { error: 'غير مصرح بعرض هذا الطلب' },
      { status: 403 }
    );
  }

  return NextResponse.json(
    {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        customerName: order.customerName,
        roomNumber: order.roomNumber,
        subtotal: order.subtotal,
        discountTotal: order.discountTotal,
        total: order.total,
        appliedOffers: order.appliedOffers,
        notes: order.notes,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        items: order.items,
        review: order.review,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
