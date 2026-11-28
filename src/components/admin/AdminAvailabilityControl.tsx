'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  PauseCircle,
  Power,
  PowerOff,
  Timer,
} from 'lucide-react';
import type { AvailabilityMode, RestaurantStatus } from '@/lib/types';

interface AdminAvailabilityControlProps {
  status: RestaurantStatus;
  onChangeAvailability: (payload: {
    availabilityMode: AvailabilityMode;
    tempDurationMinutes?: number;
  }) => Promise<void>;
  onTimerExpired: () => Promise<void>;
}

export function AdminAvailabilityControl({
  status,
  onChangeAvailability,
  onTimerExpired,
}: AdminAvailabilityControlProps) {
  const [busy, setBusy] = useState(false);
  const [showTempPicker, setShowTempPicker] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('45');
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (status.mode !== 'temp_closed' || !status.tempUnavailableUntil) {
      return;
    }
    const targetMs = new Date(status.tempUnavailableUntil).getTime();
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= targetMs) {
        clearInterval(timer);
        void onTimerExpired();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [status.mode, status.tempUnavailableUntil, onTimerExpired]);

  const remainingSeconds =
    status.mode === 'temp_closed' && status.tempUnavailableUntil
      ? nowMs !== null
        ? Math.max(
            0,
            Math.ceil(
              (new Date(status.tempUnavailableUntil).getTime() - nowMs) / 1000
            )
          )
        : status.remainingSeconds
      : null;

  const formatRemaining = (sec: number | null) => {
    if (!sec || sec <= 0) return '00:00';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(
        2,
        '0'
      )}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const applyMode = async (
    mode: AvailabilityMode,
    tempDurationMinutes?: number
  ) => {
    setBusy(true);
    try {
      await onChangeAvailability({
        availabilityMode: mode,
        tempDurationMinutes,
      });
      setShowTempPicker(false);
    } finally {
      setBusy(false);
    }
  };

  const presets = [
    { label: '15 دقيقة', minutes: 15 },
    { label: '30 دقيقة', minutes: 30 },
    { label: 'ساعة واحدة', minutes: 60 },
    { label: 'ساعتين', minutes: 120 },
  ];

  return (
    <section className="bg-[#171717] border border-white/10 rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-3 h-3 rounded-full shrink-0 ${
              status.isOpen
                ? 'bg-emerald-400 animate-pulse'
                : status.mode === 'temp_closed'
                ? 'bg-amber-400 animate-pulse'
                : 'bg-red-500'
            }`}
          />
          <div>
            <div className="text-sm font-extrabold text-white">
              حالة توفر المطعم:{' '}
              <span
                className={
                  status.isOpen
                    ? 'text-emerald-400'
                    : status.mode === 'temp_closed'
                    ? 'text-amber-300'
                    : 'text-red-400'
                }
              >
                {status.mode === 'force_open'
                  ? 'مفتوح يدوياً الآن (يتجاوز أوقات العمل)'
                  : status.mode === 'manual_closed'
                  ? 'مغلق يدوياً (غير متاح)'
                  : status.mode === 'temp_closed'
                  ? 'غير متاح مؤقتاً'
                  : status.withinOpeningHours
                  ? 'متاح — مفتوح حسب أوقات العمل'
                  : `تلقائي — خارج أوقات العمل (${status.openTime} - ${status.closeTime})`}
              </span>
            </div>
            {status.mode === 'temp_closed' && status.reopenTimeText && (
              <div className="text-xs text-amber-200 flex items-center gap-2 mt-0.5">
                <Timer className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  الوقت المتبقي:{' '}
                  <strong dir="ltr" className="font-mono text-amber-300">
                    {formatRemaining(remainingSeconds)}
                  </strong>{' '}
                  • يرجع للخدمة على {status.reopenTimeText}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 4 Mode Buttons */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void applyMode('available')}
            className={`h-10 px-3.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition cursor-pointer ${
              status.mode === 'available'
                ? 'bg-emerald-500 text-black border-emerald-400'
                : 'bg-[#111111] text-zinc-300 border-white/10 hover:border-emerald-500/40'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            تلقائي (حسب الأوقات)
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void applyMode('force_open')}
            className={`h-10 px-3.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition cursor-pointer ${
              status.mode === 'force_open'
                ? 'bg-orange-500 text-black border-orange-400 shadow-[0_0_16px_rgba(249,115,22,0.35)]'
                : 'bg-[#111111] text-orange-300 border-orange-500/30 hover:border-orange-400'
            }`}
          >
            <Power className="w-4 h-4" />
            فتح المتجر يدوياً
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => setShowTempPicker((v) => !v)}
            className={`h-10 px-3.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition cursor-pointer ${
              status.mode === 'temp_closed' || showTempPicker
                ? 'bg-amber-500 text-black border-amber-400'
                : 'bg-[#111111] text-zinc-300 border-white/10 hover:border-amber-500/40'
            }`}
          >
            <PauseCircle className="w-4 h-4" />
            إيقاف مؤقت
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void applyMode('manual_closed')}
            className={`h-10 px-3.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition cursor-pointer ${
              status.mode === 'manual_closed'
                ? 'bg-red-500 text-white border-red-400'
                : 'bg-[#111111] text-zinc-300 border-white/10 hover:border-red-500/40'
            }`}
          >
            <PowerOff className="w-4 h-4" />
            إغلاق يدوي
          </button>
        </div>
      </div>

      {/* Temporary Closure Duration Picker */}
      {showTempPicker && (
        <div className="pt-3 border-t border-white/8 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-amber-300 inline-flex items-center gap-1 ml-1">
            <Clock className="w-3.5 h-3.5" />
            اختر المدة:
          </span>
          {presets.map((p) => (
            <button
              key={p.minutes}
              type="button"
              disabled={busy}
              onClick={() => void applyMode('temp_closed', p.minutes)}
              className="h-9 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500 hover:text-black border border-amber-500/30 text-amber-200 text-xs font-bold transition cursor-pointer"
            >
              {p.label}
            </button>
          ))}

          <div className="flex items-center gap-1.5 mr-auto">
            <input
              type="number"
              min={1}
              max={720}
              value={customMinutes}
              onChange={(e) => setCustomMinutes(e.target.value)}
              className="w-20 h-9 rounded-xl bg-[#111111] border border-white/10 px-2.5 text-xs text-white"
              placeholder="دقائق"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const mins = Number.parseInt(customMinutes, 10);
                if (!Number.isNaN(mins) && mins > 0) {
                  void applyMode('temp_closed', mins);
                }
              }}
              className="h-9 px-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-extrabold cursor-pointer"
            >
              تطبيق (دقيقة)
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
