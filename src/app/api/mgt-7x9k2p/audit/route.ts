import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { requireAdminApi } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function GET(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: false });
  if (!auth.ok) return auth.response;

  const db = getDb();
  const logs = db
    .prepare(
      'SELECT id, event_type, actor, ip_address, details_json, created_at FROM audit_logs ORDER BY id DESC LIMIT 50'
    )
    .all() as {
    id: number;
    event_type: string;
    actor: string;
    ip_address: string;
    details_json: string;
    created_at: string;
  }[];

  return NextResponse.json(
    {
      logs: logs.map((l) => ({
        id: l.id,
        eventType: l.event_type,
        actor: l.actor,
        ipAddress: l.ip_address,
        details: l.details_json,
        createdAt: l.created_at,
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
