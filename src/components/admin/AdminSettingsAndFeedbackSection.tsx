'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  ImagePlus,
  KeyRound,
  MessageSquare,
  QrCode,
  RefreshCw,
  Save,
  Star,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  AvailabilityMode,
  OrderRecord,
  RestaurantSettings,
} from '@/lib/types';

export function AdminFeedbackSection({ orders }: { orders: OrderRecord[] }) {
  const [showNotes, setShowNotes] = useState(false);
  const reviewedOrders = orders.filter((o) => Boolean(o.review));
  const instructionOrders = orders.filter(
    (o) => o.notes && o.notes.trim().length > 0
  );

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
          <Star className="w-4 h-4 text-orange-400 fill-orange-400" />
          تقييمات الزبائن بعد التوصيل ({reviewedOrders.length})
        </h3>

        {reviewedOrders.length === 0 ? (
          <div className="bg-[#161616] border border-white/8 rounded-2xl p-8 text-center text-sm text-zinc-400">
            لا توجد تقييمات مرسلة بعد التوصيل حتى الآن.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {reviewedOrders.map((o) => (
              <div
                key={o.id}
                className="bg-[#161616] border border-white/8 rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      dir="ltr"
                      className="font-mono font-black text-orange-400 bg-orange-500/15 px-2.5 py-0.5 rounded-lg"
                    >
                      #{o.orderNumber}
                    </span>
                    <span className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            n <= o.review!.rating
                              ? 'text-orange-400 fill-orange-400'
                              : 'text-zinc-600'
                          }`}
                        />
                      ))}
                    </span>
                  </div>
                  <span className="text-zinc-400">
                    {new Intl.DateTimeFormat('ar-DZ', {
                      timeZone: 'Africa/Algiers',
                      dateStyle: 'short',
                      timeStyle: 'short',
                    }).format(new Date(o.review!.createdAt))}
                  </span>
                </div>

                <p className="text-sm font-semibold text-white bg-[#121212] border border-white/6 rounded-xl p-3">
                  “{o.review!.comment}”
                </p>

                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>
                    {o.customerName} — غرفة {o.roomNumber}
                  </span>
                  <span>{o.total} دج</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {instructionOrders.length > 0 && (
        <div className="bg-[#161616] border border-white/8 rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-zinc-300 hover:bg-white/[0.02] transition cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-orange-400" />
              ملاحظات التحضير (رومارك) ({instructionOrders.length})
            </span>
            {showNotes ? (
              <ChevronUp className="w-4 h-4 text-zinc-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            )}
          </button>

          {showNotes && (
            <div className="px-4 pb-4 pt-1 border-t border-white/6 grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {instructionOrders.slice(0, 12).map((o) => (
                <div
                  key={`note-${o.id}`}
                  className="bg-[#111111] border border-white/6 rounded-xl p-3 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between text-zinc-400">
                    <span dir="ltr" className="font-mono font-bold text-orange-400">
                      #{o.orderNumber}
                    </span>
                    <span>
                      {o.customerName} (غرفة {o.roomNumber})
                    </span>
                  </div>
                  <p className="text-zinc-200">{o.notes}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface AdminSettingsSectionProps {
  settings: RestaurantSettings;
  adminFetch: (path: string, init?: RequestInit) => Promise<Response>;
  onCsrfTokenUpdated: (token: string) => void;
  onSaveSettings: (
    patch: Partial<RestaurantSettings>
  ) => Promise<void>;
}

export function AdminSettingsSection({
  settings,
  adminFetch,
  onCsrfTokenUpdated,
  onSaveSettings,
}: AdminSettingsSectionProps) {
  const [name, setName] = useState(settings.name);
  const [tagline, setTagline] = useState(settings.tagline);
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl);
  const [openTime, setOpenTime] = useState(settings.openTime);
  const [closeTime, setCloseTime] = useState(settings.closeTime);
  const [availabilityMode, setAvailabilityMode] = useState<AvailabilityMode>(
    settings.availabilityMode
  );
  const [closedMessage, setClosedMessage] = useState(settings.closedMessage);
  const [deliveryInfo, setDeliveryInfo] = useState(settings.deliveryInfo);
  const [currency, setCurrency] = useState(settings.currency);
  const [soundNotifications, setSoundNotifications] = useState(
    settings.soundNotifications
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMessage, setPwMessage] = useState<string | null>(null);

  // Persistence & Cloud Backup
  const [backupStatus, setBackupStatus] = useState<{
    mode: string;
    cloudConfigured: boolean;
    label: string;
    lastSyncedAt: string | null;
    lastSyncError: string | null;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [showMoreSettings, setShowMoreSettings] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // QR Code preview
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [publicUrl, setPublicUrl] = useState<string>('');

  useEffect(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    if (!origin) return;
    let cancelled = false;
    QRCode.toDataURL(origin, {
      width: 320,
      margin: 2,
      color: { dark: '#111111', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setPublicUrl(origin);
          setQrDataUrl(dataUrl);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let active = true;
    adminFetch('/backup')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.status) {
          setBackupStatus(data.status);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [adminFetch]);

  const handleImportBackup = async (file: File) => {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const text = await file.text();
      const snapshot = JSON.parse(text) as unknown;
      const res = await adminFetch('/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'import', snapshot }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        status?: typeof backupStatus;
      };
      if (res.ok && data.ok) {
        if (data.status) setBackupStatus(data.status);
        setBackupMessage(data.message || 'تم استرجاع النسخة الاحتياطية بنجاح');
        window.setTimeout(() => window.location.reload(), 900);
      } else {
        setBackupMessage(data.error || 'ملف النسخة الاحتياطية غير صالح');
      }
    } catch {
      setBackupMessage('تعذر قراءة ملف JSON');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleCloudAction = async (action: 'sync' | 'restore_cloud') => {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const res = await adminFetch('/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        status?: typeof backupStatus;
      };
      if (data.status) setBackupStatus(data.status);
      setBackupMessage(data.message || data.error || 'تم التنفيذ');
      if (action === 'restore_cloud' && data.ok) {
        window.setTimeout(() => window.location.reload(), 900);
      }
    } finally {
      setBackupBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveSettings({
        name,
        tagline,
        logoUrl,
        openTime,
        closeTime,
        availabilityMode,
        closedMessage,
        deliveryInfo,
        currency,
        soundNotifications,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await adminFetch('/upload', { method: 'POST', body: fd });
    const data = (await res.json()) as { url?: string };
    if (res.ok && data.url) setLogoUrl(data.url);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);
    const res = await adminFetch('/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = (await res.json()) as { error?: string; csrfToken?: string };
    if (res.ok) {
      if (data.csrfToken) onCsrfTokenUpdated(data.csrfToken);
      setCurrentPassword('');
      setNewPassword('');
      setPwMessage('تم تغيير كلمة المرور وإنهاء الجلسات الأخرى بنجاح');
    } else {
      setPwMessage(data.error || 'تعذر التغيير');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Main Store Settings */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-2 bg-[#161616] border border-white/8 rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-white">إعدادات المطعم</h3>
          <label className="flex items-center gap-2 text-xs font-bold text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={soundNotifications}
              onChange={(e) => setSoundNotifications(e.target.checked)}
              className="accent-orange-500 w-4 h-4"
            />
            <Volume2 className="w-3.5 h-3.5 text-orange-400" />
            <span>تنبيه صوتي</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-zinc-400">
              اسم المطعم
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-zinc-400">العملة</label>
            <input
              type="text"
              required
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-zinc-400">وقت الفتح</label>
            <input
              type="time"
              dir="ltr"
              value={openTime}
              onChange={(e) => setOpenTime(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-zinc-400">
              وقت الغلق
            </label>
            <input
              type="time"
              dir="ltr"
              value={closeTime}
              onChange={(e) => setCloseTime(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-zinc-400">
              حالة المطعم
            </label>
            <select
              value={availabilityMode}
              onChange={(e) =>
                setAvailabilityMode(e.target.value as AvailabilityMode)
              }
              className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
            >
              <option value="available">متاح (حسب أوقات العمل)</option>
              <option value="force_open">فتح المتجر يدوياً الآن</option>
              <option value="temp_closed">غير متاح مؤقتاً</option>
              <option value="manual_closed">مغلق يدوياً</option>
            </select>
          </div>
        </div>

        {/* Collapsible Secondary Store Details */}
        <div className="border border-white/6 rounded-xl bg-[#121212] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowMoreSettings((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-zinc-300 hover:bg-white/[0.02] cursor-pointer"
          >
            <span>الشعار والرسائل ومعلومات التوصيل</span>
            {showMoreSettings ? (
              <ChevronUp className="w-4 h-4 text-zinc-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            )}
          </button>

          {showMoreSettings && (
            <div className="px-3.5 pb-3.5 pt-2 border-t border-white/6 space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400">
                  عبارة الترحيب
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400">
                  رسالة عند الغلق
                </label>
                <input
                  type="text"
                  value={closedMessage}
                  onChange={(e) => setClosedMessage(e.target.value)}
                  className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-400">
                  معلومات التوصيل
                </label>
                <input
                  type="text"
                  value={deliveryInfo}
                  onChange={(e) => setDeliveryInfo(e.target.value)}
                  className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 px-3 text-sm text-white"
                />
              </div>

              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-bold text-orange-300 cursor-pointer">
                <ImagePlus className="w-4 h-4" />
                <span>تغيير الشعار (Logo)</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleLogoUpload(f);
                  }}
                />
              </label>
            </div>
          )}
        </div>

        <div className="pt-1 flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
          </button>
          {savedNotice && (
            <span className="text-xs font-bold text-emerald-400 inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              تم الحفظ
            </span>
          )}
        </div>
      </form>

      {/* Right Column: Backup (Primary) + Collapsible QR & Security */}
      <div className="space-y-3.5">
        {/* Cloud & JSON Backup Card */}
        <div className="bg-[#161616] border border-white/8 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Cloud className="w-4 h-4 text-orange-400" />
              النسخ الاحتياطي والحفظ عند التحديث
            </h3>
            {backupStatus && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  backupStatus.cloudConfigured
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                {backupStatus.cloudConfigured ? 'محمي سحابياً' : 'تخزين مؤقت'}
              </span>
            )}
          </div>

          {backupStatus && (
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              {backupStatus.label}
              {backupStatus.lastSyncedAt && (
                <span className="block text-emerald-300/90 mt-1">
                  آخر حفظ سحابي:{' '}
                  {new Intl.DateTimeFormat('ar-DZ', {
                    timeZone: 'Africa/Algiers',
                    dateStyle: 'short',
                    timeStyle: 'short',
                  }).format(new Date(backupStatus.lastSyncedAt))}
                </span>
              )}
              {backupStatus.lastSyncError && (
                <span className="block text-red-400 mt-1">
                  خطأ المزامنة: {backupStatus.lastSyncError}
                </span>
              )}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <a
              href="/api/mgt-7x9k2p/backup?download=1"
              className="h-10 rounded-xl bg-white/8 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-orange-400" />
              تصدير نسخة
            </a>

            <label className="h-10 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 text-orange-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              استرجاع ملف
              <input
                type="file"
                accept="application/json,.json"
                disabled={backupBusy}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportBackup(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {backupStatus?.cloudConfigured &&
            backupStatus.mode !== 'disk' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => handleCloudAction('sync')}
                  className="h-9 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  مزامنة للسحابة الآن
                </button>
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => handleCloudAction('restore_cloud')}
                  className="h-9 rounded-xl bg-white/8 hover:bg-white/15 text-zinc-200 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  استرجاع من السحابة
                </button>
              </div>
            )}

          {backupMessage && (
            <p className="text-xs font-semibold text-orange-300">
              {backupMessage}
            </p>
          )}
        </div>

        {/* Collapsible QR Code */}
        <div className="bg-[#161616] border border-white/8 rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowQr((v) => !v)}
            className="w-full p-4 flex items-center justify-between text-xs font-extrabold text-white hover:bg-white/[0.02] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-orange-400" />
              رمز QR للموقع
            </span>
            {showQr ? (
              <ChevronUp className="w-4 h-4 text-zinc-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            )}
          </button>

          {showQr && (
            <div className="px-4 pb-4 pt-2 border-t border-white/6 text-center space-y-3">
              {qrDataUrl && (
                <div className="inline-block p-2.5 bg-white rounded-xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt="QR Code للزبائن"
                    className="w-36 h-36"
                  />
                </div>
              )}
              <p dir="ltr" className="text-[11px] text-zinc-400 break-all">
                {publicUrl}
              </p>
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download="midnight-burger-qr.png"
                  className="w-full h-9 rounded-xl bg-white/8 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-orange-400" />
                  تحميل QR للطباعة
                </a>
              )}
            </div>
          )}
        </div>

        {/* Collapsible Password Change */}
        <div className="bg-[#161616] border border-white/8 rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="w-full p-4 flex items-center justify-between text-xs font-extrabold text-white hover:bg-white/[0.02] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-orange-400" />
              تغيير كلمة المرور
            </span>
            {showPassword ? (
              <ChevronUp className="w-4 h-4 text-zinc-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            )}
          </button>

          {showPassword && (
            <form
              onSubmit={handleChangePassword}
              className="px-4 pb-4 pt-2 border-t border-white/6 space-y-2.5"
            >
              <input
                type="password"
                required
                placeholder="كلمة المرور الحالية"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 px-3 text-xs text-white"
              />
              <input
                type="password"
                required
                placeholder="كلمة المرور الجديدة (12+ حرف، كبير وصغير ورقم ورمز)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#111111] border border-white/10 px-3 text-xs text-white"
              />
              {pwMessage && (
                <p className="text-xs font-semibold text-orange-300">
                  {pwMessage}
                </p>
              )}
              <button
                type="submit"
                className="w-full h-9 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold cursor-pointer"
              >
                تحديث كلمة المرور
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
