'use client';

import React, { useState } from 'react';
import {
  ChefHat,
  ChevronDown,
  ChevronUp,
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
    cls: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  },
  accepted: {
    label: 'مقبول',
    cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  preparing: {
    label: 'قيد التحضير',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  ready: {
    label: 'جاهز',
    cls: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  },
  delivered: {
    label: 'تم التوصيل',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  rejected: {
    label: 'مرفوض',
    cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  cancelled: {
    label: 'ملغي',
    cls: 'bg-red-500/15 text-red-300 border-red-500/30',
  },
};

export function AdminOverviewSection({
  stats,
  recentOrders,
  currency,
  onGoToOrders,
}: AdminOverviewSectionProps) {
  const [showAnalytics, setShowAnalytics] = useState(false);

  const maxRev = Math.max(1, ...stats.hourlySales.map((h) => h.revenue));

  const kpis = [
    {
      label: 'طلبات جديدة',
      sub: 'بانتظار التأكيد',
      value: String(stats.pendingCount),
      icon: Clock,
      accent: 'text-orange-400',
      onClick: () => onGoToOrders('new'),
    },
    {
      label: 'قيد التحضير',
      sub: 'في المطبخ الآن',
      value: String(stats.preparingCount),
      icon: ChefHat,
      accent: 'text-amber-300',
      onClick: () => onGoToOrders('preparing'),
    },
    {
      label: 'طلبات اليوم',
      sub: `تم توصيل ${stats.deliveredCount}`,
      value: String(stats.todayOrdersCount),
      icon: ShoppingBag,
      accent: 'text-zinc-200',
      onClick: () => onGoToOrders('all'),
    },
    {
      label: 'مبيعات اليوم',
      sub: 'إجمالي المحقق',
      value: `${stats.todayRevenue} ${currency}`,
      icon: DollarSign,
      accent: 'text-emerald-400',
      onClick: () => onGoToOrders('delivered'),
    },
  ];

  return (
    <div className="space-y-5">
      {/* 4 Clean Essential KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="bg-[#161616] hover:bg-[#1b1b1b] border border-white/8 rounded-2xl p-4 text-right space-y-2 transition cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-zinc-400 font-semibold">
                <span>{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.accent}`} />
              </div>
              <div className="text-xl sm:text-2xl font-black text-white">
                {kpi.value}
              </div>
              <div className="text-[11px] text-zinc-500">{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Recent Orders First (Most Actionable) */}
      <div className="bg-[#161616] border border-white/8 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-white">أحدث الطلبات</h3>
          <button
            type="button"
            onClick={() => onGoToOrders('all')}
            className="text-xs font-bold text-orange-400 hover:text-orange-300 cursor-pointer"
          >
            إدارة كل الطلبات ←
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <p className="text-xs text-zinc-500 py-6 text-center">
            لا توجد طلبات مسجلة بعد.
          </p>
        ) : (
          <div className="divide-y divide-white/6">
            {recentOrders.slice(0, 5).map((order) => {
              const badge = STATUS_AR[order.status];
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => onGoToOrders(order.status)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.02] px-2 rounded-xl transition cursor-pointer text-right"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      dir="ltr"
                      className="font-mono text-xs font-black text-orange-400 bg-orange-500/10 px-2 py-0.5 rounded-lg shrink-0"
                    >
                      #{order.orderNumber}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        {order.customerName} • غرفة {order.roomNumber}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {order.items.reduce((s, i) => s + i.quantity, 0)} أصناف
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-extrabold text-white">
                      {order.total} {currency}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Collapsible Secondary Analytics (Hourly Sales + Top Burgers) */}
      <div className="bg-[#161616] border border-white/8 rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAnalytics((v) => !v)}
          className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between text-right hover:bg-white/[0.02] transition cursor-pointer"
        >
          <span className="text-sm font-bold text-zinc-200 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-orange-400" />
            تحليلات اليوم (توزيع الساعات والأكثر طلباً)
          </span>
          {showAnalytics ? (
            <ChevronUp className="w-4 h-4 text-zinc-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-400" />
          )}
        </button>

        {showAnalytics && (
          <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-white/6 grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-3">
              <div className="text-xs font-bold text-zinc-400">
                المبيعات حسب الساعة
              </div>
              <div className="h-40 flex items-end gap-2 sm:gap-3 pt-2">
                {stats.hourlySales.map((bucket) => {
                  const heightPct = Math.max(
                    6,
                    Math.round((bucket.revenue / maxRev) * 100)
                  );
                  return (
                    <div
                      key={bucket.hour}
                      className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                    >
                      <div className="text-[10px] font-bold text-zinc-400">
                        {bucket.revenue > 0 ? `${bucket.revenue}` : ''}
                      </div>
                      <div className="w-full max-w-[40px] flex-1 flex items-end">
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full rounded-t-lg transition-all ${
                            bucket.revenue > 0
                              ? 'bg-orange-500'
                              : 'bg-white/6'
                          }`}
                          title={`${bucket.hour}: ${bucket.revenue} ${currency} (${bucket.orders} طلب)`}
                        />
                      </div>
                      <span dir="ltr" className="text-[10px] text-zinc-500">
                        {bucket.hour}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-bold text-zinc-400">
                الأكثر طلباً اليوم
              </div>
              {stats.topProducts.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  لا توجد مبيعات مسجلة اليوم بعد.
                </p>
              ) : (
                <div className="space-y-2">
                  {stats.topProducts.map((tp, idx) => (
                    <div
                      key={tp.name}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-[#111111] border border-white/6 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-orange-500/15 text-orange-400 text-[11px] font-black flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-white">{tp.name}</span>
                        <span className="text-zinc-500">×{tp.quantity}</span>
                      </div>
                      <span className="font-bold text-orange-400">
                        {tp.revenue} {currency}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
