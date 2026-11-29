import fs from 'node:fs';
import zlib from 'node:zlib';
import { DB_PATH, getDb } from './db';
import { computeRestaurantStatus } from './hours';
import { publishRealtime } from './realtime';
import {
  getRestaurantSettings,
  listIngredients,
  listProducts,
} from './queries';

export interface DatabaseSnapshotV1 {
  version: 1;
  exportedAt: string;
  tables: {
    restaurant_settings: Record<string, unknown>[];
    ingredients: Record<string, unknown>[];
    products: Record<string, unknown>[];
    product_ingredients: Record<string, unknown>[];
    offers: Record<string, unknown>[];
    offer_products: Record<string, unknown>[];
    customers: Record<string, unknown>[];
    orders: Record<string, unknown>[];
    order_items: Record<string, unknown>[];
    order_item_customizations: Record<string, unknown>[];
    order_reviews: Record<string, unknown>[];
    uploaded_assets: Record<string, unknown>[];
  };
}

export type CloudPersistenceMode = 'disk' | 'gist' | 'turso' | 'ephemeral';

export interface CloudPersistenceInfo {
  mode: CloudPersistenceMode;
  cloudConfigured: boolean;
  label: string;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}

declare global {
  var __midnightBurgerRestorePromise: Promise<boolean> | undefined;
  var __midnightBurgerSyncQueue: Promise<void> | undefined;
  var __midnightBurgerDebounceTimer: ReturnType<typeof setTimeout> | undefined;
  var __midnightBurgerIsRestoring: boolean | undefined;
  var __midnightBurgerLastSyncAt: string | null | undefined;
  var __midnightBurgerLastSyncErr: string | null | undefined;
}

const GIST_FILENAME = 'midnight-burger-backup.json';

function extractGistId(raw: string): string {
  const srcMatch = raw.match(/src=["']([^"']+)["']/i);
  const candidate = (srcMatch ? srcMatch[1] : raw).trim();
  const cleaned = candidate
    .split(/[?#]/)[0]
    .replace(/\.(js|git)$/i, '')
    .replace(/\/+$/, '');
  const lastSlash = cleaned.lastIndexOf('/');
  return (lastSlash >= 0 ? cleaned.slice(lastSlash + 1) : cleaned).trim();
}

function getGistConfig() {
  const token = process.env.BACKUP_GITHUB_TOKEN?.trim();
  const rawGistId = process.env.BACKUP_GIST_ID?.trim();
  if (!token || !rawGistId) return null;
  const gistId = extractGistId(rawGistId);
  if (!gistId) return null;
  return { token, gistId };
}

function getTursoConfig() {
  const rawUrl = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!rawUrl || !authToken) return null;
  const httpUrl = rawUrl.replace(/^libsql:\/\//i, 'https://').replace(/\/+$/, '');
  return { httpUrl, authToken };
}

export function getCloudPersistenceInfo(): CloudPersistenceInfo {
  const turso = getTursoConfig();
  const gist = getGistConfig();
  const hasCustomDisk = Boolean(process.env.DATA_DIR?.trim());

  if (turso) {
    return {
      mode: 'turso',
      cloudConfigured: true,
      label: 'مزامنة سحابية تلقائية (Turso)',
      lastSyncedAt: globalThis.__midnightBurgerLastSyncAt ?? null,
      lastSyncError: globalThis.__midnightBurgerLastSyncErr ?? null,
    };
  }

  if (gist) {
    return {
      mode: 'gist',
      cloudConfigured: true,
      label: 'نسخ احتياطي سحابي تلقائي (GitHub Gist خاص)',
      lastSyncedAt: globalThis.__midnightBurgerLastSyncAt ?? null,
      lastSyncError: globalThis.__midnightBurgerLastSyncErr ?? null,
    };
  }

  if (hasCustomDisk) {
    return {
      mode: 'disk',
      cloudConfigured: true,
      label: 'قرص تخزين دائم (DATA_DIR)',
      lastSyncedAt: null,
      lastSyncError: null,
    };
  }

  return {
    mode: 'ephemeral',
    cloudConfigured: false,
    label: 'تخزين محلي مؤقت (يفقد عند إعادة البناء على Render المجاني بدون ربط سحابي)',
    lastSyncedAt: null,
    lastSyncError: null,
  };
}

export function exportDatabaseSnapshot(): DatabaseSnapshotV1 {
  const db = getDb();
  const readTable = (table: string) =>
    db.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[];

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    tables: {
      restaurant_settings: readTable('restaurant_settings'),
      ingredients: readTable('ingredients'),
      products: readTable('products'),
      product_ingredients: readTable('product_ingredients'),
      offers: readTable('offers'),
      offer_products: readTable('offer_products'),
      customers: readTable('customers'),
      orders: readTable('orders'),
      order_items: readTable('order_items'),
      order_item_customizations: readTable('order_item_customizations'),
      order_reviews: readTable('order_reviews'),
      uploaded_assets: readTable('uploaded_assets'),
    },
  };
}

function insertRows(
  db: ReturnType<typeof getDb>,
  table: string,
  allowedCols: string[],
  rows: unknown
) {
  if (!Array.isArray(rows) || rows.length === 0) return;

  const firstObj = rows.find(
    (r): r is Record<string, unknown> => Boolean(r && typeof r === 'object')
  );
  if (!firstObj) return;

  const cols = allowedCols.filter((c) => Object.prototype.hasOwnProperty.call(firstObj, c));
  if (cols.length === 0) return;

  const placeholders = cols.map(() => '?').join(', ');
  const stmt = db.prepare(
    `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`
  );

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const rec = row as Record<string, unknown>;
    const values = cols.map((c) => {
      const val = rec[c];
      return val === undefined ? null : (val as string | number | null);
    });
    stmt.run(...values);
  }
}

