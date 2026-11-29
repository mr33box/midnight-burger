import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { hashPasswordArgon2id, verifyPasswordHash } from './security';

export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'midnight-burger.db');

declare global {
  var __midnightBurgerDb: DatabaseSync | undefined;
}

export { hashPasswordArgon2id, verifyPasswordHash };

function initializeSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS restaurant_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      logo_url TEXT NOT NULL DEFAULT '',
      open_time TEXT NOT NULL DEFAULT '19:00',
      close_time TEXT NOT NULL DEFAULT '00:00',
      availability_mode TEXT NOT NULL DEFAULT 'available' CHECK (availability_mode IN ('available', 'force_open', 'temp_closed', 'manual_closed')),
      temp_unavailable_until TEXT NULL,
      closed_message TEXT NOT NULL,
      delivery_info TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'دج',
      sound_notifications INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id_hash TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      ip_address TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      last_activity_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      attempt_key TEXT PRIMARY KEY,
      failed_count INTEGER NOT NULL DEFAULT 0,
      last_attempt_at INTEGER NOT NULL,
      locked_until INTEGER NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      actor TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      user_agent TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ingredients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      extra_price INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_core INTEGER NOT NULL DEFAULT 0,
      default_checked INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_ingredients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('default', 'extra', 'excluded')),
      custom_price INTEGER NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE(product_id, ingredient_id)
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      room_number TEXT NOT NULL,
      phone TEXT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NULL,
      offer_type TEXT NOT NULL CHECK (offer_type IN ('percentage', 'fixed', 'buy_x_get_y', 'bundle')),
      discount_value INTEGER NOT NULL DEFAULT 0,
      buy_qty INTEGER NULL,
      get_qty INTEGER NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      allow_stacking INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS offer_products (
      offer_id INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      required_qty INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (offer_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER NULL REFERENCES customers(id) ON DELETE SET NULL,
      customer_session_id TEXT NULL,
      customer_name TEXT NOT NULL,
      room_number TEXT NOT NULL,
      phone TEXT NULL,
      notes TEXT NULL,
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'preparing', 'ready', 'delivered', 'rejected', 'cancelled')),
      subtotal INTEGER NOT NULL,
      discount_total INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL,
      applied_offers_json TEXT NOT NULL DEFAULT '[]',
      payment_method TEXT NOT NULL DEFAULT 'cash_on_delivery',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NULL REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      base_price INTEGER NOT NULL,
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      line_total INTEGER NOT NULL,
      config_signature TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_item_customizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_item_id INTEGER NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
      ingredient_id INTEGER NULL REFERENCES ingredients(id) ON DELETE SET NULL,
      ingredient_name TEXT NOT NULL,
      action TEXT NOT NULL CHECK (action IN ('kept', 'removed', 'added')),
      extra_price INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS order_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      order_number TEXT NOT NULL,
      customer_session_id TEXT NULL,
      rating INTEGER NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS uploaded_assets (
      filename TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON admin_sessions(admin_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_order_reviews_created ON order_reviews(created_at DESC);
  `);
}

function runSafeMigrations(db: DatabaseSync) {
  const settingsTableRow = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'restaurant_settings'"
    )
    .get() as { sql?: string } | undefined;

  if (
    settingsTableRow?.sql &&
    (!settingsTableRow.sql.includes('temp_closed') ||
      !settingsTableRow.sql.includes('temp_unavailable_until'))
  ) {
    db.exec('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE restaurant_settings_new (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          name TEXT NOT NULL,
          tagline TEXT NOT NULL,
          logo_url TEXT NOT NULL DEFAULT '',
          open_time TEXT NOT NULL DEFAULT '19:00',
          close_time TEXT NOT NULL DEFAULT '00:00',
          availability_mode TEXT NOT NULL DEFAULT 'available' CHECK (availability_mode IN ('available', 'force_open', 'temp_closed', 'manual_closed')),
          temp_unavailable_until TEXT NULL,
          closed_message TEXT NOT NULL,
          delivery_info TEXT NOT NULL,
          currency TEXT NOT NULL DEFAULT 'دج',
          sound_notifications INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL
        );

        INSERT INTO restaurant_settings_new (
          id, name, tagline, logo_url, open_time, close_time, availability_mode,
          temp_unavailable_until, closed_message, delivery_info, currency,
          sound_notifications, updated_at
        )
        SELECT
          id, name, tagline, logo_url, open_time, close_time,
          CASE
            WHEN availability_mode = 'closed' THEN 'manual_closed'
            WHEN availability_mode IN ('available', 'temp_closed', 'manual_closed') THEN availability_mode
            ELSE 'available'
          END,
          NULL,
          closed_message, delivery_info, currency, sound_notifications, updated_at
        FROM restaurant_settings;

        DROP TABLE restaurant_settings;
        ALTER TABLE restaurant_settings_new RENAME TO restaurant_settings;
        COMMIT;
      `);
    } catch (e) {
      db.exec('ROLLBACK;');
      throw e;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  const ordersTableRow = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'orders'"
    )
    .get() as { sql?: string } | undefined;

  if (
    ordersTableRow?.sql &&
    (!ordersTableRow.sql.includes('customer_session_id') ||
      !ordersTableRow.sql.includes("'accepted'") ||
      !ordersTableRow.sql.includes("'rejected'"))
  ) {
    db.exec('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE orders_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_number TEXT NOT NULL UNIQUE,
          customer_id INTEGER NULL REFERENCES customers(id) ON DELETE SET NULL,
          customer_session_id TEXT NULL,
          customer_name TEXT NOT NULL,
          room_number TEXT NOT NULL,
          phone TEXT NULL,
          notes TEXT NULL,
          status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'preparing', 'ready', 'delivered', 'rejected', 'cancelled')),
          subtotal INTEGER NOT NULL,
          discount_total INTEGER NOT NULL DEFAULT 0,
          total INTEGER NOT NULL,
          applied_offers_json TEXT NOT NULL DEFAULT '[]',
          payment_method TEXT NOT NULL DEFAULT 'cash_on_delivery',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        INSERT INTO orders_new (
          id, order_number, customer_id, customer_session_id, customer_name, room_number,
          phone, notes, status, subtotal, discount_total, total, applied_offers_json,
          payment_method, created_at, updated_at
        )
        SELECT
          id, order_number, customer_id, NULL, customer_name, room_number,
          phone, notes, status, subtotal, discount_total, total, applied_offers_json,
          payment_method, created_at, updated_at
        FROM orders;

        DROP TABLE orders;
        ALTER TABLE orders_new RENAME TO orders;
        CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
        CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(customer_session_id);
        COMMIT;
      `);
    } catch (e) {
      db.exec('ROLLBACK;');
      throw e;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // v2 migration: default sauces
  const versionRow = db.prepare('PRAGMA user_version').get() as {
    user_version?: number;
  };
  let userVersion = versionRow?.user_version ?? 0;

  if (userVersion < 2) {
    db.exec('BEGIN IMMEDIATE;');
    try {
      const sauceRows = db
        .prepare(
          "SELECT id FROM ingredients WHERE name IN ('مايونيز', 'صوص الجيريان')"
        )
        .all() as { id: number }[];
      const productRows = db
        .prepare('SELECT id FROM products')
        .all() as { id: number }[];

      const upsertDefault = db.prepare(
        `INSERT INTO product_ingredients (product_id, ingredient_id, role, custom_price, sort_order)
         VALUES (?, ?, 'default', NULL, 8)
         ON CONFLICT(product_id, ingredient_id) DO UPDATE SET role = 'default'`
      );

      for (const prod of productRows) {
        for (const sauce of sauceRows) {
          upsertDefault.run(prod.id, sauce.id);
        }
      }

      db.exec('PRAGMA user_version = 2; COMMIT;');
      userVersion = 2;
    } catch (e) {
      db.exec('ROLLBACK;');
      throw e;
    }
  }

  // v3 migration: add role column to admins & replace any legacy weak/non-Argon2id admin credentials
  if (userVersion < 3) {
    const adminCols = db
      .prepare('PRAGMA table_info(admins)')
      .all() as { name: string }[];
    if (!adminCols.some((c) => c.name === 'role')) {
      db.exec("ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'admin';");
    }

    const envUsername = process.env.ADMIN_USERNAME?.trim();
    const envPassword = process.env.ADMIN_PASSWORD;

    if (envUsername && envPassword) {
      const legacyWeak = db
        .prepare("SELECT id, password_hash FROM admins WHERE username = 'admin' OR password_hash NOT LIKE '$argon2id$%'")
        .all() as { id: number; password_hash: string }[];

      if (legacyWeak.length > 0) {
        db.prepare('DELETE FROM admin_sessions').run();
        db.prepare(
          'UPDATE admins SET username = ?, password_hash = ?, role = ? WHERE id = ?'
        ).run(
          envUsername,
          hashPasswordArgon2id(envPassword),
          'owner',
          legacyWeak[0].id
        );
      }
    }

    db.exec('PRAGMA user_version = 3;');
    userVersion = 3;
  }

  // v4 migration: keep مايونيز & صوص الجيريان as optional extras (role = 'extra') with default_checked = 1
  if (userVersion < 4) {
    const ingCols = db
      .prepare('PRAGMA table_info(ingredients)')
      .all() as { name: string }[];
    if (!ingCols.some((c) => c.name === 'default_checked')) {
      db.exec(
        'ALTER TABLE ingredients ADD COLUMN default_checked INTEGER NOT NULL DEFAULT 0;'
      );
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        "UPDATE ingredients SET default_checked = 1 WHERE name IN ('مايونيز', 'صوص الجيريان')"
      ).run();

      const sauceRows = db
        .prepare(
          "SELECT id FROM ingredients WHERE name IN ('مايونيز', 'صوص الجيريان')"
        )
        .all() as { id: number }[];
      const productRows = db
        .prepare('SELECT id FROM products')
        .all() as { id: number }[];

      const upsertExtra = db.prepare(
        `INSERT INTO product_ingredients (product_id, ingredient_id, role, custom_price, sort_order)
         VALUES (?, ?, 'extra', NULL, 10)
         ON CONFLICT(product_id, ingredient_id) DO UPDATE SET role = 'extra'`
      );

      for (const prod of productRows) {
        for (const sauce of sauceRows) {
          upsertExtra.run(prod.id, sauce.id);
        }
      }

      db.exec('PRAGMA user_version = 4; COMMIT;');
      userVersion = 4;
    } catch (e) {
      db.exec('ROLLBACK;');
      throw e;
    }
  }

  // v5 migration: support 'force_open' in restaurant_settings.availability_mode CHECK constraint
  if (userVersion < 5) {
    const curSettingsRow = db
      .prepare(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'restaurant_settings'"
      )
      .get() as { sql?: string } | undefined;

    if (curSettingsRow?.sql && !curSettingsRow.sql.includes("'force_open'")) {
      db.exec('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;');
      try {
        db.exec(`
          CREATE TABLE restaurant_settings_v5 (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            name TEXT NOT NULL,
            tagline TEXT NOT NULL,
            logo_url TEXT NOT NULL DEFAULT '',
            open_time TEXT NOT NULL DEFAULT '19:00',
            close_time TEXT NOT NULL DEFAULT '00:00',
            availability_mode TEXT NOT NULL DEFAULT 'available' CHECK (availability_mode IN ('available', 'force_open', 'temp_closed', 'manual_closed')),
            temp_unavailable_until TEXT NULL,
            closed_message TEXT NOT NULL,
            delivery_info TEXT NOT NULL,
            currency TEXT NOT NULL DEFAULT 'دج',
            sound_notifications INTEGER NOT NULL DEFAULT 1,
            updated_at TEXT NOT NULL
          );

          INSERT INTO restaurant_settings_v5
          SELECT * FROM restaurant_settings;

          DROP TABLE restaurant_settings;
          ALTER TABLE restaurant_settings_v5 RENAME TO restaurant_settings;
          COMMIT;
        `);
      } catch (e) {
        db.exec('ROLLBACK;');
        throw e;
      } finally {
        db.exec('PRAGMA foreign_keys = ON;');
      }
    }
    db.exec('PRAGMA user_version = 5;');
  }

  // v6 migration: add is_core to ingredients (meat is mandatory for burger recipes)
  // and remove duplicate 'لحم بقر' in favor of 'فيونداشي'
  if (userVersion < 6) {
    const ingCols = db
      .prepare('PRAGMA table_info(ingredients)')
      .all() as { name: string }[];
    if (!ingCols.some((c) => c.name === 'is_core')) {
      db.exec('ALTER TABLE ingredients ADD COLUMN is_core INTEGER NOT NULL DEFAULT 0;');
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        `UPDATE ingredients SET is_core = 1 WHERE name IN ('فيونداشي', 'بولياشي', 'لحم دجاج', 'لحم بقر')`
      ).run();

      const beefRow = db
        .prepare("SELECT id FROM ingredients WHERE name = 'لحم بقر' LIMIT 1")
        .get() as { id: number } | undefined;
      const viandeRow = db
        .prepare("SELECT id FROM ingredients WHERE name = 'فيونداشي' LIMIT 1")
        .get() as { id: number } | undefined;

      if (beefRow) {
        if (viandeRow) {
          const beefLinks = db
            .prepare(
              'SELECT product_id, role, custom_price, sort_order FROM product_ingredients WHERE ingredient_id = ?'
            )
            .all(beefRow.id) as {
              product_id: number;
              role: string;
              custom_price: number | null;
              sort_order: number;
            }[];

          for (const link of beefLinks) {
            if (link.role === 'default' || link.role === 'extra') {
              const existingViande = db
                .prepare(
                  'SELECT role FROM product_ingredients WHERE product_id = ? AND ingredient_id = ?'
                )
                .get(link.product_id, viandeRow.id) as { role: string } | undefined;

              const mergedRole =
                existingViande?.role === 'default' || link.role === 'default'
                  ? 'default'
                  : 'extra';

              db.prepare(
                `INSERT INTO product_ingredients (product_id, ingredient_id, role, custom_price, sort_order)
                 VALUES (?, ?, ?, ?, ?)
                 ON CONFLICT(product_id, ingredient_id) DO UPDATE SET
                   role = excluded.role,
                   custom_price = COALESCE(product_ingredients.custom_price, excluded.custom_price)`
              ).run(
                link.product_id,
                viandeRow.id,
                mergedRole,
                link.custom_price,
                link.sort_order
              );
            }
          }

          db.prepare(
            "UPDATE products SET description = REPLACE(description, 'لحم بقر', 'فيونداشي') WHERE description LIKE '%لحم بقر%'"
          ).run();

          db.prepare('DELETE FROM ingredients WHERE id = ?').run(beefRow.id);
        } else {
          db.prepare(
            "UPDATE ingredients SET name = 'فيونداشي', is_core = 1 WHERE id = ?"
          ).run(beefRow.id);
        }
      }

      db.exec('PRAGMA user_version = 6; COMMIT;');
      userVersion = 6;
    } catch (e) {
      db.exec('ROLLBACK;');
      throw e;
    }
  }

  // v7 migration: ensure uploaded_assets table exists for persistent images
  if (userVersion < 7) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS uploaded_assets (
        filename TEXT PRIMARY KEY,
        mime_type TEXT NOT NULL,
        data_base64 TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      PRAGMA user_version = 7;
    `);
  }
}

