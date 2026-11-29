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

export async function GET(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: false });
  if (!auth.ok) return auth.response;

  return NextResponse.json(
    {
      products: listProducts(true),
      ingredients: listIngredients(true),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      name?: string;
      description?: string;
      price?: number;
      imageUrl?: string;
      isActive?: boolean;
      sortOrder?: number;
      links?: ProductIngredientLinkInput[];
    };

    const name = body.name?.trim() ?? '';
    const description = body.description?.trim() ?? '';
    const price = Number(body.price);
    const imageUrl = body.imageUrl?.trim() || '/images/classic-burger.jpg';

    if (!name || Number.isNaN(price) || price < 0) {
      return NextResponse.json(
        { error: 'الاسم والسعر الصحيح مطلوبان' },
        { status: 400 }
      );
    }

    const db = getDb();
    const now = new Date().toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      const res = db
        .prepare(
          `INSERT INTO products (name, description, price, image_url, is_active, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          name,
          description,
          Math.round(price),
          imageUrl,
          body.isActive === false ? 0 : 1,
          body.sortOrder ?? 10,
          now,
          now
        );

      const productId = Number(res.lastInsertRowid);
      if (Array.isArray(body.links)) {
        syncProductIngredients(productId, body.links);
      }
      db.exec('COMMIT');

      logAuditEvent({
        eventType: 'product_created',
        actor: auth.session.username,
        ipAddress: getClientIp(request),
        userAgent: request.headers.get('user-agent'),
        details: { productId, name },
      });

      const created = listProducts(true).find((p) => p.id === productId);
      publishRealtime({
        type: 'menu:updated',
        products: listProducts(true),
        ingredients: listIngredients(true),
      });
      await syncBackupToCloud();
      return NextResponse.json({ product: created }, { status: 201 });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'تعذر إضافة المنتج الجديد',
      },
      { status: 400 }
    );
  }
}
