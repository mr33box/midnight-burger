'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Percent,
  Settings,
  UtensilsCrossed,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import type {
  AdminStats,
  AvailabilityMode,
  Ingredient,
  Offer,
  OrderRecord,
  OrderStatus,
  Product,
  RestaurantSettings,
  RestaurantStatus,
} from '@/lib/types';
import { AdminAvailabilityControl } from './AdminAvailabilityControl';
import { AdminMenuSection } from './AdminMenuSection';
import { AdminOffersSection } from './AdminOffersSection';
import { AdminOrdersSection } from './AdminOrdersSection';
import { AdminOverviewSection } from './AdminOverviewSection';
import { AdminPwaInstallButton } from './AdminPwaInstallButton';
import {
  AdminFeedbackSection,
  AdminSettingsSection,
} from './AdminSettingsAndFeedbackSection';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'menu'
  | 'offers'
  | 'feedback'
  | 'settings';

interface AdminDashboardProps {
  adminName: string;
  initialCsrfToken: string;
  initialSettings: RestaurantSettings;
  initialStatus: RestaurantStatus;
  initialOrders: OrderRecord[];
  initialStats: AdminStats;
  initialProducts: Product[];
  initialIngredients: Ingredient[];
  initialOffers: Offer[];
}

const API_BASE = '/api/mgt-7x9k2p';
const LOGIN_PATH = '/mgt-7x9k2p/login';

function playNotificationChime(urgent = false) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = urgent ? [440, 349.23] : [587.33, 880.0];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(
        0.18,
        ctx.currentTime + i * 0.14 + 0.02
      );
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + i * 0.14 + 0.35
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.14);
      osc.stop(ctx.currentTime + i * 0.14 + 0.36);
    });
  } catch {
    // Audio playback blocked before user gesture
  }
}