export function importDatabaseSnapshot(
  raw: unknown,
  options?: { broadcast?: boolean }
): { ok: true; counts: Record<string, number> } {
  if (!raw || typeof raw !== 'object') {
    throw new Error('ملف النسخة الاحتياطية غير صالح');
  }

  const snap = raw as Partial<DatabaseSnapshotV1>;
  if (
    snap.version !== 1 ||
    !snap.tables ||
    !Array.isArray(snap.tables.products) ||
    !Array.isArray(snap.tables.ingredients)
  ) {
    throw new Error('صيغة النسخة الاحتياطية غير مدعومة أو ناقصة');
  }

  const tables = snap.tables;
  const db = getDb();

  globalThis.__midnightBurgerIsRestoring = true;
  db.exec('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;');
  try {
    const clearOrder = [
      'order_reviews',
      'order_item_customizations',
      'order_items',
      'orders',
      'offer_products',
      'offers',
      'product_ingredients',
      'products',
      'ingredients',
      'customers',
      'uploaded_assets',
      'restaurant_settings',
    ];
    for (const t of clearOrder) {
      db.exec(`DELETE FROM ${t};`);
    }

    insertRows(
      db,
      'restaurant_settings',
      [
        'id',
        'name',
        'tagline',
        'logo_url',
        'open_time',
        'close_time',
        'availability_mode',
        'temp_unavailable_until',
        'closed_message',
        'delivery_info',
        'currency',
        'sound_notifications',
        'updated_at',
      ],
      tables.restaurant_settings
    );

    insertRows(
      db,
      'ingredients',
      [
        'id',
        'name',
        'extra_price',
        'is_active',
        'is_core',
        'default_checked',
        'sort_order',
        'created_at',
      ],
      tables.ingredients
    );

    insertRows(
      db,
      'products',
      [
        'id',
        'name',
        'description',
        'price',
        'image_url',
        'is_active',
        'sort_order',
        'created_at',
        'updated_at',
      ],
      tables.products
    );

    insertRows(
      db,
      'product_ingredients',
      ['id', 'product_id', 'ingredient_id', 'role', 'custom_price', 'sort_order'],
      tables.product_ingredients
    );

    insertRows(
      db,
      'offers',
      [
        'id',
        'title',
        'description',
        'image_url',
        'offer_type',
        'discount_value',
        'buy_qty',
        'get_qty',
        'start_date',
        'end_date',
        'is_active',
        'allow_stacking',
        'created_at',
        'updated_at',
      ],
      tables.offers
    );

    insertRows(
      db,
      'offer_products',
      ['offer_id', 'product_id', 'required_qty'],
      tables.offer_products
    );

    insertRows(
      db,
      'customers',
      ['id', 'name', 'room_number', 'phone', 'created_at', 'updated_at'],
      tables.customers
    );

    insertRows(
      db,
      'orders',
      [
        'id',
        'order_number',
        'customer_id',
        'customer_session_id',
        'customer_name',
        'room_number',
        'phone',
        'notes',
        'status',
        'subtotal',
        'discount_total',
        'total',
        'applied_offers_json',
        'payment_method',
        'created_at',
        'updated_at',
      ],
      tables.orders
    );

    insertRows(
      db,
      'order_items',
      [
        'id',
        'order_id',
        'product_id',
        'product_name',
        'base_price',
        'unit_price',
        'quantity',
        'line_total',
        'config_signature',
      ],
      tables.order_items
    );

    insertRows(
      db,
      'order_item_customizations',
      [
        'id',
        'order_item_id',
        'ingredient_id',
        'ingredient_name',
        'action',
        'extra_price',
      ],
      tables.order_item_customizations
    );

    insertRows(
      db,
      'order_reviews',
      ['id', 'order_id', 'order_number', 'customer_session_id', 'rating', 'comment', 'created_at'],
      tables.order_reviews
    );

    insertRows(
      db,
      'uploaded_assets',
      ['filename', 'mime_type', 'data_base64', 'created_at'],
      tables.uploaded_assets
    );

    // Ensure core meat flags exist even if importing an older backup
    db.prepare(
      `UPDATE ingredients SET is_core = 1 WHERE name IN ('فيونداشي', 'بولياشي', 'لحم دجاج')`
    ).run();

    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    throw e;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
    globalThis.__midnightBurgerIsRestoring = false;
  }

  if (options?.broadcast !== false) {
    const settings = getRestaurantSettings();
    const status = computeRestaurantStatus(settings);
    publishRealtime({ type: 'settings:updated', settings, status });
    publishRealtime({
      type: 'menu:updated',
      products: listProducts(true),
      ingredients: listIngredients(true),
    });
  }

  return {
    ok: true,
    counts: {
      products: tables.products.length,
      ingredients: tables.ingredients.length,
      offers: Array.isArray(tables.offers) ? tables.offers.length : 0,
      orders: Array.isArray(tables.orders) ? tables.orders.length : 0,
    },
  };
}

