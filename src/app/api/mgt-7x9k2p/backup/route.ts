import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { logAuditEvent } from '@/lib/audit';
import { requireAdminApi } from '@/lib/auth';
import {
  exportDatabaseSnapshot,
  getCloudPersistenceInfo,
  importDatabaseSnapshot,
  restoreFromCloudNow,
  syncBackupToCloud,
} from '@/lib/backup';
import { getDb } from '@/lib/db';
import { getClientIp } from '@/lib/security';

export async function GET(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: false });
  if (!auth.ok) return auth.response;

  const download = request.nextUrl.searchParams.get('download') === '1';
  if (download) {
    const snapshot = exportDatabaseSnapshot();
    const dateSlug = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="midnight-burger-backup-${dateSlug}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const db = getDb();
  const count = (table: string) =>
    Number(
      (db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get() as { cnt: number })
        .cnt
    );

  return NextResponse.json(
    {
      status: getCloudPersistenceInfo(),
      summary: {
        products: count('products'),
        ingredients: count('ingredients'),
        offers: count('offers'),
        orders: count('orders'),
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      action?: 'sync' | 'restore_cloud' | 'import';
      snapshot?: unknown;
    };

    if (body.action === 'sync') {
      const ok = await syncBackupToCloud();
      return NextResponse.json({
        ok,
        status: getCloudPersistenceInfo(),
        message: ok
          ? 'تمت مزامنة النسخة الاحتياطية مع السحابة بنجاح.'
          : 'التخزين السحابي غير مفعّل بعد أو تعذرت المزامنة.',
      });
    }

    if (body.action === 'restore_cloud') {
      const res = await restoreFromCloudNow({ onlyIfFreshDb: false });
      return NextResponse.json({
        ok: res.restored,
        source: res.source,
        status: getCloudPersistenceInfo(),
        message: res.restored
          ? 'تم استرجاع جميع البيانات من السحابة بنجاح.'
          : 'لا توجد نسخة محفوظة في السحابة بعد.',
      });
    }

    if (body.action === 'import') {
      const result = importDatabaseSnapshot(body.snapshot, { broadcast: true });
      logAuditEvent({
        eventType: 'backup_imported',
        actor: auth.session.username,
        ipAddress: getClientIp(request),
        userAgent: request.headers.get('user-agent'),
        details: result.counts,
      });
      await syncBackupToCloud();
      return NextResponse.json({
        ok: true,
        counts: result.counts,
        status: getCloudPersistenceInfo(),
        message: 'تم استرجاع النسخة الاحتياطية وتحديث القائمة والعروض بنجاح.',
      });
    }

    return NextResponse.json({ error: 'إجراء غير معروف' }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'تعذر تنفيذ عملية النسخ الاحتياطي',
      },
      { status: 400 }
    );
  }
}