export function AdminDashboard({
  adminName,
  initialCsrfToken,
  initialSettings,
  initialStatus,
  initialOrders,
  initialStats,
  initialProducts,
  initialIngredients,
  initialOffers,
}: AdminDashboardProps) {
  const router = useRouter();
  const [csrfToken, setCsrfToken] = useState(initialCsrfToken);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [settings, setSettings] = useState<RestaurantSettings>(initialSettings);
  const [status, setStatus] = useState<RestaurantStatus>(initialStatus);
  const [orders, setOrders] = useState<OrderRecord[]>(initialOrders);
  const [stats, setStats] = useState<AdminStats>(initialStats);
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [ingredients, setIngredients] =
    useState<Ingredient[]>(initialIngredients);
  const [offers, setOffers] = useState<Offer[]>(initialOffers);
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    OrderStatus | 'all'
  >('all');
  const [streamConnected, setStreamConnected] = useState(false);
  const [toastAlert, setToastAlert] = useState<{
    kind: 'new' | 'cancelled';
    order: OrderRecord;
  } | null>(null);

  const soundEnabledRef = useRef(settings.soundNotifications);
  useEffect(() => {
    soundEnabledRef.current = settings.soundNotifications;
  }, [settings.soundNotifications]);

  const adminFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      const method = (init.method ?? 'GET').toUpperCase();
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
        headers.set('X-CSRF-Token', csrfToken);
      }
      const res = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers,
      });
      if (res.status === 401) {
        router.replace(LOGIN_PATH);
      }
      return res;
    },
    [csrfToken, router]
  );

  const refreshOrdersAndStats = useCallback(async () => {
    try {
      const res = await adminFetch('/orders', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        orders: OrderRecord[];
        stats: AdminStats;
      };
      setOrders(data.orders);
      setStats(data.stats);
    } catch {
      // ignore transient errors
    }
  }, [adminFetch]);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await adminFetch('/settings', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        settings: RestaurantSettings;
        status: RestaurantStatus;
      };
      setSettings(data.settings);
      setStatus(data.status);
    } catch {
      // ignore
    }
  }, [adminFetch]);

  const refreshMenu = useCallback(async () => {
    const res = await adminFetch('/products', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as {
      products: Product[];
      ingredients: Ingredient[];
    };
    setProducts(data.products);
    setIngredients(data.ingredients);
  }, [adminFetch]);

  const refreshOffers = useCallback(async () => {
    const res = await adminFetch('/offers', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { offers: Offer[] };
    setOffers(data.offers);
  }, [adminFetch]);

  // Real-time SSE connection synchronizing orders & availability across PC and phone
  useEffect(() => {
    const source = new EventSource(`${API_BASE}/orders/stream`);

    source.addEventListener('connected', () => {
      setStreamConnected(true);
    });

    source.addEventListener('order:created', (e) => {
      try {
        const parsed = JSON.parse((e as MessageEvent).data) as {
          order: OrderRecord;
        };
        if (parsed.order) {
          setOrders((prev) => {
            if (prev.some((o) => o.id === parsed.order.id)) return prev;
            return [parsed.order, ...prev];
          });
          setToastAlert({ kind: 'new', order: parsed.order });
          if (soundEnabledRef.current) {
            playNotificationChime(false);
          }
          void refreshOrdersAndStats();
        }
      } catch {
        // ignore
      }
    });

    source.addEventListener('order:updated', (e) => {
      try {
        const parsed = JSON.parse((e as MessageEvent).data) as {
          order: OrderRecord;
          cancelledByCustomer?: boolean;
        };
        if (parsed.order) {
          setOrders((prev) =>
            prev.map((o) => (o.id === parsed.order.id ? parsed.order : o))
          );
          if (parsed.cancelledByCustomer) {
            setToastAlert({ kind: 'cancelled', order: parsed.order });
            if (soundEnabledRef.current) {
              playNotificationChime(true);
            }
          }
          void refreshOrdersAndStats();
        }
      } catch {
        // ignore
      }
    });

    source.addEventListener('settings:updated', (e) => {
      try {
        const parsed = JSON.parse((e as MessageEvent).data) as {
          settings: RestaurantSettings;
          status: RestaurantStatus;
        };
        if (parsed.settings && parsed.status) {
          setSettings(parsed.settings);
          setStatus(parsed.status);
        }
      } catch {
        // ignore
      }
    });

    source.addEventListener('menu:updated', (e) => {
      try {
        const parsed = JSON.parse((e as MessageEvent).data) as {
          products: Product[];
          ingredients: Ingredient[];
        };
        if (Array.isArray(parsed.products) && Array.isArray(parsed.ingredients)) {
          setProducts(parsed.products);
          setIngredients(parsed.ingredients);
        }
      } catch {
        // ignore
      }
    });

    source.onerror = () => {
      setStreamConnected(false);
    };

    return () => {
      source.close();
    };
  }, [refreshOrdersAndStats]);

  const handleUpdateOrderStatus = async (
    orderId: number,
    nextStatus: OrderStatus
  ) => {
    const res = await adminFetch(`/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      const data = (await res.json()) as { order: OrderRecord };
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? data.order : o))
      );
      void refreshOrdersAndStats();
    }
  };

  const handleSaveSettings = async (
    patch: Partial<RestaurantSettings> & { tempDurationMinutes?: number }
  ) => {
    const res = await adminFetch('/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        settings: RestaurantSettings;
        status: RestaurantStatus;
      };
      setSettings(data.settings);
      setStatus(data.status);
    }
  };

  const handleChangeAvailability = async (payload: {
    availabilityMode: AvailabilityMode;
    tempDurationMinutes?: number;
  }) => {
    await handleSaveSettings(payload);
  };

  const handleLogout = async () => {
    await adminFetch('/logout', { method: 'POST' });
    router.replace(LOGIN_PATH);
  };

  const navItems: {
    key: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { key: 'overview', label: 'الرئيسية', icon: LayoutDashboard },
    {
      key: 'orders',
      label: 'الطلبات',
      icon: ClipboardList,
      badge: stats.pendingCount,
    },
    { key: 'menu', label: 'القائمة', icon: UtensilsCrossed },
    { key: 'offers', label: 'العروض', icon: Percent },
    { key: 'feedback', label: 'الآراء', icon: MessageSquare },
    { key: 'settings', label: 'الإعدادات', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#111111] text-[#f5f5f5] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:right-0 bg-[#151515] border-l border-white/8 p-4 justify-between z-30">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2 pt-1">
            <BrandLogo logoUrl={settings.logoUrl} size="sm" />
            <div>
              <div className="text-sm font-black text-white">
                {settings.name}
              </div>
              <div className="text-[11px] text-zinc-400">{adminName}</div>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`w-full h-11 px-3.5 rounded-xl flex items-center justify-between text-sm font-bold transition cursor-pointer ${
                    active
                      ? 'bg-orange-500 text-black shadow-[0_6px_20px_rgba(249,115,22,0.28)]'
                      : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                        active
                          ? 'bg-black/20 text-black'
                          : 'bg-orange-500 text-black'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="h-11 px-3.5 rounded-xl bg-white/5 hover:bg-red-500/15 text-zinc-300 hover:text-red-300 text-xs font-bold flex items-center gap-2 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          تسجيل الخروج
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:mr-64 pb-24 lg:pb-8 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-[#111111]/90 backdrop-blur-md border-b border-white/8 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <BrandLogo logoUrl={settings.logoUrl} size="sm" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-white">
                {navItems.find((n) => n.key === activeTab)?.label}
              </h1>
              <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                <span
                  className={`w-2 h-2 rounded-full ${
                    streamConnected
                      ? 'bg-emerald-400 animate-pulse'
                      : 'bg-amber-400'
                  }`}
                />
                <span>
                  {streamConnected
                    ? 'متصل بالطلبات المباشرة'
                    : 'جاري إعادة الاتصال...'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AdminPwaInstallButton variant="compact" />
            <button
              type="button"
              onClick={() => {
                if (activeTab !== 'overview' && activeTab !== 'orders') {
                  setActiveTab('overview');
                }
              }}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                status.isOpen
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/15 border-red-500/30 text-red-300'
              }`}
            >
              {status.isOpen ? 'مفتوح' : 'مغلق'}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="خروج"
              className="lg:hidden p-2 rounded-xl bg-white/5 text-zinc-300 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {toastAlert && (
          <div
            className={`mx-4 sm:mx-6 mt-4 p-4 rounded-2xl flex items-center justify-between gap-3 shadow-lg ${
              toastAlert.kind === 'cancelled'
                ? 'bg-red-500 text-white'
                : 'bg-orange-500 text-black'
            }`}
          >
            <div className="flex items-center gap-3">
              <Bell className="w-5 h-5 animate-bounce shrink-0" />
              <div>
                <div className="text-sm font-black">
                  {toastAlert.kind === 'cancelled'
                    ? `ألغى الزبون الطلب #${toastAlert.order.orderNumber} — ${toastAlert.order.customerName}`
                    : `طلب جديد #${toastAlert.order.orderNumber} — ${toastAlert.order.customerName} (غرفة ${toastAlert.order.roomNumber})`}
                </div>
                <div className="text-xs font-bold opacity-85">
                  المجموع: {toastAlert.order.total} {settings.currency}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('orders');
                  setOrderStatusFilter(
                    toastAlert.kind === 'cancelled' ? 'cancelled' : 'new'
                  );
                  setToastAlert(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-black text-orange-400 text-xs font-extrabold cursor-pointer"
              >
                عرض الطلب
              </button>
              <button
                type="button"
                onClick={() => setToastAlert(null)}
                className="px-2 py-1 text-xs font-bold opacity-75 cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 max-w-6xl mx-auto w-full p-4 sm:p-6 space-y-4">
          {(activeTab === 'overview' || activeTab === 'orders') && (
            <AdminAvailabilityControl
              status={status}
              onChangeAvailability={handleChangeAvailability}
              onTimerExpired={refreshSettings}
            />
          )}

          {activeTab === 'overview' && (
            <AdminOverviewSection
              stats={stats}
              recentOrders={orders}
              currency={settings.currency}
              onGoToOrders={(filter = 'all') => {
                setOrderStatusFilter(filter);
                setActiveTab('orders');
              }}
            />
          )}

          {activeTab === 'orders' && (
            <AdminOrdersSection
              orders={orders}
              currency={settings.currency}
              statusFilter={orderStatusFilter}
              onStatusFilterChange={setOrderStatusFilter}
              onUpdateStatus={handleUpdateOrderStatus}
            />
          )}

          {activeTab === 'menu' && (
            <AdminMenuSection
              products={products}
              ingredients={ingredients}
              currency={settings.currency}
              adminFetch={adminFetch}
              onRefreshMenu={refreshMenu}
            />
          )}

          {activeTab === 'offers' && (
            <AdminOffersSection
              offers={offers}
              products={products}
              currency={settings.currency}
              adminFetch={adminFetch}
              onRefreshOffers={refreshOffers}
            />
          )}

          {activeTab === 'feedback' && (
            <AdminFeedbackSection orders={orders} />
          )}

          {activeTab === 'settings' && (
            <AdminSettingsSection
              key={settings.updatedAt}
              settings={settings}
              adminFetch={adminFetch}
              onCsrfTokenUpdated={setCsrfToken}
              onSaveSettings={handleSaveSettings}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#151515]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-6 px-1 py-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-bold transition cursor-pointer ${
                active ? 'text-orange-400 bg-orange-500/10' : 'text-zinc-400'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-full">{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute top-0.5 left-2 min-w-4 h-4 px-1 rounded-full bg-orange-500 text-black text-[9px] font-black flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
