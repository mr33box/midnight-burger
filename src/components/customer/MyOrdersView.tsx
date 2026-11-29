'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  ChefHat,
  Clock,
  Home,
  Loader2,
  PackageCheck,
  Receipt,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import type { OrderRecord, OrderStatus } from '@/lib/types';

interface MyOrdersViewProps {
  orders: OrderRecord[];
  currency: string;
  onBackToMenu: () => void;
  onSelectOrder: (order: OrderRecord) => void;
  onCancelOrder: (orderNumber: string) => Promise<string | null>;
}

const STATUS_BADGE: Record<
  OrderStatus,
  { label: string; cls: string; icon: React.ComponentType<{ className?: string }> }
> = {
  new: {
    label: 'جديد',
    cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    icon: Clock,
  },
  accepted: {
    label: 'مقبول',
    cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    icon: ThumbsUp,
  },
  preparing: {
    label: 'قيد التحضير',
    cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    icon: ChefHat,
  },
  ready: {
    label: 'جاهز',
    cls: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    icon: PackageCheck,
  },
  delivered: {
    label: 'تم التوصيل',
    cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    icon: Home,
  },
  rejected: {
    label: 'مرفوض',
    cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    icon: Ban,
  },
  cancelled: {
    label: 'ملغي',
    cls: 'bg-red-500/20 text-red-300 border-red-500/40',
    icon: XCircle,
  },
};

export function MyOrdersView({
  orders,
  currency,
  onBackToMenu,
  onSelectOrder,
  onCancelOrder,
}: MyOrdersViewProps) {
  const [cancellingNumber, setCancellingNumber] = useState<string | null>(null);
  const [cancelErrors, setCancelErrors] = useState<Record<string, string>>({});

  const handleCancel = async (orderNumber: string) => {
    setCancellingNumber(orderNumber);
    setCancelErrors((prev) => {
      const next = { ...prev };
      delete next[orderNumber];
      return next;
    });
    const err = await onCancelOrder(orderNumber);
    if (err) {
      setCancelErrors((prev) => ({ ...prev, [orderNumber]: err }));
    }
    setCancellingNumber(null);
  };

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('ar-DZ', {
        timeZone: 'Africa/Algiers',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 pt-4 pb-20 space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToMenu}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-300 hover:text-white transition cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          رجوع للقائمة
        </button>
        <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
          <Receipt className="w-4 h-4 text-orange-400" />
          طلباتي ({orders.length})
        </h2>
        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          مباشر
        </span>
      </div>

      {orders.length === 0 ? (
        <div className="bg-[#181818] border border-white/8 rounded-3xl p-10 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-orange-400">
            <Receipt className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-white">
              ما عندكش طلبات من هذا الجهاز بعد
            </h3>
            <p className="text-xs text-zinc-400">
              أي طلبية تبعتها راح تبان هنا وتقدر تتابع حالتها لحظة بلحظة.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToMenu}
            className="px-5 py-3 rounded-2xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-xs cursor-pointer"
          >
            اطلب برغر درك
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {orders.map((order) => {
            const meta = STATUS_BADGE[order.status];
            const StatusIcon = meta.icon;
            const canCancel = order.status === 'new';
            const isActiveFlow =
              order.status === 'new' ||
              order.status === 'accepted' ||
              order.status === 'preparing' ||
              order.status === 'ready';

            return (
              <div
                key={order.id}
                className={`bg-[#181818] border rounded-2xl p-4 space-y-3 ${
                  isActiveFlow ? 'border-orange-500/35' : 'border-white/8'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        dir="ltr"
                        className="font-mono text-sm font-black text-orange-400 bg-orange-500/15 px-2.5 py-0.5 rounded-lg"
                      >
                        #{order.orderNumber}
                      </span>
                      <span className="text-xs text-zinc-400">
                        {formatDate(order.createdAt)}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400 mt-1">
                      غرفة {order.roomNumber} • {order.customerName}
                    </div>
                  </div>

                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full border inline-flex items-center gap-1.5 shrink-0 ${meta.cls}`}
                  >
                    <StatusIcon className="w-3.5 h-3.5" />
                    {meta.label}
                  </span>
                </div>

                {/* Items */}
                <div className="bg-[#121212] border border-white/6 rounded-xl p-3 space-y-1.5">
                  {order.items.map((item) => {
                    const removed = item.customizations.filter(
                      (c) => c.action === 'removed'
                    );
                    const added = item.customizations.filter(
                      (c) => c.action === 'added'
                    );
                    return (
                      <div key={item.id} className="text-xs space-y-0.5">
                        <div className="flex items-center justify-between font-bold text-white">
                          <span>
                            {item.productName} × {item.quantity}
                          </span>
                          <span>
                            {item.lineTotal} {currency}
                          </span>
                        </div>
                        {(removed.length > 0 || added.length > 0) && (
                          <p className="text-[11px] text-zinc-400">
                            {[
                              ...removed.map((r) => `بدون ${r.ingredientName}`),
                              ...added.map((a) => `+ ${a.ingredientName}`),
                            ].join(' • ')}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {order.notes && (
                  <p className="text-xs text-zinc-400">
                    ملاحظتك: {order.notes}
                  </p>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-zinc-400">
                    {order.discountTotal > 0
                      ? `وفرت ${order.discountTotal} ${currency}`
                      : 'الدفع عند الاستلام'}
                  </span>
                  <span className="text-base font-black text-orange-400">
                    {order.total} {currency}
                  </span>
                </div>

                {/* Cancellation Rule & Details Button */}
                <div className="pt-2 border-t border-white/8 space-y-2">
                  {cancelErrors[order.orderNumber] && (
                    <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/25 rounded-xl p-2.5">
                      {cancelErrors[order.orderNumber]}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectOrder(order)}
                      className="px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-orange-400" />
                      {order.status === 'delivered' && !order.review
                        ? 'تقييم الطلب'
                        : 'تتبع التفاصيل'}
                    </button>

                    {canCancel ? (
                      <button
                        type="button"
                        disabled={cancellingNumber === order.orderNumber}
                        onClick={() => handleCancel(order.orderNumber)}
                        className="px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {cancellingNumber === order.orderNumber ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        إلغاء الطلب
                      </button>
                    ) : (
                      (order.status === 'accepted' ||
                        order.status === 'preparing' ||
                        order.status === 'ready') && (
                        <span className="text-[11px] text-zinc-400">
                          تم قبول الطلب — لا يمكن الإلغاء الآن
                        </span>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
