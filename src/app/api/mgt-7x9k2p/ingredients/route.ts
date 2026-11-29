import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { logAuditEvent } from '@/lib/audit';
import { requireAdminApi } from '@/lib/auth';
import { syncBackupToCloud } from '@/lib/backup';
import { getDb } from '@/lib/db';
import { listIngredients, listProducts } from '@/lib/queries';
import { publishRealtime } from '@/lib/realtime';
import { getClientIp } from '@/lib/security';

export async function GET(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: false });
  if (!auth.ok) return auth.response;
  return NextResponse.json(
    { ingredients: listIngredients(true) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      name?: string;
      extraPrice?: number;
      isActive?: boolean;
      isCore?: boolean;
      sortOrder?: number;
    };

    const name = body.name?.trim() ?? '';
    const extraPrice = Math.max(0, Math.round(Number(body.extraPrice ?? 0)));
    if (!name) {
      return NextResponse.json({ error: 'اسم المكون مطلوب' }, { status: 400 });
    }

    const db = getDb();
    const now = new Date().toISOString();
    const res = db
      .prepare(
        `INSERT INTO ingredients (name, extra_price, is_active, is_core, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        name,
        extraPrice,
        body.isActive === false ? 0 : 1,
        body.isCore ? 1 : 0,
        body.sortOrder ?? 50,
        now
      );

    logAuditEvent({
      eventType: 'ingredient_created',
      actor: auth.session.username,
      ipAddress: getClientIp(request),
      userAgent: request.headers.get('user-agent'),
      details: { name, extraPrice },
    });

    const created = listIngredients(true).find(
      (i) => i.id === Number(res.lastInsertRowid)
    );
    publishRealtime({
      type: 'menu:updated',
      products: listProducts(true),
      ingredients: listIngredients(true),
    });
    await syncBackupToCloud();
    return NextResponse.json({ ingredient: created }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'تعذر إضافة المكون (ربما الاسم مكرر)',
      },
      { status: 400 }
    );
  }
}
