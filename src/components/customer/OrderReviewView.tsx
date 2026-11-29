'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Sparkles,
  User,
} from 'lucide-react';
import type { CustomerInfo, PricedCart } from '@/lib/types';

interface OrderReviewViewProps {
  customer: CustomerInfo;
  onCustomerChange: (next: CustomerInfo) => void;
  pricedCart: PricedCart;
  currency: string;
  deliveryInfo: string;
  isRestaurantOpen: boolean;
  closedMessage: string;
  onBackToCart: () => void;
  onSubmitOrder: (notes: string) => Promise<string | null>;
}

export function OrderReviewView({
  customer,
  onCustomerChange,
  pricedCart,
  currency,
  deliveryInfo,
  isRestaurantOpen,
  closedMessage,
  onBackToCart,
  onSubmitOrder,
}: OrderReviewViewProps) {
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (!isRestaurantOpen || submitting) return;

    if (customer.name.trim().length < 2) {
      setError('من فضلك اكتب اسمك (حرفين على الأقل) باش نكملو الطلب.');
      return;
    }
    if (customer.roomNumber.trim().length < 1) {
      setError('رقم الغرفة إجباري باش نوصلولك الطلب.');
      return;
    }
    const cleanPhone = customer.phone.trim().replace(/[\s\-().]/g, '');
    if (!/^0[567]\d{8}$/.test(cleanPhone)) {
      setError(
        'رقم الهاتف إجباري ولازم يكون رقم جزائري صحيح من 10 أرقام يبدأ بـ 05 أو 06 أو 07.'
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    const errMsg = await onSubmitOrder(notes);
    if (errMsg) {
      setError(errMsg);
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 pb-32 pt-3 space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToCart}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-300 hover:text-white transition cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          رجوع للسلة
        </button>
        <h2 className="text-lg font-extrabold text-white">تأكيد الطلب</h2>
        <span className="w-16" />
      </div>

      {/* Order Items Review */}
      <div className="bg-[#181818] border border-white/8 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-bold text-zinc-300">
          ملخص الطلب ({pricedCart.totalItemsCount} برغر)
        </h3>
        <div className="divide-y divide-white/6">
          {pricedCart.lines.map((line) => (
            <div key={line.signature} className="py-3 first:pt-0 last:pb-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-white text-sm">
                  {line.productName}{' '}
                  <span className="text-orange-400">× {line.quantity}</span>
                </div>
                <div className="font-bold text-white text-sm">
                  {line.lineSubtotal} {currency}
                </div>
              </div>
              <div className="text-xs text-zinc-400 flex flex-wrap gap-x-2 gap-y-1">
                {line.removedIngredients.length === 0 &&
                  line.addedIngredients.length === 0 && (
                    <span>نفس المكونات الأساسية</span>
                  )}
                {line.removedIngredients.map((r) => (
                  <span key={r.id} className="text-red-300">
                    بدون {r.name}
                  </span>
                ))}
                {line.addedIngredients.map((a) => (
                  <span key={a.id} className="text-orange-300">
                    + {a.name}
                    {a.price > 0 ? ` (${a.price} ${currency})` : ''}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        {pricedCart.appliedOffers.length > 0 && (
          <div className="pt-2 border-t border-white/8 space-y-1.5">
            {pricedCart.appliedOffers.map((offer) => (
              <div
                key={offer.offerId}
                className="flex items-center justify-between text-xs text-emerald-400 font-semibold"
              >
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  {offer.title}
                </span>
                <span>
                  -{offer.discountAmount} {currency}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="pt-3 border-t border-white/10 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>المجموع قبل الخصم</span>
            <span>
              {pricedCart.subtotal} {currency}
            </span>
          </div>
          {pricedCart.discountTotal > 0 && (
            <div className="flex items-center justify-between text-xs text-emerald-400 font-bold">
              <span>إجمالي الخصومات</span>
              <span>
                -{pricedCart.discountTotal} {currency}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between text-base font-extrabold text-white pt-1">
            <span>المبلغ المطلوب عند الاستلام</span>
            <span className="text-xl text-orange-400">
              {pricedCart.total} {currency}
            </span>
          </div>
        </div>
      </div>

      {/* Customer Delivery Info Form (Final Step before Confirmation) */}
      <div className="bg-[#181818] border border-orange-500/25 rounded-2xl p-4 space-y-3.5">
        <div>
          <h3 className="text-sm font-extrabold text-white">
            معلومات التوصيل
          </h3>
          <p className="text-[11px] text-zinc-400 mt-0.5">{deliveryInfo}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="cust-name"
              className="text-xs font-bold text-zinc-300 flex items-center gap-1.5"
            >
              <User className="w-3.5 h-3.5 text-orange-400" />
              <span>الاسم</span>
              <span className="text-orange-400">*</span>
            </label>
            <input
              id="cust-name"
              type="text"
              required
              value={customer.name}
              onChange={(e) =>
                onCustomerChange({ ...customer, name: e.target.value })
              }
              placeholder="مثال: أمين"
              className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 focus:border-orange-500 focus:outline-none px-3.5 text-sm text-white placeholder:text-zinc-500"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cust-room"
              className="text-xs font-bold text-zinc-300 flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-orange-400" />
              <span>رقم الغرفة</span>
              <span className="text-orange-400">*</span>
            </label>
            <input
              id="cust-room"
              type="text"
              required
              value={customer.roomNumber}
              onChange={(e) =>
                onCustomerChange({ ...customer, roomNumber: e.target.value })
              }
              placeholder="مثال: 212 أو B-14"
              className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 focus:border-orange-500 focus:outline-none px-3.5 text-sm text-white placeholder:text-zinc-500"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="cust-phone"
              className="text-xs font-bold text-zinc-300 flex items-center gap-1.5"
            >
              <Phone className="w-3.5 h-3.5 text-orange-400" />
              <span>رقم الهاتف</span>
              <span className="text-orange-400">*</span>
            </label>
            <input
              id="cust-phone"
              type="tel"
              required
              inputMode="numeric"
              maxLength={10}
              dir="ltr"
              value={customer.phone}
              onChange={(e) =>
                onCustomerChange({
                  ...customer,
                  phone: e.target.value.replace(/[^\d]/g, '').slice(0, 10),
                })
              }
              placeholder="05XXXXXXXX / 06XXXXXXXX / 07XXXXXXXX"
              className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 focus:border-orange-500 focus:outline-none px-3.5 text-sm text-white text-right placeholder:text-zinc-500"
            />
          </div>
        </div>
      </div>

      {/* Customer Special Order Instructions Field */}
      <div className="bg-[#181818] border border-white/8 rounded-2xl p-4 space-y-2">
        <label
          htmlFor="order-notes"
          className="text-sm font-bold text-white flex items-center gap-2"
        >
          <MessageSquare className="w-4 h-4 text-orange-400" />
          رومارك
        </label>
        <textarea
          id="order-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="ملاحظة خاصة بالطلب (اختياري): مثلاً كثرلي الهريسة أو عيطلي قدام الباب..."
          className="w-full rounded-xl bg-[#111111] border border-white/10 focus:border-orange-500 focus:outline-none p-3 text-sm text-white placeholder:text-zinc-500 resize-none"
        />
      </div>

      {(!isRestaurantOpen || error) && (
        <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs font-semibold text-center">
          {error || closedMessage}
        </div>
      )}

      {/* Fixed Bottom Confirm CTA */}
      <div className="fixed bottom-0 inset-x-0 z-30 p-4 bg-gradient-to-t from-[#111111] via-[#111111]/95 to-transparent">
        <div className="max-w-xl mx-auto">
          <button
            type="button"
            disabled={!isRestaurantOpen || submitting}
            onClick={handleConfirm}
            className="w-full h-14 rounded-2xl bg-orange-500 hover:bg-orange-400 disabled:bg-zinc-700 disabled:text-zinc-400 text-black font-extrabold text-base flex items-center justify-center gap-2 shadow-[0_8px_30px_rgba(249,115,22,0.35)] transition cursor-pointer disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جاري إرسال طلبك...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                <span>
                  أكد الطلب • {pricedCart.total} {currency}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
