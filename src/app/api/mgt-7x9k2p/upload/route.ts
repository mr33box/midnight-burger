import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { logAuditEvent } from '@/lib/audit';
import { requireAdminApi } from '@/lib/auth';
import {
  detectImageExtensionFromMagicBytes,
  getClientIp,
} from '@/lib/security';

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
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, filename), buffer);

    logAuditEvent({
      eventType: 'image_uploaded',
      actor: auth.session.username,
      ipAddress: getClientIp(request),
      userAgent: request.headers.get('user-agent'),
      details: { filename, size: buffer.length },
    });

    return NextResponse.json({ url: `/uploads/${filename}` });
  } catch {
    return NextResponse.json(
      { error: 'تعذر رفع الصورة' },
      { status: 500 }
    );
  }
}