function encodeEnvelope(snapshot: DatabaseSnapshotV1): string {
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(snapshot), 'utf8'));
  return JSON.stringify({
    format: 'mb-snapshot-gz-v1',
    updatedAt: snapshot.exportedAt,
    payload: gz.toString('base64'),
  });
}

function decodeEnvelope(rawText: string): DatabaseSnapshotV1 | null {
  if (!rawText || !rawText.trim()) return null;
  const parsed = JSON.parse(rawText) as
    | { format?: string; payload?: string }
    | DatabaseSnapshotV1;

  if (
    parsed &&
    typeof parsed === 'object' &&
    'format' in parsed &&
    parsed.format === 'mb-snapshot-gz-v1' &&
    typeof parsed.payload === 'string'
  ) {
    const jsonBuf = zlib.gunzipSync(Buffer.from(parsed.payload, 'base64'));
    return JSON.parse(jsonBuf.toString('utf8')) as DatabaseSnapshotV1;
  }

  if (parsed && typeof parsed === 'object' && 'version' in parsed && parsed.version === 1) {
    return parsed as DatabaseSnapshotV1;
  }

  return null;
}

async function pushToGist(encoded: string) {
  const cfg = getGistConfig();
  if (!cfg) return;

  const res = await fetch(`https://api.github.com/gists/${cfg.gistId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'midnight-burger-app',
    },
    body: JSON.stringify({
      files: {
        [GIST_FILENAME]: { content: encoded },
      },
    }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(
        'GitHub Gist (404): تأكد من صحة BACKUP_GIST_ID ومن تفعيل صلاحية gist في التوكن'
      );
    }
    throw new Error(`GitHub Gist sync failed (${res.status})`);
  }
}

async function pullFromGist(): Promise<DatabaseSnapshotV1 | null> {
  const cfg = getGistConfig();
  if (!cfg) return null;

  const res = await fetch(`https://api.github.com/gists/${cfg.gistId}`, {
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'midnight-burger-app',
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });

  if (!res.ok) {
    throw new Error(`GitHub Gist fetch failed (${res.status})`);
  }

  const gist = (await res.json()) as {
    files?: Record<
      string,
      { content?: string; truncated?: boolean; raw_url?: string }
    >;
  };

  const file = gist.files?.[GIST_FILENAME];
  if (!file) return null;

  let text = file.content ?? '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url, {
      headers: { Authorization: `Bearer ${cfg.token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (rawRes.ok) {
      text = await rawRes.text();
    }
  }

  return decodeEnvelope(text);
}

async function tursoPipeline(
  httpUrl: string,
  authToken: string,
  requests: { type: 'execute'; stmt: { sql: string; args?: { type: string; value: string }[] } }[]
) {
  const res = await fetch(`${httpUrl}/v2/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [...requests, { type: 'close' }],
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw new Error(`Turso HTTP failed (${res.status})`);
  }
  return (await res.json()) as {
    results?: {
      type?: string;
      response?: {
        result?: {
          rows?: { type: string; value: string | null }[][];
        };
      };
    }[];
  };
}

