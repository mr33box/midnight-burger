'use client';

import React, { useState } from 'react';
import { Edit3, Percent, Plus, Trash2, X } from 'lucide-react';
import type { Offer, OfferType, Product } from '@/lib/types';

interface AdminOffersSectionProps {
  offers: Offer[];
  products: Product[];
  currency: string;
  adminFetch: (path: string, init?: RequestInit) => Promise<Response>;
  onRefreshOffers: () => Promise<void>;
}

const OFFER_TYPE_LABELS: Record<OfferType, string> = {
  percentage: 'نسبة مئوية (%)',
  fixed: 'تخفيض ثابت (دج)',
  buy_x_get_y: 'اشترِ X واحصل على Y مجاناً',
  bundle: 'باقة / عرض خاص',
};

function toLocalInputDate(iso: string): string {
  try {
    return new Date(iso).toISOString().slice(0, 16);
  } catch {
    return new Date().toISOString().slice(0, 16);
  }
}

export function AdminOffersSection({
  offers,
  products,
  currency,
  adminFetch,
  onRefreshOffers,
}: AdminOffersSectionProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<Offer | null>(null);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [offerType, setOfferType] = useState<OfferType>('percentage');
  const [discountValue, setDiscountValue] = useState('15');
  const [buyQty, setBuyQty] = useState('3');
  const [getQty, setGetQty] = useState('1');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [allowStacking, setAllowStacking] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<
    Record<number, number>
  >({});

  const openNewModal = () => {
    setEditingOffer(null);
    setTitle('');
    setDescription('');
    setOfferType('percentage');
    setDiscountValue('15');
    setBuyQty('3');
    setGetQty('1');
    setStartDate(toLocalInputDate(new Date().toISOString()));
    setEndDate(
      toLocalInputDate(new Date(Date.now() + 30 * 86400000).toISOString())
    );
    setIsActive(true);
    setAllowStacking(false);
    setSelectedProducts(products[0] ? { [products[0].id]: 1 } : {});
    setModalOpen(true);
  };

  const openEditModal = (offer: Offer) => {
    setEditingOffer(offer);
    setTitle(offer.title);
    setDescription(offer.description);
    setOfferType(offer.offerType);
    setDiscountValue(String(offer.discountValue));
    setBuyQty(String(offer.buyQty ?? 3));
    setGetQty(String(offer.getQty ?? 1));
    setStartDate(toLocalInputDate(offer.startDate));
    setEndDate(toLocalInputDate(offer.endDate));
    setIsActive(offer.isActive);
    setAllowStacking(offer.allowStacking);
    const map: Record<number, number> = {};
    for (const p of offer.products) {
      map[p.productId] = p.requiredQty;
    }
    setSelectedProducts(map);
    setModalOpen(true);
  };

  const toggleProduct = (productId: number) => {
    setSelectedProducts((prev) => {
      const next = { ...prev };
      if (next[productId]) {
        delete next[productId];
      } else {
        next[productId] = 1;
      }
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const productItems = Object.entries(selectedProducts).map(
      ([pid, requiredQty]) => ({
        productId: Number(pid),
        requiredQty,
      })
    );
    if (productItems.length === 0) {
      alert('اختر منتجاً واحداً على الأقل لهذا العرض');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        title,
        description,
        offerType,
        discountValue: Number(discountValue || 0),
        buyQty: offerType === 'buy_x_get_y' ? Number(buyQty || 1) : null,
        getQty: offerType === 'buy_x_get_y' ? Number(getQty || 1) : null,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        isActive,
        allowStacking,
        products: productItems,
      };

      const url = editingOffer ? `/offers/${editingOffer.id}` : '/offers';
      const method = editingOffer ? 'PATCH' : 'POST';

      const res = await adminFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await onRefreshOffers();
        setModalOpen(false);
      } else {
        const err = (await res.json()) as { error?: string };
        alert(err.error || 'تعذر حفظ العرض');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (offer: Offer) => {
    await adminFetch(`/offers/${offer.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !offer.isActive }),
    });
    await onRefreshOffers();
  };

  const handleDelete = async (offer: Offer) => {
    if (!confirm(`حذف العرض "${offer.title}"؟`)) return;
    await adminFetch(`/offers/${offer.id}`, { method: 'DELETE' });
    await onRefreshOffers();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-extrabold text-white flex items-center gap-2">
          <Percent className="w-4 h-4 text-orange-400" />
          العروض والتخفيضات ({offers.length})
        </h3>
        <button
          type="button"
          onClick={openNewModal}
          className="h-10 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          إضافة عرض جديد
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {offers.map((offer) => (
          <div
            key={offer.id}
            className={`bg-[#161616] border rounded-2xl p-4 space-y-2.5 ${
              offer.isActive
                ? 'border-white/12'
                : 'border-white/6 opacity-60'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300">
                  {OFFER_TYPE_LABELS[offer.offerType]}
                </span>
                <h4 className="text-sm font-extrabold text-white">
                  {offer.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => handleToggleActive(offer)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                  offer.isActive
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-white/8 text-zinc-400'
                }`}
              >
                {offer.isActive ? 'مفعل' : 'معطل'}
              </button>
            </div>

            {offer.description && (
              <p className="text-xs text-zinc-400 line-clamp-1">
                {offer.description}
              </p>
            )}

            <div className="text-[11px] text-zinc-300 flex flex-wrap gap-1.5">
              {offer.products.map((p) => (
                <span
                  key={p.productId}
                  className="px-2 py-0.5 rounded-lg bg-white/5 text-zinc-200"
                >
                  {p.productName}
                  {offer.offerType === 'bundle' ? ` ×${p.requiredQty}` : ''}
                </span>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/8 text-xs">
              <span className="text-zinc-500" dir="ltr">
                {new Date(offer.startDate).toLocaleDateString()} →{' '}
                {new Date(offer.endDate).toLocaleDateString()}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(offer)}
                  className="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-orange-400" />
                  تعديل
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(offer)}
                  className="p-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl max-h-[92vh] bg-[#181818] border border-white/10 rounded-3xl flex flex-col overflow-hidden"
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-white">
                {editingOffer ? 'تعديل العرض' : 'إنشاء عرض ترويجي'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-300">
                  عنوان العرض
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: خصم 20% على الكلاسيك"
                  className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-300">الوصف</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl bg-[#111111] border border-white/10 p-3 text-sm text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">
                    نوع العرض
                  </label>
                  <select
                    value={offerType}
                    onChange={(e) => setOfferType(e.target.value as OfferType)}
                    className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
                  >
                    <option value="percentage">نسبة مئوية (%)</option>
                    <option value="fixed">تخفيض ثابت ({currency})</option>
                    <option value="buy_x_get_y">اشترِ X واحصل على Y</option>
                    <option value="bundle">باقة بسعر خاص</option>
                  </select>
                </div>

                {offerType === 'buy_x_get_y' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-zinc-300">
                        اشترِ (X)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={buyQty}
                        onChange={(e) => setBuyQty(e.target.value)}
                        className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-zinc-300">
                        مجاني (Y)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={getQty}
                        onChange={(e) => setGetQty(e.target.value)}
                        className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300">
                      {offerType === 'percentage'
                        ? 'نسبة الخصم (%)'
                        : offerType === 'fixed'
                        ? `قيمة الخصم (${currency})`
                        : `سعر الباقة (${currency})`}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">
                    تاريخ البداية
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">
                    تاريخ النهاية
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-300">
                  المنتجات المشمولة في العرض
                </label>
                <div className="space-y-1.5">
                  {products.map((p) => {
                    const checked = Boolean(selectedProducts[p.id]);
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-[#121212] border border-white/8"
                      >
                        <label className="flex items-center gap-2.5 text-sm font-bold text-white cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleProduct(p.id)}
                            className="accent-orange-500 w-4 h-4"
                          />
                          <span>{p.name}</span>
                        </label>
                        {checked && offerType === 'bundle' && (
                          <input
                            type="number"
                            min={1}
                            value={selectedProducts[p.id]}
                            onChange={(e) =>
                              setSelectedProducts((prev) => ({
                                ...prev,
                                [p.id]: Math.max(1, Number(e.target.value)),
                              }))
                            }
                            className="w-20 h-8 rounded-lg bg-[#1a1a1a] border border-white/10 px-2 text-xs text-white"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-xs font-bold text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="accent-orange-500 w-4 h-4"
                  />
                  <span>العرض مفعل</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowStacking}
                    onChange={(e) => setAllowStacking(e.target.checked)}
                    className="accent-orange-500 w-4 h-4"
                  />
                  <span>السماح بجمع العرض مع عروض أخرى</span>
                </label>
              </div>
            </div>

            <div className="p-4 border-t border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-white/8 text-xs font-bold text-zinc-300 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-extrabold cursor-pointer"
              >
                {busy ? 'جاري الحفظ...' : 'حفظ العرض'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
