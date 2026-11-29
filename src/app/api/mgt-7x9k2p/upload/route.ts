import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { logAuditEvent } from '@/lib/audit';
import { requireAdminApi } from '@/lib/auth';
import { syncBackupToCloud } from '@/lib/backup';
import { DATA_DIR, getDb } from '@/lib/db';
import {
  detectImageExtensionFromMagicBytes,
  getClientIp,
} from '@/lib/security';

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export async function POST(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) return auth.response;

  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'لم يتم اختيار صورة' }, { status: 400 });
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'حجم الصورة كبير بزاف (الحد الأقصى 5MB)' },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Validate actual binary signature (magic bytes), not spoofable MIME header
    const ext = detectImageExtensionFromMagicBytes(buffer);
    if (!ext) {
      return NextResponse.json(
        { error: 'ملف الصورة غير صالح — مسموح فقط بـ JPG أو PNG أو WEBP' },
        { status: 400 }
      );
    }

    const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    const mimeType = EXT_TO_MIME[ext] ?? 'application/octet-stream';
    const now = new Date().toISOString();

    // Persist image inside SQLite so it survives ephemeral container rebuilds
    const db = getDb();
    db.prepare(
      `INSERT OR REPLACE INTO uploaded_assets (filename, mime_type, data_base64, created_at)
       VALUES (?, ?, ?, ?)`
    ).run(filename, mimeType, buffer.toString('base64'), now);

    // Also mirror onto DATA_DIR/uploads when local/disk storage is available
    try {
      const uploadsDir = path.join(DATA_DIR, 'uploads');
      await fs.mkdir(uploadsDir, { recursive: true });
      await fs.writeFile(path.join(uploadsDir, filename), buffer);
    } catch {
      // Ignore if disk mirror fails; SQLite asset copy is authoritative
    }

    logAuditEvent({
      eventType: 'image_uploaded',
      actor: auth.session.username,
      ipAddress: getClientIp(request),
      userAgent: request.headers.get('user-agent'),
      details: { filename, size: buffer.length },
    });

    await syncBackupToCloud();
    return NextResponse.json({ url: `/api/uploads/${filename}` });
  } catch {
    return NextResponse.json(
      { error: 'تعذر رفع الصورة' },
      { status: 500 }
    );
  }
}
