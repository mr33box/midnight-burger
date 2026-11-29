import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  CUSTOMER_COOKIE_NAME,
  createCustomerSessionToken,
  getCustomerSessionFromRequest,
  isSameOriginRequest,
  shouldUseSecureCookie,
} from '@/lib/auth';
import { computeRestaurantStatus } from '@/lib/hours';
import { publishRealtime } from '@/lib/realtime';
import {
  createOrderInDb,
  getRestaurantSettings,
  listIngredients,
  listProducts,
} from '@/lib/queries';
import { isValidAlgerianPhone, normalizeAlgerianPhone } from '@/lib/security';
import type { CartItemInput } from '@/lib/types';

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: 'مرفوض: طلب غير صالح' },
      { status: 403 }
    );
  }
  try {
    const body = (await request.json()) as {
      customer?: { name?: string; roomNumber?: string; phone?: string };
      items?: CartItemInput[];
      notes?: string;
    };

    const settings = getRestaurantSettings();
    const status = computeRestaurantStatus(settings);
    if (!status.isOpen) {
      return NextResponse.json(
        {
          error:
            status.reason ||
            'المطعم غير متاح حالياً، ما نقدروش نستقبلو الطلبات درك.',
          status,
        },
        { status: 403 }
      );
    }

    const name = body.customer?.name?.trim() ?? '';
    const roomNumber = body.customer?.roomNumber?.trim() ?? '';
    const rawPhone = body.customer?.phone ?? '';
    const phone = normalizeAlgerianPhone(rawPhone);

    if (name.length < 2) {
      return NextResponse.json(
        { error: 'من فضلك اكتب اسمك الصحيح.' },
        { status: 400 }
      );
    }
    if (roomNumber.length < 1) {
      return NextResponse.json(
        { error: 'رقم الغرفة إجباري للتوصيل.' },
        { status: 400 }
      );
    }
    if (!isValidAlgerianPhone(phone)) {
      return NextResponse.json(
        {
          error:
            'رقم الهاتف إجباري ولازم يكون رقم جزائري صحيح من 10 أرقام يبدأ بـ 05 أو 06 أو 07.',
        },
        { status: 400 }
      );
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: 'السلة تاعك فارغة، زيد برغر قبل تأكيد الطلب.' },
        { status: 400 }
      );
    }

    const sanitizedItems: CartItemInput[] = body.items
      .filter(
        (i) =>
          Number.isInteger(i.productId) &&
          i.productId > 0 &&
          Number.isInteger(i.quantity) &&
          i.quantity > 0 &&
          i.quantity <= 50
      )
      .map((i) => ({
        id: String(i.id ?? ''),
        productId: i.productId,
        quantity: i.quantity,
        removedIngredientIds: Array.isArray(i.removedIngredientIds)
          ? i.removedIngredientIds.filter((n) => Number.isInteger(n))
          : [],
        addedIngredientIds: Array.isArray(i.addedIngredientIds)
          ? i.addedIngredientIds.filter((n) => Number.isInteger(n))
          : [],
      }));

    if (sanitizedItems.length === 0) {
      return NextResponse.json(
        { error: 'لم يتم العثور على منتجات صالحة في الطلب.' },
        { status: 400 }
      );
    }

    // Enforce core meat/recipe availability & non-removable core ingredients
    const allProducts = listProducts(true);
    const productById = new Map(allProducts.map((p) => [p.id, p]));
    for (const item of sanitizedItems) {
      const prod = productById.get(item.productId);
      if (!prod || !prod.isActive) {
        return NextResponse.json(
          { error: 'عذراً، أحد المنتجات المختارة غير متوفر حالياً.' },
          { status: 409 }
        );
      }
      if (prod.unavailableCoreIngredients.length > 0) {
        return NextResponse.json(
          {
            error: `عذراً، وصفة "${prod.name}" متوقفة حالياً لنفاد مكون أساسي (${prod.unavailableCoreIngredients.join('، ')}).`,
          },
          { status: 409 }
        );
      }
      const forbiddenRemovals = prod.defaultIngredients
        .filter(
          (d) => d.isCore && item.removedIngredientIds.includes(d.ingredientId)
        )
        .map((d) => d.name);
      if (forbiddenRemovals.length > 0) {
        return NextResponse.json(
          {
            error: `لا يمكن إزالة المكون الأساسي (${forbiddenRemovals.join('، ')}) لأنه جزء أساسي من وصفة ${prod.name}.`,
          },
          { status: 400 }
        );
      }
    }

    // Enforce ingredient availability on server: reject orders requesting out-of-stock extras
    const allIngredients = listIngredients(true);
    const unavailableIngMap = new Map(
      allIngredients.filter((i) => !i.isActive).map((i) => [i.id, i.name])
    );
    const requestedUnavailable: string[] = [];
    for (const item of sanitizedItems) {
      for (const ingId of item.addedIngredientIds) {
        const name = unavailableIngMap.get(ingId);
        if (name && !requestedUnavailable.includes(name)) {
          requestedUnavailable.push(name);
        }
      }
    }
    if (requestedUnavailable.length > 0) {
      return NextResponse.json(
        {
          error: `عذراً، بعض الإضافات غير متوفرة حالياً: ${requestedUnavailable.join('، ')}`,
        },
        { status: 409 }
      );
    }

    const existingSession = getCustomerSessionFromRequest(request);
    const issued = existingSession ? null : createCustomerSessionToken();
    const customerSessionId = existingSession
      ? existingSession.sessionId
      : issued!.sessionId;

    const order = createOrderInDb({
      customer: { name, roomNumber, phone },
      customerSessionId,
      items: sanitizedItems,
      notes: body.notes ?? '',
    });

    publishRealtime({ type: 'order:created', order });

    const safeOrder = { ...order, customerSessionId: undefined };
    const response = NextResponse.json({ order: safeOrder }, { status: 201 });

    if (issued) {
      response.cookies.set(CUSTOMER_COOKIE_NAME, issued.token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 90,
        secure: shouldUseSecureCookie(request),
      });
    }

    return response;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'حدث خطأ أثناء إرسال الطلب';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