function seedInitialData(db: DatabaseSync) {
  const now = new Date().toISOString();

  const settingsRow = db
    .prepare('SELECT id FROM restaurant_settings WHERE id = 1')
    .get() as { id: number } | undefined;

  if (!settingsRow) {
    db.prepare(
      `INSERT INTO restaurant_settings (
        id, name, tagline, logo_url, open_time, close_time, availability_mode,
        temp_unavailable_until, closed_message, delivery_info, currency, sound_notifications, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`
    ).run(
      'برغر منتصف ليل',
      'متخليش الحجز ياكلك بالشر',
      '',
      '19:00',
      '00:00',
      'available',
      'المطعم مغلوق حالياً، نفتحو كل يوم من 19:00 لـ 00:00',
      'توصيل سريع مباشرة لباب غرفتك في الإقامة الجامعية — الدفع عند الاستلام',
      'دج',
      1,
      now
    );
  }

  // Bootstrap initial admin strictly from environment variables (never hardcoded weak defaults!)
  const adminRow = db.prepare('SELECT id FROM admins LIMIT 1').get() as
    | { id: number }
    | undefined;
  if (!adminRow) {
    const adminUsername = process.env.ADMIN_USERNAME?.trim();
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (adminUsername && adminPassword && adminPassword.length >= 12) {
      db.prepare(
        `INSERT INTO admins (username, display_name, role, password_hash, created_at)
         VALUES (?, ?, 'owner', ?, ?)`
      ).run(
        adminUsername,
        'مدير برغر منتصف ليل',
        hashPasswordArgon2id(adminPassword),
        now
      );
    } else {
      console.error(
        '[SECURITY] No admin account exists. Set strong ADMIN_USERNAME and ADMIN_PASSWORD (>= 12 chars) in environment variables.'
      );
    }
  }

  const productCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM products')
    .get() as { cnt: number };

  if (productCount.cnt === 0) {
    const ingredientSeed: {
      name: string;
      extraPrice: number;
      isCore: number;
      defaultChecked: number;
      sortOrder: number;
    }[] = [
      { name: 'فيونداشي', extraPrice: 0, isCore: 1, defaultChecked: 0, sortOrder: 1 },
      { name: 'بولياشي', extraPrice: 0, isCore: 1, defaultChecked: 0, sortOrder: 2 },
      { name: 'لحم دجاج', extraPrice: 0, isCore: 1, defaultChecked: 0, sortOrder: 3 },
      { name: 'طماطم', extraPrice: 0, isCore: 0, defaultChecked: 0, sortOrder: 4 },
      { name: 'سلطة', extraPrice: 0, isCore: 0, defaultChecked: 0, sortOrder: 5 },
      { name: 'شريحة جبن', extraPrice: 30, isCore: 0, defaultChecked: 0, sortOrder: 6 },
      { name: 'مايونيز', extraPrice: 0, isCore: 0, defaultChecked: 1, sortOrder: 7 },
      { name: 'صوص الجيريان', extraPrice: 0, isCore: 0, defaultChecked: 1, sortOrder: 8 },
      { name: 'هريسة', extraPrice: 0, isCore: 0, defaultChecked: 0, sortOrder: 9 },
      { name: 'بصلة', extraPrice: 0, isCore: 0, defaultChecked: 0, sortOrder: 10 },
    ];

    const insertIng = db.prepare(
      `INSERT INTO ingredients (name, extra_price, is_active, is_core, default_checked, sort_order, created_at)
       VALUES (?, ?, 1, ?, ?, ?, ?)`
    );
    const ingIds: Record<string, number> = {};
    for (const ing of ingredientSeed) {
      const res = insertIng.run(
        ing.name,
        ing.extraPrice,
        ing.isCore,
        ing.defaultChecked,
        ing.sortOrder,
        now
      );
      ingIds[ing.name] = Number(res.lastInsertRowid);
    }

    const insertProd = db.prepare(
      `INSERT INTO products (name, description, price, image_url, is_active, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?, ?)`
    );

    const classicId = Number(
      insertProd.run(
        'برغر كلاسيك',
        'فيونداشي طازج مشوي على الصاج مع طماطم وسلطة مقرمشة',
        200,
        '/images/classic-burger.jpg',
        1,
        now,
        now
      ).lastInsertRowid
    );

    const chickenId = Number(
      insertProd.run(
        'برغر دجاج',
        'بولياشي متبل ومشوي بإتقان مع طماطم طازجة وسلطة',
        150,
        '/images/chicken-burger.jpg',
        2,
        now,
        now
      ).lastInsertRowid
    );

    const mixId = Number(
      insertProd.run(
        'برغر ميكس',
        'مزيج لحم دجاج وفيونداشي مع شريحة جبن ذائبة، سلطة وطماطم',
        300,
        '/images/mix-burger.jpg',
        3,
        now,
        now
      ).lastInsertRowid
    );

    const linkStmt = db.prepare(
      `INSERT INTO product_ingredients (product_id, ingredient_id, role, custom_price, sort_order)
       VALUES (?, ?, ?, NULL, ?)`
    );

    ['فيونداشي', 'طماطم', 'سلطة'].forEach((name, idx) =>
      linkStmt.run(classicId, ingIds[name], 'default', idx + 1)
    );
    ['مايونيز', 'صوص الجيريان', 'هريسة', 'شريحة جبن', 'بصلة'].forEach(
      (name, idx) => linkStmt.run(classicId, ingIds[name], 'extra', idx + 10)
    );

    ['بولياشي', 'طماطم', 'سلطة'].forEach((name, idx) =>
      linkStmt.run(chickenId, ingIds[name], 'default', idx + 1)
    );
    ['مايونيز', 'صوص الجيريان', 'هريسة', 'شريحة جبن', 'بصلة'].forEach(
      (name, idx) => linkStmt.run(chickenId, ingIds[name], 'extra', idx + 10)
    );

    ['لحم دجاج', 'فيونداشي', 'سلطة', 'طماطم', 'شريحة جبن'].forEach(
      (name, idx) => linkStmt.run(mixId, ingIds[name], 'default', idx + 1)
    );
    ['مايونيز', 'صوص الجيريان', 'هريسة', 'بصلة'].forEach((name, idx) =>
      linkStmt.run(mixId, ingIds[name], 'extra', idx + 10)
    );

    const offerStart = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const offerEnd = new Date(
      Date.now() + 90 * 24 * 60 * 60 * 1000
    ).toISOString();

    const insertOffer = db.prepare(
      `INSERT INTO offers (
        title, description, image_url, offer_type, discount_value, buy_qty, get_qty,
        start_date, end_date, is_active, allow_stacking, created_at, updated_at
      ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    );

    const b3g1Id = Number(
      insertOffer.run(
        'اشترِ 3 برغر كلاسيك والرابع باطل!',
        'كي تطلب 3 برغر كلاسيك، الرابع يجيك هدية مجاناً',
        'buy_x_get_y',
        0,
        3,
        1,
        offerStart,
        offerEnd,
        1,
        now,
        now
      ).lastInsertRowid
    );
    db.prepare(
      'INSERT INTO offer_products (offer_id, product_id, required_qty) VALUES (?, ?, 1)'
    ).run(b3g1Id, classicId);

    const mixDiscountId = Number(
      insertOffer.run(
        'تخفيض 10% على برغر ميكس',
        'استمتع ببرغر ميكس باللحم والدجاج والجبن بتخفيض 10%',
        'percentage',
        10,
        null,
        null,
        offerStart,
        offerEnd,
        1,
        now,
        now
      ).lastInsertRowid
    );
    db.prepare(
      'INSERT INTO offer_products (offer_id, product_id, required_qty) VALUES (?, ?, 1)'
    ).run(mixDiscountId, mixId);

    const bundleId = Number(
      insertOffer.run(
        'ثنائي السهرة (كلاسيك + دجاج)',
        'باقة السهرة: برغر كلاسيك + برغر دجاج بسعر خاص 310 دج بدل 350 دج',
        'bundle',
        310,
        null,
        null,
        offerStart,
        offerEnd,
        0,
        now,
        now
      ).lastInsertRowid
    );
    const insOfferProd = db.prepare(
      'INSERT INTO offer_products (offer_id, product_id, required_qty) VALUES (?, ?, 1)'
    );
    insOfferProd.run(bundleId, classicId);
    insOfferProd.run(bundleId, chickenId);
  }
}

export function getDb(): DatabaseSync {
  if (!globalThis.__midnightBurgerDb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const db = new DatabaseSync(DB_PATH);
    initializeSchema(db);
    runSafeMigrations(db);
    db.exec(
      'CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(customer_session_id);'
    );
    seedInitialData(db);
    globalThis.__midnightBurgerDb = db;
  } else {
    runSafeMigrations(globalThis.__midnightBurgerDb);
  }
  return globalThis.__midnightBurgerDb;
}
