import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  getCustomerSessionFromRequest,
  isSameOriginRequest,
} from '@/lib/auth';
import { cancelCustomerOrderInDb } from '@/lib/queries';
import { publishRealtime } from '@/lib/realtime';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderNumber: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'طلب مرفوض' }, { status: 403 });
  }
  const session = getCustomerSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: 'جلسة الزبون غير صالحة لإلغاء الطلب' },
      { status: 401 }
    );
  }

  const { orderNumber } = await context.params;
  const result = cancelCustomerOrderInDb(orderNumber, session.sessionId);

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      return NextResponse.json({ error: 'الطلب غير موجود' }, { status: 404 });
    }
    if (result.code === 'FORBIDDEN') {
      return NextResponse.json(
        { error: 'غير مسموح بإلغاء طلب خاص بزبون آخر' },
        { status: 403 }
      );
    }
    return NextResponse.json(
      {
        error:
          'ما تقدرش تلغي الطلب درك لأن الإدارة قبلاتو ولا راهو قيد التحضير',
      },
      { status: 409 }
    );
  }

  publishRealtime({
    type: 'order:updated',
    order: result.order,
    cancelledByCustomer: true,
  });

  return NextResponse.json({
    order: { ...result.order, customerSessionId: undefined },
  });
}
