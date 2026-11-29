import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  getCustomerSessionFromRequest,
  isSameOriginRequest,
} from '@/lib/auth';
import { submitOrderReviewInDb } from '@/lib/queries';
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
      { error: 'جلسة الزبون غير صالحة' },
      { status: 401 }
    );
  }

  try {
    const { orderNumber } = await context.params;
    const body = (await request.json()) as {
      rating?: number;
      comment?: string;
    };

    const result = submitOrderReviewInDb({
      orderNumber,
      customerSessionId: session.sessionId,
      rating: Number(body.rating ?? 5),
      comment: String(body.comment ?? ''),
    });

    if (!result.ok) {
      if (result.code === 'NOT_FOUND') {
        return NextResponse.json({ error: 'الطلب غير موجود' }, { status: 404 });
      }
      if (result.code === 'FORBIDDEN') {
        return NextResponse.json(
          { error: 'غير مسموح بتقييم طلب خاص بزبون آخر' },
          { status: 403 }
        );
      }
      if (result.code === 'NOT_DELIVERED') {
        return NextResponse.json(
          { error: 'يمكنك إضافة تقييمك فقط بعد استلام الطلب (تم التوصيل).' },
          { status: 409 }
        );
      }
      if (result.code === 'ALREADY_REVIEWED') {
        return NextResponse.json(
          { error: 'تم إرسال تقييمك لهذا الطلب مسبقاً.' },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: 'اكتب رأيك (على الأقل حرفين وبحد أقصى 500 حرف).' },
        { status: 400 }
      );
    }

    publishRealtime({ type: 'order:updated', order: result.order });

    return NextResponse.json(
      { order: { ...result.order, customerSessionId: undefined } },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: 'تعذر حفظ التقييم حالياً' },
      { status: 500 }
    );
  }
}