async function pushToTurso(encoded: string, updatedAt: string) {
  const cfg = getTursoConfig();
  if (!cfg) return;

  await tursoPipeline(cfg.httpUrl, cfg.authToken, [
    {
      type: 'execute',
      stmt: {
        sql: 'CREATE TABLE IF NOT EXISTS app_backups (id INTEGER PRIMARY KEY, updated_at TEXT NOT NULL, payload_gz TEXT NOT NULL)',
      },
    },
    {
      type: 'execute',
      stmt: {
        sql: 'INSERT INTO app_backups (id, updated_at, payload_gz) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at, payload_gz = excluded.payload_gz',
        args: [
          { type: 'text', value: updatedAt },
          { type: 'text', value: encoded },
        ],
      },
    },
  ]);
}

async function pullFromTurso(): Promise<DatabaseSnapshotV1 | null> {
  const cfg = getTursoConfig();
  if (!cfg) return null;

  const data = await tursoPipeline(cfg.httpUrl, cfg.authToken, [
    {
      type: 'execute',
      stmt: {
        sql: 'CREATE TABLE IF NOT EXISTS app_backups (id INTEGER PRIMARY KEY, updated_at TEXT NOT NULL, payload_gz TEXT NOT NULL)',
      },
    },
    {
      type: 'execute',
      stmt: {
        sql: 'SELECT payload_gz FROM app_backups WHERE id = 1 LIMIT 1',
      },
    },
  ]);

  const rows = data.results?.[1]?.response?.result?.rows;
  const val = rows?.[0]?.[0]?.value;
  if (!val) return null;
  return decodeEnvelope(val);
}

