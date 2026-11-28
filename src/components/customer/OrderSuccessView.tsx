'use client';

import React, { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ChefHat,
  Clock,
  Home,
  Loader2,
  PackageCheck,
  PlusCircle,
  Receipt,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import type { OrderRecord, OrderStatus } from '@/lib/types';

interface OrderSuccessViewProps {
  order: OrderRecord;
  currency: string;
  onStartNewOrder: () => void;
  onOpenMyOrders: () => void;
  onCancelOrder: (orderNumber: string) => Promise<string | null>;
}

const STATUS_STEPS: {
  key: OrderStatus;
  label: string;
  desc: string;
}[] = [
  { key: 'new', label: 'جديد', desc: 'وصل طلبك للمطبخ' },
  { key: 'accepted', label: 'مقبول', desc: 'تم قبول طلبك بنجاح' },
  { key: 'preparing', label: 'قيد التحضير', desc: 'راهو يطيبلك سخون' },
  { key: 'ready', label: 'جاهز', desc: 'راهو طالع لغرفتك' },
  { key: 'delivered', label: 'تم التوصيل', desc: 'بصحتك وراحتك!' },
];

export function OrderSuccessView({
  order,
  currency,
  onStartNewOrder,
  onOpenMyOrders,
  onCancelOrder,
}: OrderSuccessViewProps) {
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const currentStepIndex = STATUS_STEPS.findIndex(
    (s) => s.key === order.status
  );

  const handleCancel = async () => {
    setCancelling(true);
    setCancelError(null);
    const err = await onCancelOrder(order.orderNumber);
    if (err) setCancelError(err);
    setCancelling(false);
  };

  const isTerminalClosed =
    order.status === 'cancelled' || order.status === 'rejected';

  return (
    <div className="max-w-xl mx-auto px-4 py-8 space-y-5">
      {/* Success Hero */}
      <div className="bg-[#181818] border border-orange-500/25 rounded-3xl p-6 text-center space-y-3 shadow-[0_0_40px_rgba(249,115,22,0.12)]">
        <div className="w-16 h-16 mx-auto rounded-full bg-orange-500/20 border border-orange-500/40 flex items-center justify-center text-orange-400">
          {order.status === 'rejected' ? (
            <Ban className="w-9 h-9 text-rose-400" />
          ) : order.status === 'cancelled' ? (
            <XCircle className="w-9 h-9 text-red-400" />
          ) : (
            <CheckCircle2 className="w-9 h-9" />
          )}
        </div>

        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#111111] border border-white/10 text-sm font-extrabold text-orange-400">
          <span>رقم الطلب:</span>
          <span dir="ltr">#{order.orderNumber}</span>
        </div>

        <h2 className="text-2xl font-black text-white">
          {order.status === 'rejected'
            ? 'عذراً، تم رفض الطلب'
            : order.status === 'cancelled'
            ? 'تم إلغاء الطلب'
            : 'طلبية وصلت دوك تلحقك صحبي'}
        </h2>

        <p className="text-sm text-zinc-300 leading-relaxed">
          {order.status === 'rejected'
            ? 'نعتذر منك، لم نتمكن من تنفيذ هذا الطلب حالياً.'
            : order.status === 'cancelled'
            ? 'تم إلغاء هذا الطلب.'
            : `طلبك راهو يتوجد وراح يوصلك مباشرة للغرفة رقم ${order.roomNumber}. الدفع عند الاستلام.`}
        </p>
      </div>

      {/* Live Status Tracker */}
      {!isTerminalClosed && (
        <div className="bg-[#181818] border border-white/8 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">متابعة حالة الطلب</h3>
            <span className="text-[11px] text-zinc-400 inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              تحديث تلقائي مباشر
            </span>
          </div>

          <div className="space-y-2.5">
            {STATUS_STEPS.map((step, idx) => {
              const isCompleted = currentStepIndex >= idx;
              const isCurrent = currentStepIndex === idx;
              const Icon =
                step.key === 'new'
                  ? Clock
                  : step.key === 'accepted'
                  ? ThumbsUp
                  : step.key === 'preparing'
                  ? ChefHat
                  : step.key === 'ready'
                  ? PackageCheck
                  : Home;

              return (
                <div
                  key={step.key}
                  className={`flex items-center gap-3 p-3 rounded-xl border transition ${
                    isCurrent
                      ? 'bg-orange-500/15 border-orange-500/40 text-white'
                      : isCompleted
                      ? 'bg-[#1f1f1f] border-white/10 text-zinc-200'
                      : 'bg-[#141414] border-white/5 text-zinc-500'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isCompleted
                        ? 'bg-orange-500 text-black'
                        : 'bg-white/5 text-zinc-500'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-bold">{step.label}</div>
                    <div className="text-xs opacity-80">{step.desc}</div>
                  </div>
                  {isCompleted && (
                    <CheckCircle2 className="w-4 h-4 text-orange-400 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Cancellation Box */}
      {!isTerminalClosed && order.status !== 'delivered' && (
        <div className="bg-[#181818] border border-white/8 rounded-2xl p-4 space-y-2">
          {order.status === 'new' ? (
            <>
              <p className="text-xs text-zinc-400">
                تقدر تلغي طلبك مادام حالتو مازالت «جديد» قبل ما يقبلو المطعم.
              </p>
              {cancelError && (
                <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/25 rounded-xl p-2.5">
                  {cancelError}
                </p>
              )}
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancel}
                className="w-full h-11 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                {cancelling ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                إلغاء الطلب
              </button>
            </>
          ) : (
            <p className="text-xs text-zinc-400 text-center">
              تم قبول الطلب أو بدء تحضيره — لا يمكن إلغاؤه الآن.
            </p>
          )}
        </div>
      )}

      {/* Order Snapshot Summary */}
      <div className="bg-[#181818] border border-white/8 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-bold text-zinc-300">تفاصيل طلبك</h3>
        <div className="divide-y divide-white/6">
          {order.items.map((item) => {
            const removed = item.customizations.filter(
              (c) => c.action === 'removed'
            );
            const added = item.customizations.filter(
              (c) => c.action === 'added'
            );
            return (
              <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between text-sm font-bold text-white">
                  <span>
                    {item.productName} × {item.quantity}
                  </span>
                  <span>
                    {item.lineTotal} {currency}
                  </span>
                </div>
                {(removed.length > 0 || added.length > 0) && (
                  <p className="text-xs text-zinc-400 mt-0.5">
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

        <div className="pt-3 border-t border-white/10 flex items-center justify-between font-extrabold text-white">
          <span>المجموع النهائي</span>
          <span className="text-lg text-orange-400">
            {order.total} {currency}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenMyOrders}
          className="h-12 rounded-2xl bg-white/8 hover:bg-white/12 border border-white/10 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <Receipt className="w-4 h-4 text-orange-400" />
          طلباتي
        </button>

        <button
          type="button"
          onClick={onStartNewOrder}
          className="h-12 rounded-2xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          طلبية جديدة
        </button>
      </div>
    </div>
  );
}
