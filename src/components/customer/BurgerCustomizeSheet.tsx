'use client';

import React, { useState } from 'react';
import { Check, Lock, Minus, Plus, X } from 'lucide-react';
import type { Product } from '@/lib/types';

interface BurgerCustomizeSheetProps {
  product: Product;
  currency: string;
  isRestaurantOpen: boolean;
  closedMessage: string;
  initialRemovedIds?: number[];
  initialAddedIds?: number[];
  initialQuantity?: number;
  editingSignature?: string | null;
  editingGroupQty?: number;
  onClose: () => void;
  onConfirm: (payload: {
    productId: number;
    removedIngredientIds: number[];
    addedIngredientIds: number[];
    quantity: number;
    splitSingleUnit: boolean;
  }) => void;
}

export function BurgerCustomizeSheet({
  product,
  currency,
  isRestaurantOpen,
  closedMessage,
  initialRemovedIds = [],
  initialAddedIds = [],
  initialQuantity = 1,
  editingSignature = null,
  editingGroupQty = 1,
  onClose,
  onConfirm,
}: BurgerCustomizeSheetProps) {
  const [removedIds, setRemovedIds] = useState<number[]>(() =>
    initialRemovedIds.filter(
      (id) =>
        !product.defaultIngredients.some(
          (d) => d.ingredientId === id && d.isCore
        )
    )
  );
  const [addedIds, setAddedIds] = useState<number[]>(() =>
    editingSignature
      ? initialAddedIds
      : product.extraIngredients
        .filter((ext) => ext.defaultChecked && ext.isActive)
        .map((ext) => ext.ingredientId)
  );
  const [quantity, setQuantity] = useState<number>(initialQuantity);
  const [splitSingleUnit, setSplitSingleUnit] = useState<boolean>(
    Boolean(editingSignature && editingGroupQty > 1)
  );

  const isEditing = Boolean(editingSignature);

  const toggleDefaultIngredient = (ingredientId: number) => {
    const ing = product.defaultIngredients.find(
      (d) => d.ingredientId === ingredientId
    );
    if (ing?.isCore) return;
    setRemovedIds((prev) =>
      prev.includes(ingredientId)
        ? prev.filter((id) => id !== ingredientId)
        : [...prev, ingredientId]
    );
  };

  const toggleExtraIngredient = (ingredientId: number) => {
    setAddedIds((prev) =>
      prev.includes(ingredientId)
        ? prev.filter((id) => id !== ingredientId)
        : [...prev, ingredientId]
    );
  };

  const activeDefaultIngredients = product.defaultIngredients.filter(
    (ing) => ing.isActive
  );
  const activeExtraIngredients = product.extraIngredients.filter(
    (ext) => ext.isActive
  );

  const extrasTotal = activeExtraIngredients
    .filter((ext) => addedIds.includes(ext.ingredientId))
    .reduce((sum, ext) => sum + ext.extraPrice, 0);

  const unitPrice = product.price + extrasTotal;

  const handleSubmit = () => {
    onConfirm({
      productId: product.id,
      removedIngredientIds: removedIds,
      addedIngredientIds: addedIds,
      quantity: isEditing ? (splitSingleUnit ? 1 : editingGroupQty) : quantity,
      splitSingleUnit,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={`تخصيص ${product.name}`}
    >
      <div className="w-full max-w-lg max-h-[92vh] bg-[#161616] border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header with photo */}
        <div className="relative flex items-center gap-4 p-4 sm:p-5 border-b border-white/10 bg-[#1a1a1a]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={product.imageUrl}
            alt={product.name}
            className="w-20 h-20 rounded-2xl object-cover border border-white/10 shrink-0"
          />
          <div className="flex-1 min-w-0">
            <h3 className="text-xl font-extrabold text-white truncate">
              {product.name}
            </h3>
            <p className="text-xs text-zinc-400 line-clamp-2 mt-0.5">
              {product.description}
            </p>
            <p className="text-base font-bold text-orange-400 mt-1">
              السعر الأساسي: {product.price} {currency}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable sections */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6">
          {isEditing && editingGroupQty > 1 && (
            <div className="p-3.5 rounded-2xl bg-orange-500/10 border border-orange-500/25 space-y-2">
              <p className="text-xs font-bold text-orange-300">
                عندك {editingGroupQty} حبات بنفس المكونات:
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSplitSingleUnit(true)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${splitSingleUnit
                    ? 'bg-orange-500 text-black border-orange-400'
                    : 'bg-[#1e1e1e] text-zinc-300 border-white/10 hover:border-white/25'
                    }`}
                >
                  عدّل حبة وحدة برك
                </button>
                <button
                  type="button"
                  onClick={() => setSplitSingleUnit(false)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${!splitSingleUnit
                    ? 'bg-orange-500 text-black border-orange-400'
                    : 'bg-[#1e1e1e] text-zinc-300 border-white/10 hover:border-white/25'
                    }`}
                >
                  عدّل كامل ({editingGroupQty})
                </button>
              </div>
            </div>
          )}

          {/* Section A: Default Ingredients */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-orange-500" />
                المكونات الأساسية
              </h4>
              <span className="text-[11px] text-zinc-400">
                نحي واش ما تحبش (السعر ما ينقصش)
              </span>
            </div>

            {activeDefaultIngredients.length === 0 ? (
              <p className="text-xs text-zinc-500">لا توجد مكونات أساسية</p>
            ) : (
              <div className="space-y-2">
                {activeDefaultIngredients.map((ing) => {
                  if (ing.isCore) {
                    return (
                      <div
                        key={ing.ingredientId}
                        className="w-full flex items-center justify-between p-3.5 rounded-2xl border bg-[#1f1f1f] border-orange-500/40 text-white"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-6 h-6 rounded-lg flex items-center justify-center bg-orange-500/20 border border-orange-500/40 text-orange-400">
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                          <span className="font-semibold text-sm">
                            {ing.name}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300">
                          أساسي • لا يُحذف
                        </span>
                      </div>
                    );
                  }

                  const isKept = !removedIds.includes(ing.ingredientId);
                  return (
                    <button
                      key={ing.ingredientId}
                      type="button"
                      onClick={() => toggleDefaultIngredient(ing.ingredientId)}
                      className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition cursor-pointer ${isKept
                        ? 'bg-[#1f1f1f] border-orange-500/35 text-white'
                        : 'bg-[#151515] border-white/5 text-zinc-500'
                        }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center border transition ${isKept
                            ? 'bg-orange-500 border-orange-400 text-black'
                            : 'bg-transparent border-zinc-600 text-transparent'
                            }`}
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                        </span>
                        <span
                          className={`font-semibold text-sm ${!isKept ? 'line-through' : ''
                            }`}
                        >
                          {ing.name}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-zinc-400">
                        {isKept ? 'موجود' : 'منزوع'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section B: Optional Extras */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                إضافات اختيارية
              </h4>
              <span className="text-[11px] text-zinc-400">
                اختر الإضافات اللي تحبها
              </span>
            </div>

            {activeExtraIngredients.length === 0 ? (
              <p className="text-xs text-zinc-500">
                لا توجد إضافات اختيارية متوفرة حالياً لهذا البرغر
              </p>
            ) : (
              <div className="space-y-2">
                {activeExtraIngredients.map((ext) => {
                  const isAdded = addedIds.includes(ext.ingredientId);
                  return (
                    <button
                      key={ext.ingredientId}
                      type="button"
                      onClick={() => toggleExtraIngredient(ext.ingredientId)}
                      className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition cursor-pointer ${isAdded
                        ? 'bg-orange-500/12 border-orange-500 text-white'
                        : 'bg-[#1b1b1b] border-white/8 text-zinc-200 hover:border-white/20'
                        }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center border transition ${isAdded
                            ? 'bg-orange-500 border-orange-400 text-black'
                            : 'bg-transparent border-zinc-600 text-transparent'
                            }`}
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                        </span>
                        <span className="font-semibold text-sm">{ext.name}</span>
                      </div>
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full ${ext.extraPrice > 0
                          ? 'bg-orange-500/20 text-orange-300'
                          : 'bg-white/5 text-zinc-400'
                          }`}
                      >
                        {ext.extraPrice > 0
                          ? `+${ext.extraPrice} ${currency}`
                          : 'مجاني'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Footer CTA */}
        <div className="p-4 sm:p-5 border-t border-white/10 bg-[#1a1a1a] space-y-3">
          {!isRestaurantOpen && (
            <p className="text-xs font-bold text-red-300 text-center bg-red-500/10 border border-red-500/25 rounded-xl p-2">
              {closedMessage}
            </p>
          )}
          <div className="flex items-center justify-between text-sm">
            <span className="text-zinc-400">سعر البرغر الواحد:</span>
            <span className="text-lg font-extrabold text-orange-400">
              {unitPrice} {currency}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {!isEditing && (
              <div className="flex items-center bg-[#121212] border border-white/10 rounded-2xl p-1">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="نقص الكمية"
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-300 hover:bg-white/10 transition cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-9 text-center font-extrabold text-white text-base">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  aria-label="زيد الكمية"
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-orange-400 hover:bg-orange-500/15 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={!isRestaurantOpen}
              onClick={handleSubmit}
              className="flex-1 h-12 rounded-2xl bg-orange-500 hover:bg-orange-400 disabled:bg-zinc-700 disabled:text-zinc-400 active:scale-[0.99] text-black font-extrabold text-base flex items-center justify-between px-5 shadow-[0_6px_24px_rgba(249,115,22,0.3)] transition cursor-pointer disabled:cursor-not-allowed"
            >
              <span>
                {!isRestaurantOpen
                  ? 'الطلب غير متاح حالياً'
                  : isEditing
                    ? 'حفظ التعديلات'
                    : 'أضف للطلب'}
              </span>
              <span>
                {unitPrice *
                  (isEditing ? (splitSingleUnit ? 1 : editingGroupQty) : quantity)}{' '}
                {currency}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
