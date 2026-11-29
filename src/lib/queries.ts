import { getDb } from './db';
import { getAlgiersTodayDatePrefix } from './hours';
import { calculatePricedCart } from './pricing';
import type {
  AdminStats,
  AppliedOfferSummary,
  AvailabilityMode,
  CartItemInput,
  CustomerInfo,
  Ingredient,
  IngredientRole,
  Offer,
  OfferProductItem,
  OrderItemCustomizationRecord,
  OrderItemRecord,
  OrderRecord,
  OrderReviewRecord,
  OrderStatus,
  Product,
  ProductIngredientConfig,
  RestaurantSettings,
} from './types';

function mapSettingsRow(row: Record<string, unknown>): RestaurantSettings {
  return {
    id: Number(row.id),
    name: String(row.name),
    tagline: String(row.tagline),
    logoUrl: String(row.logo_url ?? ''),
    openTime: String(row.open_time),
    closeTime: String(row.close_time),
    availabilityMode: String(row.availability_mode) as AvailabilityMode,
    tempUnavailableUntil: row.temp_unavailable_until
      ? String(row.temp_unavailable_until)
      : null,
    closedMessage: String(row.closed_message),
    deliveryInfo: String(row.delivery_info),
    currency: String(row.currency),
    soundNotifications: Boolean(row.sound_notifications),
    updatedAt: String(row.updated_at),
  };
}

