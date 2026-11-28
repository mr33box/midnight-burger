'use client';

import React from 'react';
import {
  ArrowRight,
  Edit3,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { PricedCart, ResolvedCartLine } from '@/lib/types';

interface CartDrawerViewProps {
  pricedCart: PricedCart;
  currency: string;
  isRestaurantOpen: boolean;
  closedMessage: string;
  onBackToMenu: () => void;
  onIncrement: (signature: string) => void;
  onDecrement: (signature: string) => void;
  onRemoveGroup: (signature: string) => void;
  onEditLine: (line: ResolvedCartLine) => void;
  onClearCart: () => void;
  onProceedToReview: () => void;
}

export function CartDrawerView({
  pricedCart,
  currency,
  isRestaurantOpen,
  closedMessage,
  onBackToMenu,
  onIncrement,
  onDecrement,
  onRemoveGroup,
  onEditLine,
  onClearCart,
  onProceedToReview,
}: CartDrawerViewProps) {
  if (pricedCart.lines.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-10 text-center space-y-6">
        <div className="w-20 h-20 mx-auto rounded-3xl bg-[#1a1a1a] border border-white/10 flex items-center justify-center text-orange-400">
          <ShoppingBag className="w-9 h-9" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-extrabold text-white">طلبك راهو فارغ</h2>
          <p className="text-sm text-zinc-400">
            ارجع للقائمة واختار البرغر اللي يسخفك، وخصّصو على ذوقك.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToMenu}
          className="px-6 py-3.5 rounded-2xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-sm inline-flex items-center gap-2 transition cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          تصفح القائمة
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 pb-32 pt-3 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToMenu}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-300 hover:text-white transition cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          زيد برغر آخر
        </button>
        <h2 className="text-lg font-extrabold text-white">
          طلبك ({pricedCart.totalItemsCount})
        </h2>
        <button
          type="button"
          onClick={onClearCart}
          className="text-xs font-semibold text-red-400 hover:text-red-300 transition cursor-pointer"
        >
          تفريغ الكل
        </button>
      </div>

      {/* Grouped Burger Cards */}
      <div className="space-y-3">
        {pricedCart.lines.map((line) => {
          const hasCustomizations =
            line.removedIngredients.length > 0 ||
            line.addedIngredients.length > 0;

          return (
            <div
              key={line.signature}
              className="bg-[#181818] border border-white/8 rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={line.imageUrl}
                  alt={line.productName}
                  className="w-16 h-16 rounded-xl object-cover border border-white/10 shrink-0"
                />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-extrabold text-white text-base flex items-center gap-2">
                      <span>{line.productName}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 font-bold">
                        × {line.quantity}
                      </span>
                    </h3>
                    <span className="font-extrabold text-orange-400 text-base shrink-0">
                      {line.lineSubtotal} {currency}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400 mt-0.5">
                    سعر الحبة: {line.unitPrice} {currency}
                  </p>

                  {/* Configuration details */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {!hasCustomizations && (
                      <span className="text-[11px] px-2.5 py-0.5 rounded-lg bg-white/5 text-zinc-300">
                        نفس المكونات الأساسية (
                        {line.keptIngredients.map((k) => k.name).join('، ')})
                      </span>
                    )}
                    {line.removedIngredients.map((rem) => (
                      <span
                        key={rem.id}
                        className="text-[11px] px-2.5 py-0.5 rounded-lg bg-red-500/15 text-red-300 border border-red-500/20"
                      >
                        بدون {rem.name}
                      </span>
                    ))}
                    {line.addedIngredients.map((add) => (
                      <span
                        key={add.id}
                        className="text-[11px] px-2.5 py-0.5 rounded-lg bg-orange-500/15 text-orange-300 border border-orange-500/25"
                      >
                        + {add.name}
                        {add.price > 0 ? ` (${add.price} ${currency})` : ''}
                      </span>
                    ))}
                  </div>

                  {hasCustomizations && line.keptIngredients.length > 0 && (
                    <p className="text-[11px] text-zinc-500 mt-1.5">
                      مع: {line.keptIngredients.map((k) => k.name).join('، ')}
                    </p>
                  )}
                </div>
              </div>

              {/* Actions row */}
              <div className="flex items-center justify-between pt-2 border-t border-white/6">
                <div className="flex items-center gap-1.5 bg-[#111111] border border-white/10 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => onDecrement(line.signature)}
                    aria-label="نقص حبة"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-300 hover:bg-white/10 transition cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center text-sm font-bold text-white">
                    {line.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onIncrement(line.signature)}
                    aria-label="زيد حبة"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-orange-400 hover:bg-orange-500/15 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEditLine(line)}
                    className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-orange-400" />
                    تعديل المكونات
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveGroup(line.signature)}
                    aria-label="حذف المجموعة"
                    className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Applied Promotions */}
      {pricedCart.appliedOffers.length > 0 && (
        <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
            <Sparkles className="w-4 h-4" />
            <span>عروض وخصومات مطبّقة تلقائياً</span>
          </div>
          {pricedCart.appliedOffers.map((offer) => (
            <div
              key={offer.offerId}
              className="flex items-center justify-between text-xs text-emerald-200"
            >
              <span>{offer.title}</span>
              <span className="font-bold">
                -{offer.discountAmount} {currency}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Totals Card */}
      <div className="bg-[#181818] border border-white/8 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between text-sm text-zinc-400">
          <span>المجموع الأولي</span>
          <span>
            {pricedCart.subtotal} {currency}
          </span>
        </div>
        {pricedCart.discountTotal > 0 && (
          <div className="flex items-center justify-between text-sm text-emerald-400 font-bold">
            <span>الخصم</span>
            <span>
              -{pricedCart.discountTotal} {currency}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between text-base font-extrabold text-white pt-2 border-t border-white/10">
          <span>المجموع النهائي</span>
          <span className="text-xl text-orange-400">
            {pricedCart.total} {currency}
          </span>
        </div>
      </div>

      {!isRestaurantOpen && (
        <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs font-semibold text-center">
          {closedMessage}
        </div>
      )}

      {/* Fixed Bottom CTA */}
      <div className="fixed bottom-0 inset-x-0 z-30 p-4 bg-gradient-to-t from-[#111111] via-[#111111]/95 to-transparent">
        <div className="max-w-xl mx-auto">
          <button
            type="button"
            disabled={!isRestaurantOpen}
            onClick={onProceedToReview}
            className="w-full h-14 rounded-2xl bg-orange-500 hover:bg-orange-400 disabled:bg-zinc-700 disabled:text-zinc-400 text-black font-extrabold text-base flex items-center justify-between px-6 shadow-[0_8px_30px_rgba(249,115,22,0.35)] transition cursor-pointer disabled:cursor-not-allowed"
          >
            <span>مراجعة وتأكيد الطلب</span>
            <span>
              {pricedCart.total} {currency}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
