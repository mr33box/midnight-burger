import { getDb } from './db';
import type { IngredientRole } from './types';

export interface ProductIngredientLinkInput {
  ingredientId: number;
  role: IngredientRole;
  customPrice?: number | null;
  sortOrder?: number;
}

export function syncProductIngredients(
  productId: number,
  links: ProductIngredientLinkInput[]
): void {
  const db = getDb();
  db.prepare('DELETE FROM product_ingredients WHERE product_id = ?').run(
    productId
  );

  const insert = db.prepare(
    `INSERT INTO product_ingredients (product_id, ingredient_id, role, custom_price, sort_order)
     VALUES (?, ?, ?, ?, ?)`
  );

  const seen = new Set<number>();
  links.forEach((link, idx) => {
    if (seen.has(link.ingredientId)) return;
    seen.add(link.ingredientId);
    insert.run(
      productId,
      link.ingredientId,
      link.role,
      link.customPrice !== undefined && link.customPrice !== null
        ? Math.max(0, Math.round(link.customPrice))
        : null,
      link.sortOrder ?? idx + 1
    );
  });
}

export function syncOfferProducts(
  offerId: number,
  products: { productId: number; requiredQty?: number }[]
): void {
  const db = getDb();
  db.prepare('DELETE FROM offer_products WHERE offer_id = ?').run(offerId);

  const insert = db.prepare(
    `INSERT INTO offer_products (offer_id, product_id, required_qty)
     VALUES (?, ?, ?)`
  );

  const seen = new Set<number>();
  for (const item of products) {
    if (seen.has(item.productId)) continue;
    seen.add(item.productId);
    insert.run(
      offerId,
      item.productId,
      Math.max(1, Math.round(item.requiredQty ?? 1))
    );
  }
}