export function getRestaurantSettings(): RestaurantSettings {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM restaurant_settings WHERE id = 1')
    .get() as Record<string, unknown>;

  const settings = mapSettingsRow(row);

  // Auto-expire temporary closure in DB once timer passes
  if (settings.availabilityMode === 'temp_closed') {
    const untilMs = settings.tempUnavailableUntil
      ? new Date(settings.tempUnavailableUntil).getTime()
      : 0;
    if (!settings.tempUnavailableUntil || Number.isNaN(untilMs) || untilMs <= Date.now()) {
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE restaurant_settings
         SET availability_mode = 'available', temp_unavailable_until = NULL, updated_at = ?
         WHERE id = 1`
      ).run(now);
      settings.availabilityMode = 'available';
      settings.tempUnavailableUntil = null;
      settings.updatedAt = now;
    }
  }

  return settings;
}

export function updateRestaurantSettings(
  patch: Partial<{
    name: string;
    tagline: string;
    logoUrl: string;
    openTime: string;
    closeTime: string;
    availabilityMode: AvailabilityMode;
    tempUnavailableUntil: string | null;
    closedMessage: string;
    deliveryInfo: string;
    currency: string;
    soundNotifications: boolean;
  }>
): RestaurantSettings {
  const db = getDb();
  const current = getRestaurantSettings();
  const now = new Date().toISOString();

  const nextMode = patch.availabilityMode ?? current.availabilityMode;
  const nextTempUntil =
    nextMode === 'temp_closed'
      ? patch.tempUnavailableUntil !== undefined
        ? patch.tempUnavailableUntil
        : current.tempUnavailableUntil
      : null;

  db.prepare(
    `UPDATE restaurant_settings SET
      name = ?,
      tagline = ?,
      logo_url = ?,
      open_time = ?,
      close_time = ?,
      availability_mode = ?,
      temp_unavailable_until = ?,
      closed_message = ?,
      delivery_info = ?,
      currency = ?,
      sound_notifications = ?,
      updated_at = ?
    WHERE id = 1`
  ).run(
    patch.name ?? current.name,
    patch.tagline ?? current.tagline,
    patch.logoUrl ?? current.logoUrl,
    patch.openTime ?? current.openTime,
    patch.closeTime ?? current.closeTime,
    nextMode,
    nextTempUntil,
    patch.closedMessage ?? current.closedMessage,
    patch.deliveryInfo ?? current.deliveryInfo,
    patch.currency ?? current.currency,
    (patch.soundNotifications ?? current.soundNotifications) ? 1 : 0,
    now
  );

  return getRestaurantSettings();
}

export function listIngredients(includeInactive = true): Ingredient[] {
  const db = getDb();
  const sql = includeInactive
    ? 'SELECT * FROM ingredients ORDER BY sort_order ASC, id ASC'
    : 'SELECT * FROM ingredients WHERE is_active = 1 ORDER BY sort_order ASC, id ASC';
  const rows = db.prepare(sql).all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    extraPrice: Number(r.extra_price),
    isActive: Boolean(r.is_active),
    isCore: Boolean(r.is_core),
    defaultChecked: Boolean(r.default_checked),
    sortOrder: Number(r.sort_order),
  }));
}

export function listProducts(includeInactive = false): Product[] {
  const db = getDb();
  const productRows = (
    includeInactive
      ? db.prepare('SELECT * FROM products ORDER BY sort_order ASC, id ASC').all()
      : db
        .prepare(
          'SELECT * FROM products WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
        )
        .all()
  ) as Record<string, unknown>[];

  const linkRows = db
    .prepare(
      `SELECT pi.product_id, pi.ingredient_id, pi.role, pi.custom_price, pi.sort_order,
              i.name AS ingredient_name, i.extra_price AS base_extra_price,
              i.is_active AS ingredient_active, i.is_core AS ingredient_is_core,
              i.default_checked AS default_checked
       FROM product_ingredients pi
       JOIN ingredients i ON i.id = pi.ingredient_id
       ORDER BY pi.sort_order ASC, pi.id ASC`
    )
    .all() as Record<string, unknown>[];

  const linksByProduct = new Map<number, ProductIngredientConfig[]>();
  for (const r of linkRows) {
    const pid = Number(r.product_id);
    const list = linksByProduct.get(pid) ?? [];
    const effectivePrice =
      r.custom_price !== null && r.custom_price !== undefined
        ? Number(r.custom_price)
        : Number(r.base_extra_price);

    list.push({
      ingredientId: Number(r.ingredient_id),
      name: String(r.ingredient_name),
      role: String(r.role) as IngredientRole,
      extraPrice: effectivePrice,
      isActive: Boolean(r.ingredient_active),
      isCore: Boolean(r.ingredient_is_core),
      defaultChecked: Boolean(r.default_checked),
      sortOrder: Number(r.sort_order),
    });
    linksByProduct.set(pid, list);
  }

  return productRows.map((p) => {
    const id = Number(p.id);
    const allLinks = linksByProduct.get(id) ?? [];
    const unavailableCoreIngredients = allLinks
      .filter((l) => l.role === 'default' && l.isCore && !l.isActive)
      .map((l) => l.name);

    return {
      id,
      name: String(p.name),
      description: String(p.description),
      price: Number(p.price),
      imageUrl: String(p.image_url),
      isActive: Boolean(p.is_active),
      sortOrder: Number(p.sort_order),
      defaultIngredients: allLinks.filter(
        (l) => l.role === 'default' && (includeInactive || l.isActive)
      ),
      extraIngredients: allLinks.filter((l) => l.role === 'extra' && l.isActive),
      allLinks,
      unavailableCoreIngredients,
    };
  });
}

export function listOffers(includeInactive = false): Offer[] {
  const db = getDb();
  const rows = (
    includeInactive
      ? db.prepare('SELECT * FROM offers ORDER BY id DESC').all()
      : db
        .prepare('SELECT * FROM offers WHERE is_active = 1 ORDER BY id DESC')
        .all()
  ) as Record<string, unknown>[];

  const offerProdRows = db
    .prepare(
      `SELECT op.offer_id, op.product_id, op.required_qty, p.name AS product_name
       FROM offer_products op
       JOIN products p ON p.id = op.product_id`
    )
    .all() as Record<string, unknown>[];

  const prodMap = new Map<number, OfferProductItem[]>();
  for (const r of offerProdRows) {
    const oid = Number(r.offer_id);
    const list = prodMap.get(oid) ?? [];
    list.push({
      productId: Number(r.product_id),
      productName: String(r.product_name),
      requiredQty: Number(r.required_qty),
    });
    prodMap.set(oid, list);
  }

  return rows.map((r) => ({
    id: Number(r.id),
    title: String(r.title),
    description: String(r.description),
    imageUrl: r.image_url ? String(r.image_url) : null,
    offerType: String(r.offer_type) as Offer['offerType'],
    discountValue: Number(r.discount_value),
    buyQty: r.buy_qty !== null ? Number(r.buy_qty) : null,
    getQty: r.get_qty !== null ? Number(r.get_qty) : null,
    startDate: String(r.start_date),
    endDate: String(r.end_date),
    isActive: Boolean(r.is_active),
    allowStacking: Boolean(r.allow_stacking),
    products: prodMap.get(Number(r.id)) ?? [],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

function hydrateOrders(orderRows: Record<string, unknown>[]): OrderRecord[] {
  if (orderRows.length === 0) return [];
  const db = getDb();
  const orderIds = orderRows.map((o) => Number(o.id));
  const placeholders = orderIds.map(() => '?').join(',');

  const itemRows = db
    .prepare(
      `SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`
    )
    .all(...orderIds) as Record<string, unknown>[];

  const itemIds = itemRows.map((i) => Number(i.id));
  const customMap = new Map<number, OrderItemCustomizationRecord[]>();

  if (itemIds.length > 0) {
    const itemPlaceholders = itemIds.map(() => '?').join(',');
    const customRows = db
      .prepare(
        `SELECT * FROM order_item_customizations WHERE order_item_id IN (${itemPlaceholders}) ORDER BY id ASC`
      )
      .all(...itemIds) as Record<string, unknown>[];

    for (const c of customRows) {
      const oiId = Number(c.order_item_id);
      const list = customMap.get(oiId) ?? [];
      list.push({
        id: Number(c.id),
        ingredientId: c.ingredient_id !== null ? Number(c.ingredient_id) : null,
        ingredientName: String(c.ingredient_name),
        action: String(c.action) as OrderItemCustomizationRecord['action'],
        extraPrice: Number(c.extra_price),
      });
      customMap.set(oiId, list);
    }
  }

  const itemsByOrder = new Map<number, OrderItemRecord[]>();
  for (const ir of itemRows) {
    const oid = Number(ir.order_id);
    const id = Number(ir.id);
    const list = itemsByOrder.get(oid) ?? [];
    list.push({
      id,
      productId: ir.product_id !== null ? Number(ir.product_id) : null,
      productName: String(ir.product_name),
      basePrice: Number(ir.base_price),
      unitPrice: Number(ir.unit_price),
      quantity: Number(ir.quantity),
      lineTotal: Number(ir.line_total),
      configSignature: String(ir.config_signature),
      customizations: customMap.get(id) ?? [],
    });
    itemsByOrder.set(oid, list);
  }

  const reviewRows = db
    .prepare(
      `SELECT * FROM order_reviews WHERE order_id IN (${placeholders})`
    )
    .all(...orderIds) as Record<string, unknown>[];

  const reviewByOrder = new Map<number, OrderReviewRecord>();
  for (const r of reviewRows) {
    reviewByOrder.set(Number(r.order_id), {
      id: Number(r.id),
      orderId: Number(r.order_id),
      orderNumber: String(r.order_number),
      rating: Number(r.rating),
      comment: String(r.comment),
      createdAt: String(r.created_at),
    });
  }

  return orderRows.map((o) => {
    let appliedOffers: AppliedOfferSummary[] = [];
    try {
      appliedOffers = JSON.parse(String(o.applied_offers_json || '[]'));
    } catch {
      appliedOffers = [];
    }

    return {
      id: Number(o.id),
      orderNumber: String(o.order_number),
      customerId: o.customer_id !== null ? Number(o.customer_id) : null,
      customerSessionId: o.customer_session_id
        ? String(o.customer_session_id)
        : null,
      customerName: String(o.customer_name),
      roomNumber: String(o.room_number),
      phone: o.phone ? String(o.phone) : null,
      notes: o.notes ? String(o.notes) : null,
      status: String(o.status) as OrderStatus,
      subtotal: Number(o.subtotal),
      discountTotal: Number(o.discount_total),
      total: Number(o.total),
      appliedOffers,
      paymentMethod: String(o.payment_method),
      createdAt: String(o.created_at),
      updatedAt: String(o.updated_at),
      items: itemsByOrder.get(Number(o.id)) ?? [],
      review: reviewByOrder.get(Number(o.id)) ?? null,
    };
  });
}

export function getOrderById(id: number): OrderRecord | null {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM orders WHERE id = ?')
    .all(id) as Record<string, unknown>[];
  return hydrateOrders(rows)[0] ?? null;
}

export function getOrderByNumber(orderNumber: string): OrderRecord | null {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM orders WHERE order_number = ?')
    .all(orderNumber) as Record<string, unknown>[];
  return hydrateOrders(rows)[0] ?? null;
}

export function listCustomerOrders(customerSessionId: string): OrderRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      'SELECT * FROM orders WHERE customer_session_id = ? ORDER BY id DESC LIMIT 100'
    )
    .all(customerSessionId) as Record<string, unknown>[];
  return hydrateOrders(rows);
}

export function listOrders(options?: {
  status?: string;
  search?: string;
  limit?: number;
}): OrderRecord[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (options?.status && options.status !== 'all') {
    clauses.push('status = ?');
    params.push(options.status);
  }

  if (options?.search && options.search.trim().length > 0) {
    const q = `%${options.search.trim()}%`;
    clauses.push(
      '(order_number LIKE ? OR customer_name LIKE ? OR room_number LIKE ?)'
    );
    params.push(q, q, q);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = options?.limit ? `LIMIT ${Number(options.limit)}` : 'LIMIT 150';

  const rows = db
    .prepare(`SELECT * FROM orders ${where} ORDER BY id DESC ${limit}`)
    .all(...params) as Record<string, unknown>[];

  return hydrateOrders(rows);
}

export function createOrderInDb(params: {
  customer: CustomerInfo;
  customerSessionId: string;
  items: CartItemInput[];
  notes?: string;
}): OrderRecord {
  const db = getDb();
  const products = listProducts(false);
  const offers = listOffers(false);
  const priced = calculatePricedCart(params.items, products, offers);

  if (priced.lines.length === 0) {
    throw new Error('السلة فارغة أو تحتوي على منتجات غير متوفرة');
  }

  const now = new Date().toISOString();
  const cleanName = params.customer.name.trim();
  const cleanRoom = params.customer.roomNumber.trim();
  const cleanPhone = params.customer.phone.trim() || null;
  const cleanNotes = params.notes?.trim() || null;

  db.exec('BEGIN IMMEDIATE');
  try {
    const existingCustomer = db
      .prepare(
        'SELECT id FROM customers WHERE name = ? AND room_number = ? LIMIT 1'
      )
      .get(cleanName, cleanRoom) as { id: number } | undefined;

    let customerId: number;
    if (existingCustomer) {
      customerId = existingCustomer.id;
      db.prepare(
        'UPDATE customers SET phone = COALESCE(?, phone), updated_at = ? WHERE id = ?'
      ).run(cleanPhone, now, customerId);
    } else {
      const res = db
        .prepare(
          'INSERT INTO customers (name, room_number, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
        )
        .run(cleanName, cleanRoom, cleanPhone, now, now);
      customerId = Number(res.lastInsertRowid);
    }

    const maxRow = db
      .prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM orders')
      .get() as { max_id: number };
    const orderNumber = String(1001 + Number(maxRow.max_id));

    const orderRes = db
      .prepare(
        `INSERT INTO orders (
          order_number, customer_id, customer_session_id, customer_name, room_number, phone, notes,
          status, subtotal, discount_total, total, applied_offers_json, payment_method,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, 'cash_on_delivery', ?, ?)`
      )
      .run(
        orderNumber,
        customerId,
        params.customerSessionId,
        cleanName,
        cleanRoom,
        cleanPhone,
        cleanNotes,
        priced.subtotal,
        priced.discountTotal,
        priced.total,
        JSON.stringify(priced.appliedOffers),
        now,
        now
      );

    const orderId = Number(orderRes.lastInsertRowid);

    const insertItem = db.prepare(
      `INSERT INTO order_items (
        order_id, product_id, product_name, base_price, unit_price, quantity, line_total, config_signature
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertCustom = db.prepare(
      `INSERT INTO order_item_customizations (
        order_item_id, ingredient_id, ingredient_name, action, extra_price
      ) VALUES (?, ?, ?, ?, ?)`
    );

    for (const line of priced.lines) {
      const itemRes = insertItem.run(
        orderId,
        line.productId,
        line.productName,
        line.basePrice,
        line.unitPrice,
        line.quantity,
        line.lineSubtotal,
        line.signature
      );
      const orderItemId = Number(itemRes.lastInsertRowid);

      for (const k of line.keptIngredients) {
        insertCustom.run(orderItemId, k.id, k.name, 'kept', 0);
      }
      for (const r of line.removedIngredients) {
        insertCustom.run(orderItemId, r.id, r.name, 'removed', 0);
      }
      for (const a of line.addedIngredients) {
        insertCustom.run(orderItemId, a.id, a.name, 'added', a.price);
      }
    }

    db.exec('COMMIT');
    return getOrderById(orderId)!;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function updateOrderStatusInDb(
  orderId: number,
  status: OrderStatus
): OrderRecord | null {
  const db = getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
    .run(status, now, orderId);
  if (res.changes === 0) return null;
  return getOrderById(orderId);
}

export type CancelOrderResult =
  | { ok: true; order: OrderRecord }
  | { ok: false; code: 'NOT_FOUND' | 'FORBIDDEN' | 'CANNOT_CANCEL'; status?: OrderStatus };

export function cancelCustomerOrderInDb(
  orderNumber: string,
  customerSessionId: string
): CancelOrderResult {
  const db = getDb();
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db
      .prepare('SELECT id, customer_session_id, status FROM orders WHERE order_number = ?')
      .get(orderNumber) as
      | { id: number; customer_session_id: string | null; status: OrderStatus }
      | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      return { ok: false, code: 'NOT_FOUND' };
    }

    if (!row.customer_session_id || row.customer_session_id !== customerSessionId) {
      db.exec('ROLLBACK');
      return { ok: false, code: 'FORBIDDEN' };
    }

    if (row.status !== 'new') {
      db.exec('ROLLBACK');
      return { ok: false, code: 'CANNOT_CANCEL', status: row.status };
    }

    db.prepare(
      "UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?"
    ).run(now, row.id);

    db.exec('COMMIT');
    return { ok: true, order: getOrderById(row.id)! };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export type SubmitReviewResult =
  | { ok: true; order: OrderRecord }
  | {
    ok: false;
    code:
    | 'NOT_FOUND'
    | 'FORBIDDEN'
    | 'NOT_DELIVERED'
    | 'ALREADY_REVIEWED'
    | 'INVALID';
  };

export function submitOrderReviewInDb(params: {
  orderNumber: string;
  customerSessionId: string;
  rating: number;
  comment: string;
}): SubmitReviewResult {
  const cleanComment = params.comment.trim();
  const cleanRating = Math.min(5, Math.max(1, Math.round(params.rating || 5)));
  if (cleanComment.length < 2 || cleanComment.length > 500) {
    return { ok: false, code: 'INVALID' };
  }

  const db = getDb();
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const orderRow = db
      .prepare(
        'SELECT id, customer_session_id, status FROM orders WHERE order_number = ?'
      )
      .get(params.orderNumber) as
      | { id: number; customer_session_id: string | null; status: OrderStatus }
      | undefined;

    if (!orderRow) {
      db.exec('ROLLBACK');
      return { ok: false, code: 'NOT_FOUND' };
    }

    if (
      !orderRow.customer_session_id ||
      orderRow.customer_session_id !== params.customerSessionId
    ) {
      db.exec('ROLLBACK');
      return { ok: false, code: 'FORBIDDEN' };
    }

    if (orderRow.status !== 'delivered') {
      db.exec('ROLLBACK');
      return { ok: false, code: 'NOT_DELIVERED' };
    }

    const existing = db
      .prepare('SELECT id FROM order_reviews WHERE order_id = ?')
      .get(orderRow.id) as { id: number } | undefined;

    if (existing) {
      db.exec('ROLLBACK');
      return { ok: false, code: 'ALREADY_REVIEWED' };
    }

    db.prepare(
      `INSERT INTO order_reviews (order_id, order_number, customer_session_id, rating, comment, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      orderRow.id,
      params.orderNumber,
      params.customerSessionId,
      cleanRating,
      cleanComment,
      now
    );

    db.exec('COMMIT');
    return { ok: true, order: getOrderById(orderRow.id)! };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getAdminStats(): AdminStats {
  const db = getDb();
  const todayPrefix = getAlgiersTodayDatePrefix();

  const allOrders = db
    .prepare('SELECT id, total, status, created_at FROM orders ORDER BY id DESC')
    .all() as { id: number; total: number; status: string; created_at: string }[];

  const algiersDateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Algiers',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const algiersHourFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Algiers',
    hour: '2-digit',
    hour12: false,
  });

  let todayOrdersCount = 0;
  let todayRevenue = 0;
  let pendingCount = 0;
  let acceptedCount = 0;
  let preparingCount = 0;
  let readyCount = 0;
  let deliveredCount = 0;
  let rejectedCount = 0;
  let cancelledCount = 0;

  const hourBuckets = new Map<string, { revenue: number; orders: number }>([
    ['19:00', { revenue: 0, orders: 0 }],
    ['20:00', { revenue: 0, orders: 0 }],
    ['21:00', { revenue: 0, orders: 0 }],
    ['22:00', { revenue: 0, orders: 0 }],
    ['23:00', { revenue: 0, orders: 0 }],
    ['00:00', { revenue: 0, orders: 0 }],
  ]);

  const todayOrderIds: number[] = [];

  for (const o of allOrders) {
    if (o.status === 'new') pendingCount++;
    else if (o.status === 'accepted') acceptedCount++;
    else if (o.status === 'preparing') preparingCount++;
    else if (o.status === 'ready') readyCount++;
    else if (o.status === 'delivered') deliveredCount++;
    else if (o.status === 'rejected') rejectedCount++;
    else if (o.status === 'cancelled') cancelledCount++;

    const createdDate = new Date(o.created_at);
    const localDay = algiersDateFormatter.format(createdDate);
    if (localDay === todayPrefix) {
      todayOrdersCount++;
      if (o.status !== 'cancelled' && o.status !== 'rejected') {
        todayRevenue += Number(o.total);
        todayOrderIds.push(o.id);
      }
      const hourNum = Number.parseInt(
        algiersHourFormatter.format(createdDate),
        10
      );
      const label = `${String(hourNum % 24).padStart(2, '0')}:00`;
      const existing = hourBuckets.get(label) ?? { revenue: 0, orders: 0 };
      existing.orders += 1;
      if (o.status !== 'cancelled' && o.status !== 'rejected') {
        existing.revenue += Number(o.total);
      }
      hourBuckets.set(label, existing);
    }
  }

  let topProducts: { name: string; quantity: number; revenue: number }[] = [];
  if (todayOrderIds.length > 0) {
    const ph = todayOrderIds.map(() => '?').join(',');
    const rows = db
      .prepare(
        `SELECT product_name, SUM(quantity) AS qty, SUM(line_total) AS rev
         FROM order_items
         WHERE order_id IN (${ph})
         GROUP BY product_name
         ORDER BY qty DESC
         LIMIT 5`
      )
      .all(...todayOrderIds) as {
        product_name: string;
        qty: number;
        rev: number;
      }[];
    topProducts = rows.map((r) => ({
      name: r.product_name,
      quantity: Number(r.qty),
      revenue: Number(r.rev),
    }));
  }

  const hourlySales = Array.from(hourBuckets.entries()).map(([hour, data]) => ({
    hour,
    revenue: data.revenue,
    orders: data.orders,
  }));

  return {
    todayOrdersCount,
    todayRevenue,
    pendingCount,
    acceptedCount,
    preparingCount,
    readyCount,
    deliveredCount,
    rejectedCount,
    cancelledCount,
    hourlySales,
    topProducts,
  };
}
