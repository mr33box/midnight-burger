import type {
  AppliedOfferSummary,
  CartItemInput,
  Offer,
  PricedCart,
  Product,
  ResolvedCartLine,
} from './types';

/**
 * Generates a deterministic canonical key for a burger customization.
 * Identical product + removed defaults + added extras always yield the exact same signature.
 */
export function buildConfigSignature(
  productId: number,
  removedIngredientIds: number[],
  addedIngredientIds: number[]
): string {
  const rem = Array.from(new Set(removedIngredientIds))
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b);
  const add = Array.from(new Set(addedIngredientIds))
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b);

  return `p${productId}:r[${rem.join(',')}]:a[${add.join(',')}]`;
}

/**
 * Merges a new or updated item into an existing cart list by configuration signature.
 */
export function mergeCartItems(items: CartItemInput[]): CartItemInput[] {
  const map = new Map<string, CartItemInput>();
  for (const item of items) {
    if (item.quantity <= 0) continue;
    const signature = buildConfigSignature(
      item.productId,
      item.removedIngredientIds,
      item.addedIngredientIds
    );
    const existing = map.get(signature);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      map.set(signature, {
        id: signature,
        productId: item.productId,
        quantity: item.quantity,
        removedIngredientIds: Array.from(
          new Set(item.removedIngredientIds)
        ).sort((a, b) => a - b),
        addedIngredientIds: Array.from(
          new Set(item.addedIngredientIds)
        ).sort((a, b) => a - b),
      });
    }
  }
  return Array.from(map.values());
}

/**
 * Edits either an entire grouped item or splits a single burger out of a grouped quantity.
 */
export function applyCartItemEdit(
  items: CartItemInput[],
  originalSignature: string,
  newRemovedIds: number[],
  newAddedIds: number[],
  splitSingleUnit: boolean
): CartItemInput[] {
  const target = items.find((i) => i.id === originalSignature);
  if (!target) return items;

  const nextSignature = buildConfigSignature(
    target.productId,
    newRemovedIds,
    newAddedIds
  );

  // If configuration didn't change, nothing to split or merge
  if (nextSignature === originalSignature) {
    return items;
  }

  const nextList: CartItemInput[] = [];

  for (const item of items) {
    if (item.id !== originalSignature) {
      nextList.push({ ...item });
      continue;
    }

    if (splitSingleUnit && item.quantity > 1) {
      // Keep remaining quantity with original customization
      nextList.push({
        ...item,
        quantity: item.quantity - 1,
      });
      // Add 1 unit with the new customization
      nextList.push({
        id: nextSignature,
        productId: item.productId,
        quantity: 1,
        removedIngredientIds: newRemovedIds,
        addedIngredientIds: newAddedIds,
      });
    } else {
      // Replace whole group customization
      nextList.push({
        id: nextSignature,
        productId: item.productId,
        quantity: item.quantity,
        removedIngredientIds: newRemovedIds,
        addedIngredientIds: newAddedIds,
      });
    }
  }

  return mergeCartItems(nextList);
}

export function isOfferCurrentlyValid(
  offer: Offer,
  now: Date = new Date()
): boolean {
  if (!offer.isActive) return false;
  const start = new Date(offer.startDate).getTime();
  const end = new Date(offer.endDate).getTime();
  const current = now.getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  return current >= start && current <= end;
}

export function isProductAvailable(product: Product): boolean {
  return (
    product.isActive &&
    (!product.unavailableCoreIngredients ||
      product.unavailableCoreIngredients.length === 0)
  );
}

/**
 * Resolves cart lines against authoritative product catalog & computes promotions.
 * Used identically on the server (before persisting orders) and on the client (for live totals).
 */
