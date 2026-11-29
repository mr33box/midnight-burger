'use client';

import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { Ingredient, IngredientRole, Product } from '@/lib/types';

interface AdminMenuSectionProps {
  products: Product[];
  ingredients: Ingredient[];
  currency: string;
  adminFetch: (path: string, init?: RequestInit) => Promise<Response>;
  onRefreshMenu: () => Promise<void>;
}

interface ProductFormLink {
  ingredientId: number;
  name: string;
  role: IngredientRole;
  customPrice: string; // empty string = use default extra price
}

export function AdminMenuSection({
  products,
  ingredients,
  currency,
  adminFetch,
  onRefreshMenu,
}: AdminMenuSectionProps) {
  const [subTab, setSubTab] = useState<'products' | 'ingredients'>('products');
  const [stockExpanded, setStockExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Product modal state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [pName, setPName] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pPrice, setPPrice] = useState('200');
  const [pImage, setPImage] = useState('/images/classic-burger.jpg');
  const [pActive, setPActive] = useState(true);
  const [pLinks, setPLinks] = useState<ProductFormLink[]>([]);

  // New ingredient inline form
  const [newIngName, setNewIngName] = useState('');
  const [newIngPrice, setNewIngPrice] = useState('0');
  const [newIngCore, setNewIngCore] = useState(false);
  const [editingIng, setEditingIng] = useState<Ingredient | null>(null);
  const [ingEditName, setIngEditName] = useState('');
  const [ingEditPrice, setIngEditPrice] = useState('0');
  const [ingEditCore, setIngEditCore] = useState(false);

  const openNewProductModal = () => {
    setEditingProduct(null);
    setPName('');
    setPDesc('');
    setPPrice('200');
    setPImage('/images/classic-burger.jpg');
    setPActive(true);
    setPLinks(
      ingredients.map((ing) => ({
        ingredientId: ing.id,
        name: ing.name,
        role: 'extra',
        customPrice: '',
      }))
    );
    setIsProductModalOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    setEditingProduct(product);
    setPName(product.name);
    setPDesc(product.description);
    setPPrice(String(product.price));
    setPImage(product.imageUrl);
    setPActive(product.isActive);

    const linkMap = new Map(product.allLinks.map((l) => [l.ingredientId, l]));
    setPLinks(
      ingredients.map((ing) => {
        const existing = linkMap.get(ing.id);
        return {
          ingredientId: ing.id,
          name: ing.name,
          role: existing ? existing.role : 'excluded',
          customPrice:
            existing && existing.extraPrice !== ing.extraPrice
              ? String(existing.extraPrice)
              : '',
        };
      })
    );
    setIsProductModalOpen(true);
  };

  const handleUploadImage = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch('/upload', {
        method: 'POST',
        body: fd,
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (res.ok && data.url) {
        setPImage(data.url);
      } else {
        alert(data.error || 'فشل رفع الصورة');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: pName,
        description: pDesc,
        price: Number(pPrice),
        imageUrl: pImage,
        isActive: pActive,
        links: pLinks.map((l, idx) => ({
          ingredientId: l.ingredientId,
          role: l.role,
          customPrice:
            l.customPrice.trim() !== '' ? Number(l.customPrice) : null,
          sortOrder: idx + 1,
        })),
      };

      const url = editingProduct
        ? `/products/${editingProduct.id}`
        : '/products';
      const method = editingProduct ? 'PATCH' : 'POST';

      const res = await adminFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await onRefreshMenu();
        setIsProductModalOpen(false);
      } else {
        const err = (await res.json()) as { error?: string };
        alert(err.error || 'تعذر حفظ المنتج');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleProductActive = async (product: Product) => {
    await adminFetch(`/products/${product.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !product.isActive }),
    });
    await onRefreshMenu();
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!confirm(`متأكد تحب تحذف "${product.name}"؟`)) return;
    await adminFetch(`/products/${product.id}`, { method: 'DELETE' });
    await onRefreshMenu();
  };

  const handleAddIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIngName.trim()) return;
    setBusy(true);
    try {
      const res = await adminFetch('/ingredients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newIngName.trim(),
          extraPrice: Number(newIngPrice || 0),
          isCore: newIngCore,
        }),
      });
      if (res.ok) {
        setNewIngName('');
        setNewIngPrice('0');
        setNewIngCore(false);
        await onRefreshMenu();
      } else {
        const err = (await res.json()) as { error?: string };
        alert(err.error || 'تعذر إضافة المكون');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveIngredient = async (id: number) => {
    setBusy(true);
    try {
      await adminFetch(`/ingredients/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: ingEditName.trim(),
          extraPrice: Number(ingEditPrice || 0),
          isCore: ingEditCore,
        }),
      });
      setEditingIng(null);
      await onRefreshMenu();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleIngredient = async (ing: Ingredient) => {
    await adminFetch(`/ingredients/${ing.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !ing.isActive }),
    });
    await onRefreshMenu();
  };

  const handleDeleteIngredient = async (ing: Ingredient) => {
    if (!confirm(`حذف المكون "${ing.name}"؟`)) return;
    await adminFetch(`/ingredients/${ing.id}`, { method: 'DELETE' });
    await onRefreshMenu();
  };

  const outOfStockIngredients = ingredients.filter((i) => !i.isActive);

  return (
    <div className="space-y-4">
      {/* Collapsible Ingredient Stock Availability Bar */}
      <div className="bg-[#161616] border border-white/8 rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setStockExpanded((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-right hover:bg-white/[0.02] transition cursor-pointer"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h3 className="text-xs font-extrabold text-zinc-200">
              توفر المكونات
            </h3>
            {outOfStockIngredients.length === 0 ? (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                الكل متوفر ({ingredients.length})
              </span>
            ) : (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 truncate max-w-[220px] sm:max-w-none">
                {outOfStockIngredients.length} نافذ:{' '}
                {outOfStockIngredients.map((i) => i.name).join('، ')}
              </span>
            )}
          </div>
          <span className="text-[11px] font-bold text-zinc-400 inline-flex items-center gap-1 shrink-0">
            <span>{stockExpanded ? 'إخفاء' : 'تعديل'}</span>
            {stockExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {stockExpanded && (
          <div className="px-4 pb-3.5 pt-2.5 border-t border-white/6 space-y-2">
            <div className="text-[11px] text-zinc-500">
              اضغط على أي مكون لتبديل حالته فوراً (متوفر / نافذ):
            </div>
            <div className="flex flex-wrap gap-2">
              {ingredients.map((ing) => (
                <button
                  key={ing.id}
                  type="button"
                  onClick={() => handleToggleIngredient(ing)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                    ing.isActive
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                      : 'bg-red-500/15 border-red-500/35 text-red-300 line-through hover:bg-red-500/25'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      ing.isActive ? 'bg-emerald-400' : 'bg-red-500'
                    }`}
                  />
                  <span>{ing.name}</span>
                  {ing.isCore && (
                    <span className="text-[9px] px-1 rounded bg-orange-500/20 text-orange-300">
                      أساسي
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-[#181818] border border-white/8">
          <button
            type="button"
            onClick={() => setSubTab('products')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              subTab === 'products'
                ? 'bg-orange-500 text-black'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            البرغر والأسعار ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ingredients')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              subTab === 'ingredients'
                ? 'bg-orange-500 text-black'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            المكونات والإضافات ({ingredients.length})
          </button>
        </div>

        {subTab === 'products' && (
          <button
            type="button"
            onClick={openNewProductModal}
            className="h-10 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            إضافة برغر جديد
          </button>
        )}
      </div>

      {/* PRODUCTS TAB */}
      {subTab === 'products' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {products.map((product) => (
            <div
              key={product.id}
              className={`bg-[#161616] border rounded-2xl overflow-hidden flex flex-col ${
                product.isActive ? 'border-white/8' : 'border-red-500/30 opacity-75'
              }`}
            >
              <div className="relative h-32 bg-[#111111]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
                <span
                  className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    !product.isActive ||
                    product.unavailableCoreIngredients.length > 0
                      ? 'bg-red-500/90 text-white'
                      : 'bg-emerald-500/90 text-black'
                  }`}
                >
                  {!product.isActive
                    ? 'مخفي'
                    : product.unavailableCoreIngredients.length > 0
                      ? `متوقف (نفاد ${product.unavailableCoreIngredients.join('، ')})`
                      : 'متوفر'}
                </span>
                <span className="absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-lg bg-black/85 text-orange-400 font-black text-xs">
                  {product.price} {currency}
                </span>
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-white truncate">
                    {product.name}
                  </h3>
                  <p className="text-xs text-zinc-400 line-clamp-1">
                    {product.description}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-white/6">
                  <button
                    type="button"
                    onClick={() => openEditProductModal(product)}
                    className="flex-1 h-9 rounded-xl bg-white/8 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-orange-400" />
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleProductActive(product)}
                    className="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-bold cursor-pointer"
                  >
                    {product.isActive ? 'إخفاء' : 'تفعيل'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(product)}
                    aria-label="حذف"
                    className="h-9 w-9 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* INGREDIENTS TAB */}
      {subTab === 'ingredients' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddIngredient}
            className="bg-[#181818] border border-white/8 rounded-2xl p-4 flex flex-wrap items-end gap-3"
          >
            <div className="flex-1 min-w-[180px] space-y-1">
              <label className="text-xs font-bold text-zinc-400">
                اسم المكون الجديد
              </label>
              <input
                type="text"
                required
                value={newIngName}
                onChange={(e) => setNewIngName(e.target.value)}
                placeholder="مثال: صوص باربيكيو أو فطر"
                className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
              />
            </div>
            <div className="w-36 space-y-1">
              <label className="text-xs font-bold text-zinc-400">
                سعر الإضافة ({currency})
              </label>
              <input
                type="number"
                min={0}
                value={newIngPrice}
                onChange={(e) => setNewIngPrice(e.target.value)}
                className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
              />
            </div>
            <label className="h-11 px-3 rounded-xl bg-[#111111] border border-white/10 inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newIngCore}
                onChange={(e) => setNewIngCore(e.target.checked)}
                className="accent-orange-500"
              />
              <span>مكوّن أساسي</span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="h-11 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              إضافة مكون
            </button>
          </form>

          <div className="bg-[#181818] border border-white/8 rounded-2xl divide-y divide-white/6">
            {ingredients.map((ing) => {
              const isEditing = editingIng?.id === ing.id;
              return (
                <div
                  key={ing.id}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <input
                        type="text"
                        value={ingEditName}
                        onChange={(e) => setIngEditName(e.target.value)}
                        className="h-10 rounded-xl bg-[#111111] border border-orange-500 px-3 text-sm text-white flex-1 min-w-[140px]"
                      />
                      <input
                        type="number"
                        min={0}
                        value={ingEditPrice}
                        onChange={(e) => setIngEditPrice(e.target.value)}
                        className="h-10 w-28 rounded-xl bg-[#111111] border border-orange-500 px-3 text-sm text-white"
                      />
                      <label className="h-10 px-2.5 rounded-xl bg-[#111111] border border-white/15 inline-flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ingEditCore}
                          onChange={(e) => setIngEditCore(e.target.checked)}
                          className="accent-orange-500"
                        />
                        <span>أساسي</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleSaveIngredient(ing.id)}
                        className="h-10 px-4 rounded-xl bg-orange-500 text-black text-xs font-bold cursor-pointer"
                      >
                        حفظ
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingIng(null)}
                        className="h-10 px-3 rounded-xl bg-white/10 text-xs text-zinc-300 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            ing.isActive ? 'bg-emerald-400' : 'bg-zinc-600'
                          }`}
                        />
                        <div>
                          <div className="text-sm font-bold text-white flex items-center gap-2">
                            <span>{ing.name}</span>
                            {ing.isCore && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 font-bold">
                                مكوّن أساسي
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-400">
                            سعر الإضافة:{' '}
                            <span className="text-orange-400 font-bold">
                              {ing.extraPrice > 0
                                ? `+${ing.extraPrice} ${currency}`
                                : 'مجاني (0 دج)'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingIng(ing);
                            setIngEditName(ing.name);
                            setIngEditPrice(String(ing.extraPrice));
                            setIngEditCore(ing.isCore);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-zinc-200 cursor-pointer"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleIngredient(ing)}
                          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-zinc-300 cursor-pointer"
                        >
                          {ing.isActive ? 'تعطيل' : 'تفعيل'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteIngredient(ing)}
                          className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PRODUCT CREATE/EDIT MODAL */}
      {isProductModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-2xl max-h-[92vh] bg-[#181818] border border-white/10 rounded-3xl flex flex-col overflow-hidden"
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-white">
                {editingProduct
                  ? `تعديل ${editingProduct.name}`
                  : 'إضافة برغر جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">
                    اسم البرغر
                  </label>
                  <input
                    type="text"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">
                    السعر ({currency})
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-300">الوصف</label>
                <textarea
                  rows={2}
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  className="w-full rounded-xl bg-[#111111] border border-white/10 p-3 text-sm text-white resize-none"
                />
              </div>

              {/* Photo uploader */}
              <div className="flex flex-wrap items-center gap-3 p-3 rounded-2xl bg-[#121212] border border-white/8">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pImage}
                  alt="معاينة"
                  className="w-16 h-16 rounded-xl object-cover border border-white/10"
                />
                <div className="flex-1 min-w-[180px] space-y-1.5">
                  <input
                    type="text"
                    value={pImage}
                    onChange={(e) => setPImage(e.target.value)}
                    dir="ltr"
                    className="w-full h-9 rounded-lg bg-[#181818] border border-white/10 px-2.5 text-xs text-zinc-300"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-bold text-orange-300 cursor-pointer">
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    <span>رفع صورة من الجهاز</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadImage(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Ingredients Assignment Matrix */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-300">
                    قواعد المكونات لهذا البرغر
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    أساسي / إضافة اختيارية / مستثنى
                  </span>
                </div>

                <div className="space-y-2">
                  {pLinks.map((link, idx) => (
                    <div
                      key={link.ingredientId}
                      className="p-2.5 rounded-xl bg-[#121212] border border-white/6 flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="text-sm font-bold text-white min-w-[110px]">
                        {link.name}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { role: 'default', label: 'أساسي' },
                            { role: 'extra', label: 'إضافة' },
                            { role: 'excluded', label: 'مستثنى' },
                          ] as { role: IngredientRole; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.role}
                            type="button"
                            onClick={() =>
                              setPLinks((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, role: opt.role } : item
                                )
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                              link.role === opt.role
                                ? opt.role === 'default'
                                  ? 'bg-emerald-500 text-black border-emerald-400'
                                  : opt.role === 'extra'
                                  ? 'bg-orange-500 text-black border-orange-400'
                                  : 'bg-zinc-700 text-white border-zinc-500'
                                : 'bg-[#1a1a1a] text-zinc-400 border-white/8'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {link.role === 'extra' && (
                        <input
                          type="number"
                          min={0}
                          placeholder="سعر مخصص"
                          value={link.customPrice}
                          onChange={(e) =>
                            setPLinks((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, customPrice: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="w-24 h-8 rounded-lg bg-[#1a1a1a] border border-white/10 px-2 text-xs text-white placeholder:text-zinc-500"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm font-bold text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pActive}
                  onChange={(e) => setPActive(e.target.checked)}
                  className="accent-orange-500 w-4 h-4"
                />
                <span>تفعيل هذا المنتج في القائمة للزبائن</span>
              </label>
            </div>

            <div className="p-4 border-t border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-white/8 text-xs font-bold text-zinc-300 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-extrabold cursor-pointer"
              >
                {busy ? 'جاري الحفظ...' : 'حفظ المنتج'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
