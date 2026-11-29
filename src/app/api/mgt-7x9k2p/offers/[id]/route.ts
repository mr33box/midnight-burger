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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const offerId = Number.parseInt(id, 10);
  if (Number.isNaN(offerId)) {
    return NextResponse.json({ error: 'معرف العرض غير صالح' }, { status: 400 });
  }

  const existing = listOffers(true).find((o) => o.id === offerId);
  if (!existing) {
    return NextResponse.json({ error: 'العرض غير موجود' }, { status: 404 });
  }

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

  const db = getDb();
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE offers SET
        title = ?,
        description = ?,
        image_url = ?,
        offer_type = ?,
        discount_value = ?,
        buy_qty = ?,
        get_qty = ?,
        start_date = ?,
        end_date = ?,
        is_active = ?,
        allow_stacking = ?,
        updated_at = ?
      WHERE id = ?`
    ).run(
      body.title?.trim() || existing.title,
      body.description !== undefined
        ? body.description.trim()
        : existing.description,
      body.imageUrl !== undefined ? body.imageUrl : existing.imageUrl,
      body.offerType ?? existing.offerType,
      body.discountValue !== undefined
        ? Math.max(0, Math.round(Number(body.discountValue)))
        : existing.discountValue,
      body.buyQty !== undefined ? body.buyQty : existing.buyQty,
      body.getQty !== undefined ? body.getQty : existing.getQty,
      body.startDate ?? existing.startDate,
      body.endDate ?? existing.endDate,
      body.isActive !== undefined
        ? body.isActive
          ? 1
          : 0
        : existing.isActive
        ? 1
        : 0,
      body.allowStacking !== undefined
        ? body.allowStacking
          ? 1
          : 0
        : existing.allowStacking
        ? 1
        : 0,
      now,
      offerId
    );

    if (Array.isArray(body.products)) {
      syncOfferProducts(offerId, body.products);
    }

    db.exec('COMMIT');

    logAuditEvent({
      eventType: 'offer_updated',
      actor: auth.session.username,
      ipAddress: getClientIp(request),
      userAgent: request.headers.get('user-agent'),
      details: { offerId },
    });

    const updated = listOffers(true).find((o) => o.id === offerId);
    await syncBackupToCloud();
    return NextResponse.json({ offer: updated });
  } catch (error) {
    db.exec('ROLLBACK');
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'تعذر تعديل العرض' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const offerId = Number.parseInt(id, 10);
  if (Number.isNaN(offerId)) {
    return NextResponse.json({ error: 'معرف العرض غير صالح' }, { status: 400 });
  }

  const db = getDb();
  db.prepare('DELETE FROM offers WHERE id = ?').run(offerId);

  logAuditEvent({
    eventType: 'offer_deleted',
    actor: auth.session.username,
    ipAddress: getClientIp(request),
    userAgent: request.headers.get('user-agent'),
    details: { offerId },
  });

  await syncBackupToCloud();
  return NextResponse.json({ ok: true });
}
