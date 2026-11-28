'use client';

import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  ChefHat,
  Clock,
  Eye,
  MapPin,
  MessageSquare,
  PackageCheck,
  Phone,
  Search,
  ThumbsUp,
  User,
  X,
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

const STATUS_META: Record<
  OrderStatus,
  { label: string; badgeCls: string }
> = {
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
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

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
          order.roomNumber.toLowerCase().includes(q);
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
      if (selectedOrder?.id === orderId) {
        setSelectedOrder((prev) => (prev ? { ...prev, status } : null));
      }
    } finally {
      setUpdatingId(null);
    }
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
      {/* Search + Filters */}
      <div className="bg-[#181818] border border-white/8 rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث برقم الطلب، اسم الزبون، أو رقم الغرفة..."
            className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 focus:border-orange-500 focus:outline-none pr-10 pl-4 text-sm text-white placeholder:text-zinc-500"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {filters.map((f) => {
            const active = statusFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => onStatusFilterChange(f.key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition cursor-pointer flex items-center gap-1.5 ${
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

      {/* Orders Grid */}
      {filteredOrders.length === 0 ? (
        <div className="bg-[#181818] border border-white/8 rounded-2xl p-10 text-center text-sm text-zinc-400">
          لا توجد طلبات مطابقة حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredOrders.map((order) => {
            const meta = STATUS_META[order.status];
            const isBusy = updatingId === order.id;

            return (
              <div
                key={order.id}
                className={`bg-[#181818] border rounded-2xl p-4 space-y-3.5 transition ${
                  order.status === 'new'
                    ? 'border-orange-500/50 shadow-[0_0_24px_rgba(249,115,22,0.12)]'
                    : 'border-white/8'
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      dir="ltr"
                      className="font-mono text-sm font-black px-3 py-1 rounded-xl bg-orange-500/15 text-orange-400 border border-orange-500/30"
                    >
                      #{order.orderNumber}
                    </span>
                    <div>
                      <div className="text-base font-extrabold text-white flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-orange-400" />
                        {order.customerName}
                      </div>
                      <div className="text-xs text-zinc-400 flex items-center gap-3 mt-0.5">
                        <span className="inline-flex items-center gap-1 text-zinc-200 font-bold">
                          <MapPin className="w-3 h-3 text-orange-400" />
                          غرفة {order.roomNumber}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatTime(order.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full border shrink-0 ${meta.badgeCls}`}
                  >
                    {meta.label}
                  </span>
                </div>

                {order.phone && (
                  <a
                    href={`tel:${order.phone}`}
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 hover:text-orange-400 bg-white/5 px-2.5 py-1 rounded-lg"
                  >
                    <Phone className="w-3 h-3 text-orange-400" />
                    {order.phone}
                  </a>
                )}

                {/* Items List */}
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
                        className="text-xs border-b border-white/5 last:border-b-0 pb-2 last:pb-0 space-y-1"
                      >
                        <div className="flex items-center justify-between font-bold text-white">
                          <span>
                            {item.productName}{' '}
                            <span className="text-orange-400">
                              × {item.quantity}
                            </span>
                          </span>
                          <span>
                            {item.lineTotal} {currency}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {removed.length === 0 && added.length === 0 && (
                            <span className="text-[11px] text-zinc-400">
                              مكونات عادية
                            </span>
                          )}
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
                      </div>
                    );
                  })}
                </div>

                {order.notes && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200 flex items-start gap-2">
                    <MessageSquare className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>{order.notes}</span>
                  </div>
                )}

                {/* Totals */}
                <div className="flex items-center justify-between pt-1">
                  <div className="text-xs text-zinc-400">
                    {order.discountTotal > 0 && (
                      <span className="text-emerald-400 font-semibold">
                        خصم: -{order.discountTotal} {currency}
                      </span>
                    )}
                  </div>
                  <div className="text-base font-black text-orange-400">
                    المجموع: {order.total} {currency}
                  </div>
                </div>

                {/* Large Touch-Friendly Controls */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/8">
                  {order.status === 'new' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusClick(order.id, 'accepted')}
                        className="flex-1 min-h-11 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <ThumbsUp className="w-4 h-4" />
                        قبول الطلب
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusClick(order.id, 'preparing')}
                        className="flex-1 min-h-11 px-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <ChefHat className="w-4 h-4" />
                        بدء التحضير
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusClick(order.id, 'rejected')}
                        className="min-h-11 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <Ban className="w-4 h-4" />
                        رفض
                      </button>
                    </>
                  )}

                  {order.status === 'accepted' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusClick(order.id, 'preparing')}
                      className="flex-1 min-h-11 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <ChefHat className="w-4 h-4" />
                      بدء التحضير
                    </button>
                  )}

                  {order.status === 'preparing' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusClick(order.id, 'ready')}
                      className="flex-1 min-h-11 px-4 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <PackageCheck className="w-4 h-4" />
                      جاهز للتوصيل
                    </button>
                  )}

                  {order.status === 'ready' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusClick(order.id, 'delivered')}
                      className="flex-1 min-h-11 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      تم التوصيل
                    </button>
                  )}

                  {(order.status === 'accepted' ||
                    order.status === 'preparing') && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusClick(order.id, 'cancelled')}
                      className="min-h-11 px-3.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      إلغاء
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="min-h-11 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-200 font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    التفاصيل
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Order Details Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90vh] bg-[#181818] border border-white/10 rounded-3xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  dir="ltr"
                  className="font-mono font-black text-orange-400 text-base"
                >
                  #{selectedOrder.orderNumber}
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                    STATUS_META[selectedOrder.status].badgeCls
                  }`}
                >
                  {STATUS_META[selectedOrder.status].label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
              <div className="bg-[#121212] rounded-2xl p-3.5 space-y-1.5">
                <div>
                  <span className="text-zinc-400">الزبون: </span>
                  <span className="font-bold text-white">
                    {selectedOrder.customerName}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-400">الغرفة: </span>
                  <span className="font-bold text-white">
                    {selectedOrder.roomNumber}
                  </span>
                </div>
                {selectedOrder.phone && (
                  <div>
                    <span className="text-zinc-400">الهاتف: </span>
                    <span dir="ltr" className="font-bold text-white">
                      {selectedOrder.phone}
                    </span>
                  </div>
                )}
                {selectedOrder.notes && (
                  <div className="pt-1 text-amber-300">
                    ملاحظة: {selectedOrder.notes}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {selectedOrder.items.map((item) => (
                  <div
                    key={item.id}
                    className="bg-[#121212] rounded-2xl p-3.5 space-y-1.5"
                  >
                    <div className="flex justify-between font-bold text-white">
                      <span>
                        {item.productName} × {item.quantity}
                      </span>
                      <span className="text-orange-400">
                        {item.lineTotal} {currency}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400 space-y-0.5">
                      <div>
                        المكونات الباقية:{' '}
                        {item.customizations
                          .filter((c) => c.action === 'kept')
                          .map((c) => c.ingredientName)
                          .join('، ') || 'لا شيء'}
                      </div>
                      {item.customizations.some((c) => c.action === 'removed') && (
                        <div className="text-red-300">
                          منزوع:{' '}
                          {item.customizations
                            .filter((c) => c.action === 'removed')
                            .map((c) => c.ingredientName)
                            .join('، ')}
                        </div>
                      )}
                      {item.customizations.some((c) => c.action === 'added') && (
                        <div className="text-orange-300">
                          إضافات:{' '}
                          {item.customizations
                            .filter((c) => c.action === 'added')
                            .map(
                              (c) =>
                                `${c.ingredientName}${
                                  c.extraPrice > 0 ? ` (+${c.extraPrice})` : ''
                                }`
                            )
                            .join('، ')}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-zinc-400">تغيير الحالة:</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                      disabled={updatingId === selectedOrder.id}
                      onClick={() => handleStatusClick(selectedOrder.id, st)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        selectedOrder.status === st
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
          </div>
        </div>
      )}
    </div>
  );
}
