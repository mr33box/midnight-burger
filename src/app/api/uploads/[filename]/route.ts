import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { DATA_DIR, getDb } from '@/lib/db';

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!SAFE_FILENAME_RE.test(filename) || filename.includes('..')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const db = getDb();
  const row = db
    .prepare(
      'SELECT mime_type, data_base64 FROM uploaded_assets WHERE filename = ? LIMIT 1'
    )
    .get(filename) as { mime_type: string; data_base64: string } | undefined;

  if (row) {
    const buffer = Buffer.from(row.data_base64, 'base64');
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': row.mime_type,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }

  // Fallback for legacy disk uploads in DATA_DIR/uploads or public/uploads
  for (const dir of [
    path.join(/*turbopackIgnore: true*/ DATA_DIR, 'uploads'),
    path.join(process.cwd(), 'public', 'uploads'),
  ]) {
    try {
      const buf = await fs.readFile(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, filename));
      const ext = path.extname(filename).toLowerCase();
      return new NextResponse(buf, {
        headers: {
          'Content-Type': EXT_TO_MIME[ext] ?? 'application/octet-stream',
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    } catch {
      // try next path
    }
  }

  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}