export async function syncBackupToCloud(): Promise<boolean> {
  if (globalThis.__midnightBurgerIsRestoring) return false;
  if (globalThis.__midnightBurgerDebounceTimer) {
    clearTimeout(globalThis.__midnightBurgerDebounceTimer);
    globalThis.__midnightBurgerDebounceTimer = undefined;
  }
  const turso = getTursoConfig();
  const gist = getGistConfig();
  if (!turso && !gist) return false;

  const prev = globalThis.__midnightBurgerSyncQueue ?? Promise.resolve();
  let succeeded = false;

  const task = prev
    .catch(() => {})
    .then(async () => {
      try {
        const snapshot = exportDatabaseSnapshot();
        const encoded = encodeEnvelope(snapshot);
        if (turso) {
          await pushToTurso(encoded, snapshot.exportedAt);
        }
        if (gist) {
          await pushToGist(encoded);
        }
        globalThis.__midnightBurgerLastSyncAt = snapshot.exportedAt;
        globalThis.__midnightBurgerLastSyncErr = null;
        succeeded = true;
      } catch (err) {
        globalThis.__midnightBurgerLastSyncErr =
          err instanceof Error ? err.message : 'فشل النسخ السحابي';
        console.warn('[BACKUP] Cloud sync error:', globalThis.__midnightBurgerLastSyncErr);
      }
    });

  globalThis.__midnightBurgerSyncQueue = task;
  await task;
  return succeeded;
}

export function scheduleCloudBackup(delayMs = 400): void {
  if (globalThis.__midnightBurgerIsRestoring) return;
  if (!getTursoConfig() && !getGistConfig()) return;

  if (globalThis.__midnightBurgerDebounceTimer) {
    clearTimeout(globalThis.__midnightBurgerDebounceTimer);
  }
  globalThis.__midnightBurgerDebounceTimer = setTimeout(() => {
    void syncBackupToCloud();
  }, delayMs);
}

export async function restoreFromCloudNow(options?: {
  onlyIfFreshDb?: boolean;
}): Promise<{ restored: boolean; source: string | null }> {
  const turso = getTursoConfig();
  const gist = getGistConfig();
  if (!turso && !gist) {
    return { restored: false, source: null };
  }

  if (options?.onlyIfFreshDb && fs.existsSync(DB_PATH)) {
    return { restored: false, source: null };
  }

  let snapshot: DatabaseSnapshotV1 | null = null;
  let source: string | null = null;

  if (turso) {
    try {
      snapshot = await pullFromTurso();
      if (snapshot) source = 'turso';
    } catch (err) {
      console.warn('[BACKUP] Turso restore failed:', err);
    }
  }

  if (!snapshot && gist) {
    try {
      snapshot = await pullFromGist();
      if (snapshot) source = 'gist';
    } catch (err) {
      console.warn('[BACKUP] GitHub Gist restore failed:', err);
    }
  }

  if (!snapshot) {
    return { restored: false, source: null };
  }

  importDatabaseSnapshot(snapshot, { broadcast: false });
  globalThis.__midnightBurgerLastSyncAt = snapshot.exportedAt;
  globalThis.__midnightBurgerLastSyncErr = null;
  console.info(`[BACKUP] Restored database snapshot from ${source} (${snapshot.exportedAt})`);
  return { restored: true, source };
}

export function restoreFromCloudIfNeeded(): Promise<boolean> {
  if (globalThis.__midnightBurgerRestorePromise) {
    return globalThis.__midnightBurgerRestorePromise;
  }

  const dbExistedBeforeBoot = fs.existsSync(DB_PATH);
  if (dbExistedBeforeBoot) {
    globalThis.__midnightBurgerRestorePromise = Promise.resolve(false);
    return globalThis.__midnightBurgerRestorePromise;
  }

  globalThis.__midnightBurgerRestorePromise = restoreFromCloudNow({
    onlyIfFreshDb: true,
  })
    .then((res) => res.restored)
    .catch((err) => {
      console.warn('[BACKUP] Startup cloud restore skipped:', err);
      return false;
    });

  return globalThis.__midnightBurgerRestorePromise;
}
