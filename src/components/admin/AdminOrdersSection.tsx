'use client';

import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  MessageSquare,
  PackageCheck,
  Phone,
  Search,
  Star,
  ThumbsUp,
  User,
  XCircle,
} from 'lucide-react';
import type { OrderRecord, OrderStatus } from '@/lib/types';

interface AdminOrdersSectionProps {
  orders: OrderRecord[];
  currency: string;
  statusFilter: OrderStatus | 'all';
  onStatusFilterChange: (filter: OrderStatus | 'all') => void;
  onUpdateStatus: (orderId: number, status: OrderStatus) => Promise<void>;
}

const STATUS_META: Record<OrderStatus, { label: string; badgeCls: string }> = {
  new: {
    label: 'جديد',
    badgeCls: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  },
  accepted: {
    label: 'مقبول',
    badgeCls: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
  preparing: {
    label: 'قيد التحضير',
    badgeCls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  ready: {
    label: 'جاهز',
    badgeCls: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  },
  delivered: {
    label: 'تم التوصيل',
    badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  rejected: {
    label: 'مرفوض',
    badgeCls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  },
  cancelled: {
    label: 'ملغي',
    badgeCls: 'bg-red-500/20 text-red-300 border-red-500/40',
  },
};

export function AdminOrdersSection({
  orders,
  currency,
  statusFilter,
  onStatusFilterChange,
  onUpdateStatus,
}: AdminOrdersSectionProps) {
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) {
        return false;
      }
      if (search.trim().length > 0) {
        const q = search.trim().toLowerCase();
        const match =
          order.orderNumber.toLowerCase().includes(q) ||
          order.customerName.toLowerCase().includes(q) ||
          order.roomNumber.toLowerCase().includes(q) ||
          (order.phone ?? '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      all: orders.length,
      new: 0,
      accepted: 0,
      preparing: 0,
      ready: 0,
      delivered: 0,
      rejected: 0,
      cancelled: 0,
    };
    for (const o of orders) {
      map[o.status] = (map[o.status] ?? 0) + 1;
    }
    return map;
  }, [orders]);

  const handleStatusClick = async (orderId: number, status: OrderStatus) => {
    setUpdatingId(orderId);
    try {
      await onUpdateStatus(orderId, status);
    } finally {
      setUpdatingId(null);
    }
  };

  const toggleExpand = (orderId: number) => {
    setExpandedIds((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  const formatTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('ar-DZ', {
        timeZone: 'Africa/Algiers',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const filters: { key: OrderStatus | 'all'; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: 'new', label: 'جديد' },
    { key: 'accepted', label: 'مقبول' },
    { key: 'preparing', label: 'قيد التحضير' },
    { key: 'ready', label: 'جاهز' },
    { key: 'delivered', label: 'تم التوصيل' },
    { key: 'rejected', label: 'مرفوض' },
    { key: 'cancelled', label: 'ملغي' },
  ];

  return (
    <div className="space-y-4">
      {/* Compact Search + Filters */}
      <div className="bg-[#181818] border border-white/8 rounded-2xl p-3.5 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث برقم الطلب، الاسم، الغرفة، أو الهاتف..."
            className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 focus:border-orange-500 focus:outline-none pr-10 pl-4 text-sm text-white placeholder:text-zinc-500"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {filters.map((f) => {
            const active = statusFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => onStatusFilterChange(f.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-orange-500 text-black border-orange-400'
                    : 'bg-[#121212] text-zinc-300 border-white/8 hover:border-white/20'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                    active ? 'bg-black/20 text-black' : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  {counts[f.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* One Compact Expandable Card Per Order */}
      {filteredOrders.length === 0 ? (
        <div className="bg-[#181818] border border-white/8 rounded-2xl p-10 text-center text-sm text-zinc-400">
          لا توجد طلبات مطابقة حالياً.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const meta = STATUS_META[order.status];
            const isBusy = updatingId === order.id;
            const isExpanded = Boolean(expandedIds[order.id]);

            return (
              <article
                key={order.id}
                className={`bg-[#181818] border rounded-2xl p-4 space-y-3 transition ${
                  order.status === 'new'
                    ? 'border-orange-500/55 shadow-[0_0_20px_rgba(249,115,22,0.12)]'
                    : 'border-white/8'
                }`}
              >
                {/* Top Summary Header: Customer, Room, Phone, Time, Total, Status */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/8">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      dir="ltr"
                      className="font-mono text-xs font-black px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-400 border border-orange-500/30"
                    >
                      #{order.orderNumber}
                    </span>

                    <span className="text-sm font-extrabold text-white inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-orange-400" />
                      {order.customerName}
                    </span>

                    <span className="text-xs font-bold text-zinc-200 inline-flex items-center gap-1 bg-white/5 px-2 py-0.5 rounded-lg">
                      <MapPin className="w-3 h-3 text-orange-400" />
                      غرفة {order.roomNumber}
                    </span>

                    {order.phone && (
                      <a
                        href={`tel:${order.phone}`}
                        dir="ltr"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-300 hover:text-orange-400 bg-white/5 px-2 py-0.5 rounded-lg"
                      >
                        <Phone className="w-3 h-3 text-orange-400" />
                        {order.phone}
                      </a>
                    )}

                    <span className="text-xs text-zinc-400 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatTime(order.createdAt)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 mr-auto sm:mr-0">
                    <span className="text-base font-black text-orange-400">
                      {order.total} {currency}
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full border ${meta.badgeCls}`}
                    >
                      {meta.label}
                    </span>
                  </div>
                </div>

                {/* All Burgers Inside This Order */}
                <div className="bg-[#121212] border border-white/6 rounded-xl p-3 space-y-2">
                  {order.items.map((item) => {
                    const removed = item.customizations.filter(
                      (c) => c.action === 'removed'
                    );
                    const added = item.customizations.filter(
                      (c) => c.action === 'added'
                    );
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-white/5 last:border-b-0 pb-1.5 last:pb-0"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-white">
                            {item.productName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 font-black">
                            ×{item.quantity}
                          </span>
                          {removed.map((r) => (
                            <span
                              key={r.id}
                              className="text-[11px] px-2 py-0.5 rounded bg-red-500/15 text-red-300"
                            >
                              بدون {r.ingredientName}
                            </span>
                          ))}
                          {added.map((a) => (
                            <span
                              key={a.id}
                              className="text-[11px] px-2 py-0.5 rounded bg-orange-500/15 text-orange-300"
                            >
                              + {a.ingredientName}
                            </span>
                          ))}
                        </div>
                        <span className="font-bold text-zinc-300">
                          {item.lineTotal} {currency}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {order.notes && (
                  <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200 flex items-start gap-2">
                    <MessageSquare className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>رومارك:</strong> {order.notes}
                    </span>
                  </div>
                )}

                {/* Quick Actions + Expand Toggle */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {order.status === 'new' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusClick(order.id, 'accepted')}
                        className="h-10 px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-extrabold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        قبول الطلب
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusClick(order.id, 'preparing')}
                        className="h-10 px-3.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <ChefHat className="w-3.5 h-3.5" />
                        بدء التحضير
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusClick(order.id, 'rejected')}
                        className="h-10 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        رفض
                      </button>
                    </>
                  )}

                  {order.status === 'accepted' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusClick(order.id, 'preparing')}
                      className="h-10 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <ChefHat className="w-3.5 h-3.5" />
                      بدء التحضير
                    </button>
                  )}

                  {order.status === 'preparing' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusClick(order.id, 'ready')}
                      className="h-10 px-4 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-extrabold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      جاهز للتوصيل
                    </button>
                  )}

                  {order.status === 'ready' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusClick(order.id, 'delivered')}
                      className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      تم التوصيل
                    </button>
                  )}

                  {(order.status === 'accepted' ||
                    order.status === 'preparing') && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusClick(order.id, 'cancelled')}
                      className="h-10 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      إلغاء
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleExpand(order.id)}
                    className="h-10 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer mr-auto"
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp className="w-4 h-4" />
                        إخفاء التفاصيل
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-4 h-4" />
                        عرض التفاصيل
                      </>
                    )}
                  </button>
                </div>

                {/* Expandable Full Details Panel */}
                {isExpanded && (
                  <div className="pt-3 border-t border-white/8 space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-zinc-300">
                      <div>
                        المجموع قبل الخصم:{' '}
                        <strong>
                          {order.subtotal} {currency}
                        </strong>
                      </div>
                      {order.discountTotal > 0 && (
                        <div className="text-emerald-400">
                          الخصم المطبق:{' '}
                          <strong>
                            -{order.discountTotal} {currency}
                          </strong>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-xl bg-[#121212] border border-white/6 space-y-1"
                        >
                          <div className="font-bold text-white flex justify-between">
                            <span>
                              {item.productName} × {item.quantity} (سعر الحبة:{' '}
                              {item.unitPrice} {currency})
                            </span>
                            <span className="text-orange-400">
                              {item.lineTotal} {currency}
                            </span>
                          </div>
                          <div className="text-zinc-400">
                            الأساسي الباقي:{' '}
                            {item.customizations
                              .filter((c) => c.action === 'kept')
                              .map((c) => c.ingredientName)
                              .join('، ') || 'لا شيء'}
                          </div>
                        </div>
                      ))}
                    </div>

                    {order.review && (
                      <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/25 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-orange-300">
                          <Star className="w-3.5 h-3.5 fill-orange-400 text-orange-400" />
                          <span>تقييم الزبون ({order.review.rating}/5):</span>
                        </div>
                        <p className="text-white">{order.review.comment}</p>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <span className="text-zinc-400 font-bold block">
                        تغيير يدوي للحالة:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            'new',
                            'accepted',
                            'preparing',
                            'ready',
                            'delivered',
                            'rejected',
                            'cancelled',
                          ] as OrderStatus[]
                        ).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusClick(order.id, st)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              order.status === st
                                ? 'bg-orange-500 text-black border-orange-400'
                                : 'bg-[#121212] text-zinc-300 border-white/10 hover:border-white/25'
                            }`}
                          >
                            {STATUS_META[st].label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