export function calculatePricedCart(
  rawItems: CartItemInput[],
  products: Product[],
  offers: Offer[],
  now: Date = new Date()
): PricedCart {
  const productMap = new Map<number, Product>(
    products.filter((p) => isProductAvailable(p)).map((p) => [p.id, p])
  );

  const mergedInputs = mergeCartItems(rawItems);
  const lines: ResolvedCartLine[] = [];

  for (const input of mergedInputs) {
    const product = productMap.get(input.productId);
    if (!product) continue;

    // Only non-core default ingredients can be removed by customers
    const defaultMap = new Map(
      product.defaultIngredients
        .filter((d) => !d.isCore)
        .map((d) => [d.ingredientId, d])
    );
    const extraMap = new Map(
      product.extraIngredients
        .filter((e) => e.isActive)
        .map((e) => [e.ingredientId, e])
    );

    const validRemovedIds = Array.from(
      new Set(input.removedIngredientIds.filter((id) => defaultMap.has(id)))
    ).sort((a, b) => a - b);

    const validAddedIds = Array.from(
      new Set(input.addedIngredientIds.filter((id) => extraMap.has(id)))
    ).sort((a, b) => a - b);

    const removedSet = new Set(validRemovedIds);

    const keptIngredients = product.defaultIngredients
      .filter((d) => !removedSet.has(d.ingredientId))
      .map((d) => ({ id: d.ingredientId, name: d.name }));

    const removedIngredients = product.defaultIngredients
      .filter((d) => removedSet.has(d.ingredientId))
      .map((d) => ({ id: d.ingredientId, name: d.name }));

    const addedIngredients = validAddedIds.map((id) => {
      const ext = extraMap.get(id)!;
      return { id: ext.ingredientId, name: ext.name, price: ext.extraPrice };
    });

    const extrasPrice = addedIngredients.reduce((acc, a) => acc + a.price, 0);
    const unitPrice = product.price + extrasPrice;
    const lineSubtotal = unitPrice * input.quantity;
    const signature = buildConfigSignature(
      product.id,
      validRemovedIds,
      validAddedIds
    );

    lines.push({
      signature,
      productId: product.id,
      productName: product.name,
      imageUrl: product.imageUrl,
      basePrice: product.price,
      extrasPrice,
      unitPrice,
      quantity: input.quantity,
      lineSubtotal,
      keptIngredients,
      removedIngredients,
      addedIngredients,
      removedIngredientIds: validRemovedIds,
      addedIngredientIds: validAddedIds,
    });
  }

  const subtotal = lines.reduce((sum, l) => sum + l.lineSubtotal, 0);
  const totalItemsCount = lines.reduce((sum, l) => sum + l.quantity, 0);

  if (lines.length === 0) {
    return {
      lines: [],
      subtotal: 0,
      discountTotal: 0,
      total: 0,
      appliedOffers: [],
      totalItemsCount: 0,
    };
  }

  // Expand unit-level prices per productId so promotions (especially Buy X Get Y & Bundles)
  // can deterministically pick the optimal discount without stacking unless allowed.
  const unitsByProduct = new Map<
    number,
    { unitPrice: number; basePrice: number; usedByNonStackable: boolean }[]
  >();

  for (const line of lines) {
    const arr = unitsByProduct.get(line.productId) ?? [];
    for (let i = 0; i < line.quantity; i++) {
      arr.push({
        unitPrice: line.unitPrice,
        basePrice: line.basePrice,
        usedByNonStackable: false,
      });
    }
    unitsByProduct.set(line.productId, arr);
  }

  // Sort each product's units ascending by price so Buy X Get Y discounts cheapest units fairly
  for (const arr of unitsByProduct.values()) {
    arr.sort((a, b) => a.unitPrice - b.unitPrice);
  }

  const validOffers = offers.filter((o) => isOfferCurrentlyValid(o, now));

  // Score each offer independently first to apply highest-value non-stacking offers first
  function evaluateOffer(
    offer: Offer,
    respectNonStackable: boolean
  ): {
    amount: number;
    consumedUnits: { productId: number; index: number }[];
  } {
    const applicableIds = offer.products.map((p) => p.productId);
    if (applicableIds.length === 0) {
      return { amount: 0, consumedUnits: [] };
    }

    if (offer.offerType === 'percentage' || offer.offerType === 'fixed') {
      let amount = 0;
      const consumedUnits: { productId: number; index: number }[] = [];

      for (const pid of applicableIds) {
        const units = unitsByProduct.get(pid) ?? [];
        units.forEach((unit, idx) => {
          if (respectNonStackable && unit.usedByNonStackable) return;
          let unitDisc = 0;
          if (offer.offerType === 'percentage') {
            unitDisc = Math.round((unit.unitPrice * offer.discountValue) / 100);
          } else {
            unitDisc = Math.min(unit.unitPrice, offer.discountValue);
          }
          if (unitDisc > 0) {
            amount += unitDisc;
            consumedUnits.push({ productId: pid, index: idx });
          }
        });
      }
      return { amount, consumedUnits };
    }

    if (offer.offerType === 'buy_x_get_y') {
      const buyQty = offer.buyQty ?? 0;
      const getQty = offer.getQty ?? 0;
      if (buyQty <= 0 || getQty <= 0) {
        return { amount: 0, consumedUnits: [] };
      }
      const groupSize = buyQty + getQty;

      // Pool all eligible units across applicable products
      const pool: { productId: number; index: number; price: number }[] = [];
      for (const pid of applicableIds) {
        const units = unitsByProduct.get(pid) ?? [];
        units.forEach((u, idx) => {
          if (respectNonStackable && u.usedByNonStackable) return;
          pool.push({ productId: pid, index: idx, price: u.basePrice });
        });
      }

      if (pool.length < groupSize) {
        return { amount: 0, consumedUnits: [] };
      }

      // Sort pool ascending so free items are the lowest base-price items in each group
      pool.sort((a, b) => a.price - b.price);
      const freeCount = Math.floor(pool.length / groupSize) * getQty;
      const groupsCount = Math.floor(pool.length / groupSize);
      const totalConsumed = groupsCount * groupSize;

      let amount = 0;
      for (let i = 0; i < freeCount; i++) {
        amount += pool[i].price;
      }

      const consumedUnits = pool
        .slice(0, totalConsumed)
        .map((u) => ({ productId: u.productId, index: u.index }));

      return { amount, consumedUnits };
    }

    if (offer.offerType === 'bundle') {
      // Bundle requires specific quantities of each product in offer.products
      // discountValue represents the special bundle price (in DZD) for the base burgers
      const requirements = offer.products.filter((p) => p.requiredQty > 0);
      if (requirements.length === 0) return { amount: 0, consumedUnits: [] };

      const availablePerProduct = new Map<
        number,
        { index: number; basePrice: number }[]
      >();
      let maxBundles = Infinity;

      for (const req of requirements) {
        const units = unitsByProduct.get(req.productId) ?? [];
        const available = units
          .map((u, idx) => ({
            index: idx,
            basePrice: u.basePrice,
            used: u.usedByNonStackable,
          }))
          .filter((u) => !(respectNonStackable && u.used));

        const count = Math.floor(available.length / req.requiredQty);
        maxBundles = Math.min(maxBundles, count);
        availablePerProduct.set(req.productId, available);
      }

      if (!Number.isFinite(maxBundles) || maxBundles <= 0) {
        return { amount: 0, consumedUnits: [] };
      }

      const consumedUnits: { productId: number; index: number }[] = [];
      let normalBundleBaseSum = 0;

      for (let b = 0; b < maxBundles; b++) {
        for (const req of requirements) {
          const list = availablePerProduct.get(req.productId)!;
          for (let q = 0; q < req.requiredQty; q++) {
            const picked = list[b * req.requiredQty + q];
            normalBundleBaseSum += picked.basePrice;
            consumedUnits.push({
              productId: req.productId,
              index: picked.index,
            });
          }
        }
      }

      const bundleTotalPrice = offer.discountValue * maxBundles;
      const amount = Math.max(0, normalBundleBaseSum - bundleTotalPrice);
      return { amount, consumedUnits };
    }

    return { amount: 0, consumedUnits: [] };
  }

  // Greedy selection: evaluate all valid offers, pick highest savings first,
  // marking consumed units as used unless the offer explicitly allows stacking.
  const remainingOffers = [...validOffers];
  const appliedOffers: AppliedOfferSummary[] = [];

  while (remainingOffers.length > 0) {
    let bestIdx = -1;
    let bestResult: {
      amount: number;
      consumedUnits: { productId: number; index: number }[];
    } | null = null;

    for (let i = 0; i < remainingOffers.length; i++) {
      const offer = remainingOffers[i];
      const res = evaluateOffer(offer, !offer.allowStacking);
      if (res.amount > 0 && (!bestResult || res.amount > bestResult.amount)) {
        bestIdx = i;
        bestResult = res;
      }
    }

    if (bestIdx === -1 || !bestResult) break;

    const chosen = remainingOffers.splice(bestIdx, 1)[0];
    if (!chosen.allowStacking) {
      for (const c of bestResult.consumedUnits) {
        const arr = unitsByProduct.get(c.productId);
        if (arr && arr[c.index]) {
          arr[c.index].usedByNonStackable = true;
        }
      }
    }

    appliedOffers.push({
      offerId: chosen.id,
      title: chosen.title,
      offerType: chosen.offerType,
      discountAmount: bestResult.amount,
      description: chosen.description,
    });
  }

  const discountTotal = Math.min(
    subtotal,
    appliedOffers.reduce((sum, a) => sum + a.discountAmount, 0)
  );
  const total = Math.max(0, subtotal - discountTotal);

  return {
    lines,
    subtotal,
    discountTotal,
    total,
    appliedOffers,
    totalItemsCount,
  };
}
