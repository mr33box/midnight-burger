import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { syncOfferProducts } from '@/lib/admin-mutations';
import { logAuditEvent } from '@/lib/audit';
import { requireAdminApi } from '@/lib/auth';
import { syncBackupToCloud } from '@/lib/backup';
import { getDb } from '@/lib/db';
import { listOffers } from '@/lib/queries';
import { getClientIp } from '@/lib/security';
import type { OfferType } from '@/lib/types';

export async function GET(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: false });
  if (!auth.ok) return auth.response;
  return NextResponse.json(
    { offers: listOffers(true) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      title?: string;
      description?: string;
      imageUrl?: string | null;
      offerType?: OfferType;
      discountValue?: number;
      buyQty?: number | null;
      getQty?: number | null;
      startDate?: string;
      endDate?: string;
      isActive?: boolean;
      allowStacking?: boolean;
      products?: { productId: number; requiredQty?: number }[];
    };

    const title = body.title?.trim() ?? '';
    const offerType = body.offerType;
    if (!title || !offerType) {
      return NextResponse.json(
        { error: 'عنوان العرض ونوعه مطلوبان' },
        { status: 400 }
      );
    }

    const db = getDb();
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      const res = db
        .prepare(
          `INSERT INTO offers (
            title, description, image_url, offer_type, discount_value, buy_qty, get_qty,
            start_date, end_date, is_active, allow_stacking, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          title,
          body.description?.trim() ?? '',
          body.imageUrl || null,
          offerType,
          Math.max(0, Math.round(Number(body.discountValue ?? 0))),
          body.buyQty ? Math.max(1, Math.round(Number(body.buyQty))) : null,
          body.getQty ? Math.max(1, Math.round(Number(body.getQty))) : null,
          body.startDate || now,
          body.endDate ||
            new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          body.isActive === false ? 0 : 1,
          body.allowStacking ? 1 : 0,
          now,
          now
        );

      const offerId = Number(res.lastInsertRowid);
      if (Array.isArray(body.products)) {
        syncOfferProducts(offerId, body.products);
      }

      db.exec('COMMIT');

      logAuditEvent({
        eventType: 'offer_created',
        actor: auth.session.username,
        ipAddress: getClientIp(request),
        userAgent: request.headers.get('user-agent'),
        details: { offerId, title },
      });

      const created = listOffers(true).find((o) => o.id === offerId);
      await syncBackupToCloud();
      return NextResponse.json({ offer: created }, { status: 201 });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'تعذر إنشاء العرض' },
      { status: 400 }
    );
  }
}
