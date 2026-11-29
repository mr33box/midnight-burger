'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Percent,
  Plus,
  Receipt,
  ShoppingBag,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import {
  applyCartItemEdit,
  buildConfigSignature,
  calculatePricedCart,
  isProductAvailable,
  mergeCartItems,
} from '@/lib/pricing';
import type {
  CartItemInput,
  CustomerInfo,
  Offer,
  OrderRecord,
  Product,
  ResolvedCartLine,
  RestaurantSettings,
  RestaurantStatus,
} from '@/lib/types';
import { BurgerCustomizeSheet } from './BurgerCustomizeSheet';
import { CartDrawerView } from './CartDrawerView';
import { MyOrdersView } from './MyOrdersView';
import { OrderReviewView } from './OrderReviewView';
import { OrderSuccessView } from './OrderSuccessView';

type Step = 'menu' | 'cart' | 'review' | 'success' | 'my-orders';

interface CustomerOrderFlowProps {
  initialSettings: RestaurantSettings;
  initialStatus: RestaurantStatus;
  initialProducts: Product[];
  initialOffers: Offer[];
  initialMyOrders: OrderRecord[];
}

const STORAGE_CUSTOMER_KEY = 'mb_customer_v1';
const STORAGE_CART_KEY = 'mb_cart_v1';

