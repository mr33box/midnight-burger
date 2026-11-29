'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
  const [expanded, setExpanded] = useState(false);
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
    { label: '15 د', minutes: 15 },
    { label: '30 د', minutes: 30 },
    { label: '1 س', minutes: 60 },
    { label: '2 س', minutes: 120 },
  ];

  const statusText =
    status.mode === 'force_open'
      ? 'مفتوح يدوياً'
      : status.mode === 'manual_closed'
      ? 'مغلق يدوياً'
      : status.mode === 'temp_closed'
      ? 'إيقاف مؤقت'
      : status.withinOpeningHours
      ? 'تلقائي • مفتوح الآن'
      : `تلقائي • مغلق (${status.openTime}–${status.closeTime})`;

  return (
    <section className="bg-[#161616] border border-white/8 rounded-2xl px-4 py-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              status.isOpen
                ? 'bg-emerald-400 animate-pulse'
                : status.mode === 'temp_closed'
                ? 'bg-amber-400 animate-pulse'
                : 'bg-red-500'
            }`}
          />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-zinc-200 truncate">
              <span className="text-zinc-400 font-medium">حالة المتجر: </span>
              <span
                className={
                  status.isOpen
                    ? 'text-emerald-400'
                    : status.mode === 'temp_closed'
                    ? 'text-amber-300'
                    : 'text-red-400'
                }
              >
                {statusText}
              </span>
            </div>
            {status.mode === 'temp_closed' && status.reopenTimeText && (
              <div className="text-[11px] text-amber-300/90 flex items-center gap-1.5 mt-0.5">
                <Timer className="w-3 h-3" />
                <span dir="ltr" className="font-mono font-bold">
                  {formatRemaining(remainingSeconds)}
                </span>
                <span>• يعود {status.reopenTimeText}</span>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/8 text-xs font-bold text-zinc-200 inline-flex items-center gap-1.5 transition cursor-pointer"
        >
          <span>تغيير الوضع</span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="pt-2.5 border-t border-white/6 space-y-2.5">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void applyMode('available')}
              className={`h-9 px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                status.mode === 'available'
                  ? 'bg-emerald-500 text-black border-emerald-400'
                  : 'bg-[#111111] text-zinc-300 border-white/8 hover:border-emerald-500/40'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              تلقائي (حسب الأوقات)
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void applyMode('force_open')}
              className={`h-9 px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                status.mode === 'force_open'
                  ? 'bg-orange-500 text-black border-orange-400'
                  : 'bg-[#111111] text-orange-300 border-orange-500/25 hover:border-orange-400'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              فتح المتجر يدوياً
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => setShowTempPicker((v) => !v)}
              className={`h-9 px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                status.mode === 'temp_closed' || showTempPicker
                  ? 'bg-amber-500 text-black border-amber-400'
                  : 'bg-[#111111] text-zinc-300 border-white/8 hover:border-amber-500/40'
              }`}
            >
              <PauseCircle className="w-3.5 h-3.5" />
              إيقاف مؤقت
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void applyMode('manual_closed')}
              className={`h-9 px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                status.mode === 'manual_closed'
                  ? 'bg-red-500 text-white border-red-400'
                  : 'bg-[#111111] text-zinc-300 border-white/8 hover:border-red-500/40'
              }`}
            >
              <PowerOff className="w-3.5 h-3.5" />
              إغلاق يدوي
            </button>
          </div>

          {showTempPicker && (
            <div className="pt-2 border-t border-white/6 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-amber-300 inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                المدة:
              </span>
              {presets.map((p) => (
                <button
                  key={p.minutes}
                  type="button"
                  disabled={busy}
                  onClick={() => void applyMode('temp_closed', p.minutes)}
                  className="h-8 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500 hover:text-black border border-amber-500/25 text-amber-200 text-xs font-bold transition cursor-pointer"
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
                  className="w-16 h-8 rounded-lg bg-[#111111] border border-white/10 px-2 text-xs text-white"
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
                  className="h-8 px-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold cursor-pointer"
                >
                  تطبيق
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
