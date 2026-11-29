import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  syncProductIngredients,
  type ProductIngredientLinkInput,
} from '@/lib/admin-mutations';
import { logAuditEvent } from '@/lib/audit';
import { requireAdminApi } from '@/lib/auth';
import { syncBackupToCloud } from '@/lib/backup';
import { getDb } from '@/lib/db';
import { listIngredients, listProducts } from '@/lib/queries';
import { publishRealtime } from '@/lib/realtime';
import { getClientIp } from '@/lib/security';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const productId = Number.parseInt(id, 10);
  if (Number.isNaN(productId)) {
    return NextResponse.json({ error: 'معرف المنتج غير صالح' }, { status: 400 });
  }

  const existing = listProducts(true).find((p) => p.id === productId);
  if (!existing) {
    return NextResponse.json({ error: 'المنتج غير موجود' }, { status: 404 });
  }

  const body = (await request.json()) as {
    name?: string;
    description?: string;
    price?: number;
    imageUrl?: string;
    isActive?: boolean;
    sortOrder?: number;
    links?: ProductIngredientLinkInput[];
  };

  const db = getDb();
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE products SET
        name = ?,
        description = ?,
        price = ?,
        image_url = ?,
        is_active = ?,
        sort_order = ?,
        updated_at = ?
      WHERE id = ?`
    ).run(
      body.name?.trim() || existing.name,
      body.description !== undefined
        ? body.description.trim()
        : existing.description,
      body.price !== undefined
        ? Math.max(0, Math.round(Number(body.price)))
        : existing.price,
      body.imageUrl?.trim() || existing.imageUrl,
      body.isActive !== undefined
        ? body.isActive
          ? 1
          : 0
        : existing.isActive
        ? 1
        : 0,
      body.sortOrder !== undefined ? Number(body.sortOrder) : existing.sortOrder,
      now,
      productId
    );

    if (Array.isArray(body.links)) {
      syncProductIngredients(productId, body.links);
    }

    db.exec('COMMIT');

    logAuditEvent({
      eventType: 'product_updated',
      actor: auth.session.username,
      ipAddress: getClientIp(request),
      userAgent: request.headers.get('user-agent'),
      details: { productId },
    });

    const updated = listProducts(true).find((p) => p.id === productId);
    publishRealtime({
      type: 'menu:updated',
      products: listProducts(true),
      ingredients: listIngredients(true),
    });
    await syncBackupToCloud();
    return NextResponse.json({ product: updated });
  } catch (error) {
    db.exec('ROLLBACK');
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'تعذر تحديث المنتج' },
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
  const productId = Number.parseInt(id, 10);
  if (Number.isNaN(productId)) {
    return NextResponse.json({ error: 'معرف المنتج غير صالح' }, { status: 400 });
  }

  const db = getDb();
  db.prepare('DELETE FROM products WHERE id = ?').run(productId);

  logAuditEvent({
    eventType: 'product_deleted',
    actor: auth.session.username,
    ipAddress: getClientIp(request),
    userAgent: request.headers.get('user-agent'),
    details: { productId },
  });

  publishRealtime({
    type: 'menu:updated',
    products: listProducts(true),
    ingredients: listIngredients(true),
  });
  await syncBackupToCloud();

  return NextResponse.json({ ok: true });
}