export function CustomerOrderFlow({
  initialSettings,
  initialStatus,
  initialProducts,
  initialOffers,
  initialMyOrders,
}: CustomerOrderFlowProps) {
  const [settings, setSettings] = useState<RestaurantSettings>(initialSettings);
  const [status, setStatus] = useState<RestaurantStatus>(initialStatus);
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [offers, setOffers] = useState<Offer[]>(initialOffers);
  const [myOrders, setMyOrders] = useState<OrderRecord[]>(initialMyOrders);

  const [step, setStep] = useState<Step>('menu');
  const [customer, setCustomer] = useState<CustomerInfo>({
    name: '',
    roomNumber: '',
    phone: '',
  });
  const [hydrated, setHydrated] = useState(false);
  const [cartItems, setCartItems] = useState<CartItemInput[]>([]);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(
    null
  );
  const [tempCountdown, setTempCountdown] = useState<number | null>(
    initialStatus.remainingSeconds
  );

  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(
    null
  );
  const [editingLine, setEditingLine] = useState<ResolvedCartLine | null>(null);

  const refreshStore = useCallback(async () => {
    try {
      const res = await fetch('/api/store', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        settings: RestaurantSettings;
        status: RestaurantStatus;
        products: Product[];
        offers: Offer[];
      };
      setSettings(data.settings);
      setStatus(data.status);
      setTempCountdown(data.status.remainingSeconds);
      setProducts(data.products);
      setOffers(data.offers);
    } catch {
      // ignore network glitches
    }
  }, []);

  const refreshMyOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/my-orders', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { orders: OrderRecord[] };
      if (Array.isArray(data.orders)) {
        setMyOrders(data.orders);
      }
    } catch {
      // ignore
    }
  }, []);

  // Hydrate persistent customer info from localStorage & cart + initialize secure customer session
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const savedCustomer = localStorage.getItem(STORAGE_CUSTOMER_KEY);
        if (savedCustomer) {
          const parsed = JSON.parse(savedCustomer) as CustomerInfo;
          if (parsed.name || parsed.roomNumber || parsed.phone) {
            setCustomer({
              name: parsed.name ?? '',
              roomNumber: parsed.roomNumber ?? '',
              phone: parsed.phone ?? '',
            });
          }
        }
        const savedCart = localStorage.getItem(STORAGE_CART_KEY);
        if (savedCart) {
          const parsedCart = JSON.parse(savedCart) as CartItemInput[];
          if (Array.isArray(parsedCart)) {
            setCartItems(parsedCart);
          }
        }
      } catch {
        // Ignore storage failures
      }
      setHydrated(true);
      void refreshMyOrders();
    }, 0);
    return () => window.clearTimeout(id);
  }, [refreshMyOrders]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_CUSTOMER_KEY, JSON.stringify(customer));
    } catch {
      // ignore
    }
  }, [customer, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(cartItems));
    } catch {
      // ignore
    }
  }, [cartItems, hydrated]);

  // Real-time customer SSE for order status & restaurant availability updates
  useEffect(() => {
    const source = new EventSource('/api/customer/stream');

    source.addEventListener('settings:updated', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as {
          settings: RestaurantSettings;
          status: RestaurantStatus;
        };
        if (data.settings && data.status) {
          setSettings(data.settings);
          setStatus(data.status);
          setTempCountdown(data.status.remainingSeconds);
        }
      } catch {
        // ignore
      }
    });

    source.addEventListener('order:created', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as {
          order: OrderRecord;
        };
        if (data.order) {
          setMyOrders((prev) => {
            if (prev.some((o) => o.orderNumber === data.order.orderNumber)) {
              return prev;
            }
            return [data.order, ...prev];
          });
        }
      } catch {
        // ignore
      }
    });

    source.addEventListener('order:updated', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as {
          order: OrderRecord;
        };
        if (data.order) {
          setMyOrders((prev) =>
            prev.map((o) =>
              o.orderNumber === data.order.orderNumber ? data.order : o
            )
          );
        }
      } catch {
        // ignore
      }
    });

    source.addEventListener('menu:updated', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as {
          products?: Product[];
          ingredients?: Array<{ id: number }>;
        };
        if (Array.isArray(data.products)) {
          const nextProducts = data.products;
          setProducts(nextProducts);
          setCustomizingProduct((prev) => {
            if (!prev) return null;
            const matched = nextProducts.find((p) => p.id === prev.id);
            return matched && isProductAvailable(matched) ? matched : null;
          });
          const availableProductIds = new Set(
            nextProducts.filter((p) => isProductAvailable(p)).map((p) => p.id)
          );
          setCartItems((prev) =>
            prev.filter((item) => availableProductIds.has(item.productId))
          );
        }
        if (Array.isArray(data.ingredients)) {
          const activeIngredientIds = new Set(data.ingredients.map((i) => i.id));
          setCartItems((prev) =>
            prev.map((item) => ({
              ...item,
              addedIngredientIds: item.addedIngredientIds.filter((id) =>
                activeIngredientIds.has(id)
              ),
            }))
          );
        }
      } catch {
        // ignore
      }
    });

    return () => {
      source.close();
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      void refreshStore();
    }, 20000);
    return () => clearInterval(interval);
  }, [refreshStore]);

  useEffect(() => {
    if (status.mode !== 'temp_closed' || !status.tempUnavailableUntil) {
      return;
    }
    const targetMs = new Date(status.tempUnavailableUntil).getTime();
    const tick = setInterval(() => {
      const rem = Math.ceil((targetMs - Date.now()) / 1000);
      if (rem <= 0) {
        setTempCountdown(null);
        clearInterval(tick);
        void refreshStore();
      } else {
        setTempCountdown(rem);
      }
    }, 1000);
    return () => clearInterval(tick);
  }, [status.mode, status.tempUnavailableUntil, refreshStore]);

  const pricedCart = useMemo(
    () => calculatePricedCart(cartItems, products, offers),
    [cartItems, products, offers]
  );

  const activeOrder = useMemo(() => {
    if (!selectedOrderNumber) return myOrders[0] ?? null;
    return (
      myOrders.find((o) => o.orderNumber === selectedOrderNumber) ??
      myOrders[0] ??
      null
    );
  }, [myOrders, selectedOrderNumber]);

  const activeOrdersCount = useMemo(
    () =>
      myOrders.filter(
        (o) =>
          o.status === 'new' ||
          o.status === 'accepted' ||
          o.status === 'preparing' ||
          o.status === 'ready'
      ).length,
    [myOrders]
  );

  const handleConfirmCustomization = (payload: {
    productId: number;
    removedIngredientIds: number[];
    addedIngredientIds: number[];
    quantity: number;
    splitSingleUnit: boolean;
  }) => {
    if (!status.isOpen) return;

    if (editingLine) {
      setCartItems((prev) =>
        applyCartItemEdit(
          prev,
          editingLine.signature,
          payload.removedIngredientIds,
          payload.addedIngredientIds,
          payload.splitSingleUnit
        )
      );
      setEditingLine(null);
      setCustomizingProduct(null);
      return;
    }

    const signature = buildConfigSignature(
      payload.productId,
      payload.removedIngredientIds,
      payload.addedIngredientIds
    );
    setCartItems((prev) =>
      mergeCartItems([
        ...prev,
        {
          id: signature,
          productId: payload.productId,
          quantity: payload.quantity,
          removedIngredientIds: payload.removedIngredientIds,
          addedIngredientIds: payload.addedIngredientIds,
        },
      ])
    );
    setCustomizingProduct(null);
  };

  const handleIncrementLine = (signature: string) => {
    setCartItems((prev) =>
      prev.map((item) =>
        item.id === signature
          ? { ...item, quantity: Math.min(50, item.quantity + 1) }
          : item
      )
    );
  };

  const handleDecrementLine = (signature: string) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.id === signature
            ? { ...item, quantity: item.quantity - 1 }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveGroup = (signature: string) => {
    setCartItems((prev) => prev.filter((item) => item.id !== signature));
  };

  const handleEditLine = (line: ResolvedCartLine) => {
    const product = products.find((p) => p.id === line.productId);
    if (!product) return;
    setEditingLine(line);
    setCustomizingProduct(product);
  };

  const handleSubmitOrder = async (notes: string): Promise<string | null> => {
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer,
          items: cartItems,
          notes,
        }),
      });
      const data = (await res.json()) as {
        order?: OrderRecord;
        status?: RestaurantStatus;
        error?: string;
      };
      if (!res.ok || !data.order) {
        if (data.status) {
          setStatus(data.status);
          setTempCountdown(data.status.remainingSeconds);
        } else {
          await refreshStore();
        }
        return data.error || 'تعذر إرسال الطلب، حاول مرة أخرى.';
      }
      setMyOrders((prev) => {
        if (prev.some((o) => o.orderNumber === data.order!.orderNumber)) {
          return prev;
        }
        return [data.order!, ...prev];
      });
      setSelectedOrderNumber(data.order.orderNumber);
      setCartItems([]);
      setStep('success');
      return null;
    } catch {
      return 'مشكل في الاتصال بالشبكة، عاود جرب.';
    }
  };

  const handleCancelOrder = async (
    orderNumber: string
  ): Promise<string | null> => {
    try {
      const res = await fetch(`/api/orders/${orderNumber}/cancel`, {
        method: 'POST',
      });
      const data = (await res.json()) as {
        order?: OrderRecord;
        error?: string;
      };
      if (!res.ok || !data.order) {
        await refreshMyOrders();
        return data.error || 'تعذر إلغاء الطلب';
      }
      setMyOrders((prev) =>
        prev.map((o) =>
          o.orderNumber === data.order!.orderNumber ? data.order! : o
        )
      );
      return null;
    } catch {
      return 'مشكل في الاتصال بالشبكة';
    }
  };

  const handleOrderUpdated = useCallback((updated: OrderRecord) => {
    setMyOrders((prev) =>
      prev.map((o) => (o.orderNumber === updated.orderNumber ? updated : o))
    );
  }, []);

  const formatCountdown = (sec: number | null) => {
    if (!sec || sec <= 0) return '';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(
        2,
        '0'
      )}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const offerBadgeText = (offer: Offer): string => {
    if (offer.offerType === 'percentage') return `خصم ${offer.discountValue}%`;
    if (offer.offerType === 'fixed')
      return `-${offer.discountValue} ${settings.currency}`;
    if (offer.offerType === 'buy_x_get_y')
      return `${offer.buyQty}+${offer.getQty} مجاناً`;
    return `باقة بـ ${offer.discountValue} ${settings.currency}`;
  };

  const unavailableBannerText =
    status.mode === 'temp_closed' && status.reopenTimeText
      ? `${status.reason}${tempCountdown ? ` (الوقت المتبقي: ${formatCountdown(tempCountdown)})` : ''
      }`
      : status.reason;

  return (
    <div className="min-h-screen bg-[#111111] text-[#f5f5f5] flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-[#111111]/90 backdrop-blur-md border-b border-white/8">
        <div className="max-w-xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setStep('menu')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <BrandLogo logoUrl={settings.logoUrl} size="sm" />
            <div className="text-right">
              <div className="text-sm font-extrabold text-white leading-tight">
                {settings.name}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                <span
                  className={`w-2 h-2 rounded-full ${status.isOpen ? 'bg-emerald-400' : 'bg-red-500'
                    }`}
                />
                <span>{status.isOpen ? 'مفتوح الآن' : 'غير متاح'}</span>
                <span>•</span>
                <span dir="ltr">
                  {status.openTime} - {status.closeTime}
                </span>
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void refreshMyOrders();
                setStep('my-orders');
              }}
              className={`relative px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${step === 'my-orders'
                ? 'bg-orange-500 text-black border-orange-400'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-200'
                }`}
            >
              <Receipt className="w-4 h-4" />
              <span>طلباتي</span>
              {activeOrdersCount > 0 && (
                <span
                  className={`min-w-4 h-4 px-1 rounded-full text-[10px] font-black flex items-center justify-center ${step === 'my-orders'
                    ? 'bg-black text-orange-400'
                    : 'bg-orange-500 text-black'
                    }`}
                >
                  {activeOrdersCount}
                </span>
              )}
            </button>

            {step === 'menu' && (
              <button
                type="button"
                onClick={() => setStep('cart')}
                aria-label="عرض السلة"
                className="relative p-2.5 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-400 hover:bg-orange-500/25 transition cursor-pointer"
              >
                <ShoppingBag className="w-5 h-5" />
                {pricedCart.totalItemsCount > 0 && (
                  <span className="absolute -top-1.5 -left-1.5 min-w-5 h-5 px-1 rounded-full bg-orange-500 text-black text-[11px] font-black flex items-center justify-center">
                    {pricedCart.totalItemsCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* LANDING VIEW: WELCOME HEADER + DIRECT MENU */}
      {step === 'menu' && (
        <main className="max-w-xl w-full mx-auto px-4 pt-4 pb-28 space-y-5">
          {/* Compact Welcome Card */}
          <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#171717] shadow-xl">
            <div className="relative h-40 sm:h-48">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/hero-burger.jpg"
                alt={settings.name}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#171717] via-[#171717]/65 to-black/30" />

              <div className="absolute bottom-3 right-4 left-4 flex items-end justify-between gap-3">
                <div className="flex items-center gap-3">
                  <BrandLogo logoUrl={settings.logoUrl} size="md" />
                  <div>
                    <h1 className="text-xl sm:text-2xl font-black text-white leading-tight">
                      {settings.name}
                    </h1>
                    <p className="text-xs sm:text-sm font-medium text-orange-300">
                      {settings.tagline}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 pb-4 pt-2 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-zinc-300">
                  <Clock className="w-3.5 h-3.5 text-orange-400" />
                  <span>أوقات العمل:</span>
                  <span dir="ltr" className="text-white">
                    {status.openTime} – {status.closeTime}
                  </span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${status.isOpen
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/15 border-red-500/30 text-red-300'
                    }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${status.isOpen
                      ? 'bg-emerald-400 animate-pulse'
                      : 'bg-red-500'
                      }`}
                  />
                  {status.isOpen ? 'مفتوح الآن' : 'غير متاح حالياً'}
                </span>
              </div>
            </div>
          </section>

          {!status.isOpen && (
            <div className="p-4 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs font-bold flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
              <div className="space-y-0.5">
                <div>الطلبات متوقفة حالياً</div>
                <div className="font-normal text-red-200/90">
                  {unavailableBannerText}
                </div>
              </div>
            </div>
          )}

          {offers.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Percent className="w-4 h-4 text-orange-400" />
                  العروض والتخفيضات
                </h2>
                <span className="text-[11px] text-orange-300 font-semibold">
                  تُحسب تلقائياً في السلة
                </span>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-1 snap-x">
                {offers.map((offer) => (
                  <div
                    key={offer.id}
                    className="min-w-[260px] flex-1 snap-start rounded-2xl bg-gradient-to-br from-orange-500/15 via-[#1a1a1a] to-[#161616] border border-orange-500/30 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-orange-500 text-black text-[11px] font-black">
                        {offerBadgeText(offer)}
                      </span>
                      {offer.products.length > 0 && (
                        <span className="text-[10px] text-zinc-400">
                          {offer.products.map((p) => p.productName).join(' + ')}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-extrabold text-white">
                      {offer.title}
                    </h3>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {offer.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Direct Burger Menu */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-white">قائمة البرغر</h2>
              <span className="text-xs text-zinc-400">
                اختر البرغر وخصّص مكوناته
              </span>
            </div>

            <div className="space-y-3.5">
              {products.map((product) => {
                const qtyInCart = pricedCart.lines
                  .filter((l) => l.productId === product.id)
                  .reduce((sum, l) => sum + l.quantity, 0);
                const productAvailable = isProductAvailable(product);
                const canOrder = status.isOpen && productAvailable;

                return (
                  <div
                    key={product.id}
                    onClick={() => {
                      if (!canOrder) return;
                      setEditingLine(null);
                      setCustomizingProduct(product);
                    }}
                    className={`group bg-[#181818] border border-white/8 rounded-3xl p-3.5 flex gap-3.5 items-center transition ${canOrder
                      ? 'hover:bg-[#1d1d1d] hover:border-orange-500/40 cursor-pointer'
                      : 'opacity-70 cursor-not-allowed'
                      }`}
                  >
                    <div className="relative w-28 h-28 rounded-2xl overflow-hidden border border-white/10 shrink-0 bg-[#111111]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      {qtyInCart > 0 && (
                        <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-orange-500 text-black text-[11px] font-black shadow">
                          ×{qtyInCart}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <h3 className="text-lg font-extrabold text-white truncate">
                        {product.name}
                      </h3>
                      <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                        {product.description}
                      </p>
                      {!productAvailable &&
                        product.unavailableCoreIngredients?.length > 0 && (
                          <div className="inline-flex items-center gap-1 text-[11px] font-bold text-red-300 bg-red-500/15 border border-red-500/30 px-2 py-0.5 rounded-lg">
                            نفاد {product.unavailableCoreIngredients.join(' و')} —
                            الوصفة غير متوفرة حالياً
                          </div>
                        )}

                      <div className="flex items-center justify-between pt-1.5">
                        <span className="text-base font-black text-orange-400">
                          {product.price} {settings.currency}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-extrabold transition ${canOrder
                            ? 'bg-orange-500 group-hover:bg-orange-400 text-black'
                            : 'bg-zinc-700 text-zinc-400'
                            }`}
                        >
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                          {canOrder ? 'أضف' : 'غير متاح'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {pricedCart.totalItemsCount > 0 && (
            <div className="fixed bottom-0 inset-x-0 z-30 p-4 bg-gradient-to-t from-[#111111] via-[#111111]/95 to-transparent">
              <div className="max-w-xl mx-auto">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="w-full h-14 rounded-2xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-base flex items-center justify-between px-5 shadow-[0_10px_32px_rgba(249,115,22,0.4)] transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-xl bg-black/15 flex items-center justify-center text-sm font-black">
                      {pricedCart.totalItemsCount}
                    </span>
                    <span>عرض الطلب والسلة</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {pricedCart.discountTotal > 0 && (
                      <span className="text-xs line-through opacity-70">
                        {pricedCart.subtotal}
                      </span>
                    )}
                    <span className="font-black">
                      {pricedCart.total} {settings.currency}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      {/* SMART CART */}
      {step === 'cart' && (
        <CartDrawerView
          pricedCart={pricedCart}
          currency={settings.currency}
          isRestaurantOpen={status.isOpen}
          closedMessage={unavailableBannerText}
          onBackToMenu={() => setStep('menu')}
          onIncrement={handleIncrementLine}
          onDecrement={handleDecrementLine}
          onRemoveGroup={handleRemoveGroup}
          onEditLine={handleEditLine}
          onClearCart={() => setCartItems([])}
          onProceedToReview={() => {
            if (!status.isOpen) return;
            setStep('review');
          }}
        />
      )}

      {/* ORDER REVIEW + FINAL CUSTOMER INFO & CONFIRMATION */}
      {step === 'review' && (
        <OrderReviewView
          customer={customer}
          onCustomerChange={setCustomer}
          pricedCart={pricedCart}
          currency={settings.currency}
          deliveryInfo={settings.deliveryInfo}
          isRestaurantOpen={status.isOpen}
          closedMessage={unavailableBannerText}
          onBackToCart={() => setStep('cart')}
          onSubmitOrder={handleSubmitOrder}
        />
      )}

      {/* SUCCESS & LIVE TRACKER */}
      {step === 'success' && activeOrder && (
        <OrderSuccessView
          order={activeOrder}
          currency={settings.currency}
          onStartNewOrder={() => setStep('menu')}
          onOpenMyOrders={() => {
            void refreshMyOrders();
            setStep('my-orders');
          }}
          onCancelOrder={handleCancelOrder}
          onOrderUpdated={handleOrderUpdated}
        />
      )}

      {/* MY ORDERS ("طلباتي") */}
      {step === 'my-orders' && (
        <MyOrdersView
          orders={myOrders}
          currency={settings.currency}
          onBackToMenu={() => setStep('menu')}
          onSelectOrder={(order) => {
            setSelectedOrderNumber(order.orderNumber);
            setStep('success');
          }}
          onCancelOrder={handleCancelOrder}
        />
      )}

      {/* BURGER CUSTOMIZATION SHEET */}
      {customizingProduct && (
        <BurgerCustomizeSheet
          product={customizingProduct}
          currency={settings.currency}
          isRestaurantOpen={status.isOpen && isProductAvailable(customizingProduct)}
          closedMessage={
            !isProductAvailable(customizingProduct)
              ? `وصفة ${customizingProduct.name} متوقفة حالياً لنفاد مكون أساسي`
              : unavailableBannerText
          }
          initialRemovedIds={editingLine?.removedIngredientIds ?? []}
          initialAddedIds={editingLine?.addedIngredientIds ?? []}
          initialQuantity={1}
          editingSignature={editingLine?.signature ?? null}
          editingGroupQty={editingLine?.quantity ?? 1}
          onClose={() => {
            setCustomizingProduct(null);
            setEditingLine(null);
          }}
          onConfirm={handleConfirmCustomization}
        />
      )}
    </div>
  );
}
