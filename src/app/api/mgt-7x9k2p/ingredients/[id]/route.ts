import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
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
  const ingredientId = Number.parseInt(id, 10);
  if (Number.isNaN(ingredientId)) {
    return NextResponse.json({ error: 'معرف المكون غير صالح' }, { status: 400 });
  }

  const existing = listIngredients(true).find((i) => i.id === ingredientId);
  if (!existing) {
    return NextResponse.json({ error: 'المكون غير موجود' }, { status: 404 });
  }

  const body = (await request.json()) as {
    name?: string;
    extraPrice?: number;
    isActive?: boolean;
    isCore?: boolean;
    sortOrder?: number;
  };

  const db = getDb();
  try {
    db.prepare(
      `UPDATE ingredients SET name = ?, extra_price = ?, is_active = ?, is_core = ?, sort_order = ? WHERE id = ?`
    ).run(
      body.name?.trim() || existing.name,
      body.extraPrice !== undefined
        ? Math.max(0, Math.round(Number(body.extraPrice)))
        : existing.extraPrice,
      body.isActive !== undefined
        ? body.isActive
          ? 1
          : 0
        : existing.isActive
        ? 1
        : 0,
      body.isCore !== undefined
        ? body.isCore
          ? 1
          : 0
        : existing.isCore
        ? 1
        : 0,
      body.sortOrder !== undefined ? Number(body.sortOrder) : existing.sortOrder,
      ingredientId
    );

    logAuditEvent({
      eventType: 'ingredient_updated',
      actor: auth.session.username,
      ipAddress: getClientIp(request),
      userAgent: request.headers.get('user-agent'),
      details: { ingredientId },
    });

    const updated = listIngredients(true).find((i) => i.id === ingredientId);
    publishRealtime({
      type: 'menu:updated',
      products: listProducts(true),
      ingredients: listIngredients(true),
    });
    await syncBackupToCloud();
    return NextResponse.json({ ingredient: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'تعذر تعديل المكون' },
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
  const ingredientId = Number.parseInt(id, 10);
  if (Number.isNaN(ingredientId)) {
    return NextResponse.json({ error: 'معرف المكون غير صالح' }, { status: 400 });
  }

  const db = getDb();
  db.prepare('DELETE FROM ingredients WHERE id = ?').run(ingredientId);

  logAuditEvent({
    eventType: 'ingredient_deleted',
    actor: auth.session.username,
    ipAddress: getClientIp(request),
    userAgent: request.headers.get('user-agent'),
    details: { ingredientId },
  });

  publishRealtime({
    type: 'menu:updated',
    products: listProducts(true),
    ingredients: listIngredients(true),
  });
  await syncBackupToCloud();

  return NextResponse.json({ ok: true });
}
