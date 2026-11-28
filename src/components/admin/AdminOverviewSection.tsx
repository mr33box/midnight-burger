'use client';

import React from 'react';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  DollarSign,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import type { AdminStats, OrderRecord, OrderStatus } from '@/lib/types';

interface AdminOverviewSectionProps {
  stats: AdminStats;
  recentOrders: OrderRecord[];
  currency: string;
  onGoToOrders: (statusFilter?: OrderStatus | 'all') => void;
}

const STATUS_AR: Record<OrderStatus, { label: string; cls: string }> = {
  new: {
    label: 'جديد',
    cls: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  },
  accepted: {
    label: 'مقبول',
    cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  },
  preparing: {
    label: 'قيد التحضير',
    cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  },
  ready: {
    label: 'جاهز',
    cls: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  },
  delivered: {
    label: 'تم التوصيل',
    cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  },
  rejected: {
    label: 'مرفوض',
    cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  },
  cancelled: {
    label: 'ملغي',
    cls: 'bg-red-500/20 text-red-300 border-red-500/30',
  },
};

export function AdminOverviewSection({
  stats,
  recentOrders,
  currency,
  onGoToOrders,
}: AdminOverviewSectionProps) {
  const maxRev = Math.max(
    1,
    ...stats.hourlySales.map((h) => h.revenue)
  );

  const kpis = [
    {
      label: 'الطلبات اليوم',
      value: String(stats.todayOrdersCount),
      icon: ShoppingBag,
      accent: 'text-orange-400 bg-orange-500/15 border-orange-500/25',
      onClick: () => onGoToOrders('all'),
    },
    {
      label: 'مبيعات اليوم',
      value: `${stats.todayRevenue} ${currency}`,
      icon: DollarSign,
      accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/25',
      onClick: () => onGoToOrders('all'),
    },
    {
      label: 'طلبات جديدة',
      value: String(stats.pendingCount),
      icon: Clock,
      accent: 'text-amber-400 bg-amber-500/15 border-amber-500/25',
      onClick: () => onGoToOrders('new'),
    },
    {
      label: 'قيد التحضير',
      value: String(stats.preparingCount),
      icon: ChefHat,
      accent: 'text-blue-400 bg-blue-500/15 border-blue-500/25',
      onClick: () => onGoToOrders('preparing'),
    },
    {
      label: 'تم التوصيل',
      value: String(stats.deliveredCount),
      icon: CheckCircle2,
      accent: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20',
      onClick: () => onGoToOrders('delivered'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="bg-[#181818] hover:bg-[#1e1e1e] border border-white/8 rounded-2xl p-4 text-right space-y-3 transition cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-400">
                  {kpi.label}
                </span>
                <span
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center ${kpi.accent}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-black text-white">{kpi.value}</div>
            </button>
          );
        })}
      </div>

      {/* Chart & Top Burgers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-[#181818] border border-white/8 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-orange-400" />
              نظرة على مبيعات اليوم
            </h3>
            <span className="text-xs text-zinc-400">توزيع الساعات</span>
          </div>

          <div className="h-44 flex items-end gap-2 sm:gap-3 pt-4">
            {stats.hourlySales.map((bucket) => {
              const heightPct = Math.max(
                6,
                Math.round((bucket.revenue / maxRev) * 100)
              );
              return (
                <div
                  key={bucket.hour}
                  className="flex-1 flex flex-col items-center gap-2 h-full justify-end"
                >
                  <div className="text-[10px] font-bold text-zinc-400">
                    {bucket.revenue > 0 ? `${bucket.revenue}` : ''}
                  </div>
                  <div className="w-full max-w-[44px] flex-1 flex items-end">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-xl transition-all ${
                        bucket.revenue > 0
                          ? 'bg-gradient-to-t from-orange-600 to-orange-400 shadow-[0_0_16px_rgba(249,115,22,0.25)]'
                          : 'bg-white/6'
                      }`}
                      title={`${bucket.hour}: ${bucket.revenue} ${currency} (${bucket.orders} طلب)`}
                    />
                  </div>
                  <span dir="ltr" className="text-[11px] text-zinc-400 font-medium">
                    {bucket.hour}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-[#181818] border border-white/8 rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-extrabold text-white">
            الأكثر طلباً اليوم
          </h3>
          {stats.topProducts.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">
              ما كانش طلبات اليوم بعد.
            </p>
          ) : (
            <div className="space-y-3">
              {stats.topProducts.map((tp, idx) => (
                <div
                  key={tp.name}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#121212] border border-white/6"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-orange-500/20 text-orange-400 text-xs font-black flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-white">
                        {tp.name}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {tp.quantity} حبة
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-orange-400">
                    {tp.revenue} {currency}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-[#181818] border border-white/8 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-white">أحدث الطلبات</h3>
          <button
            type="button"
            onClick={() => onGoToOrders('all')}
            className="text-xs font-bold text-orange-400 hover:text-orange-300 cursor-pointer"
          >
            عرض كل الطلبات ←
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <p className="text-xs text-zinc-500 py-6 text-center">
            لا توجد طلبات مسجلة بعد.
          </p>
        ) : (
          <div className="divide-y divide-white/6">
            {recentOrders.slice(0, 6).map((order) => {
              const badge = STATUS_AR[order.status];
              return (
                <div
                  key={order.id}
                  onClick={() => onGoToOrders(order.status)}
                  className="py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-white/[0.02] px-2 rounded-xl transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span
                      dir="ltr"
                      className="font-mono text-xs font-black text-orange-400 bg-orange-500/10 px-2.5 py-1 rounded-lg"
                    >
                      #{order.orderNumber}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-white">
                        {order.customerName} — غرفة {order.roomNumber}
                      </div>
                      <div className="text-xs text-zinc-400">
                        {order.items
                          .map((i) => `${i.productName} ×${i.quantity}`)
                          .join(' • ')}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-extrabold text-white">
                      {order.total} {currency}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
