import type { AvailabilityMode, RestaurantSettings, RestaurantStatus } from './types';

function parseMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr ?? '0', 10);
  const m = Number.parseInt(mStr ?? '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function getAlgiersNowMinutes(now: Date = new Date()): number {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Algiers',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const hour = Number.parseInt(
    parts.find((p) => p.type === 'hour')?.value ?? '0',
    10
  );
  const minute = Number.parseInt(
    parts.find((p) => p.type === 'minute')?.value ?? '0',
    10
  );
  return (hour % 24) * 60 + minute;
}

export function getAlgiersTodayDatePrefix(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Algiers',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

export function formatAlgiersTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Algiers',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function isWithinSchedule(
  openTime: string,
  closeTime: string,
  nowMinutes: number = getAlgiersNowMinutes()
): boolean {
  const openMin = parseMinutes(openTime);
  const closeMin = parseMinutes(closeTime);

  if (openMin === closeMin) {
    return true;
  }

  if (closeMin > openMin) {
    return nowMinutes >= openMin && nowMinutes < closeMin;
  }

  return nowMinutes >= openMin || nowMinutes < closeMin;
}

/**
 * Orders are accepted ONLY when ALL 3 conditions hold:
 * 1. Current Algiers time is within opening hours (e.g. 19:00 - 00:00).
 * 2. Restaurant availability mode is not manual_closed.
 * 3. No active temporary closure is running (tempUnavailableUntil > now).
 */
export function computeRestaurantStatus(
  settings: Pick<
    RestaurantSettings,
    | 'availabilityMode'
    | 'tempUnavailableUntil'
    | 'openTime'
    | 'closeTime'
    | 'closedMessage'
  >,
  now: Date = new Date()
): RestaurantStatus {
  const withinOpeningHours = isWithinSchedule(
    settings.openTime,
    settings.closeTime,
    getAlgiersNowMinutes(now)
  );

  let mode: AvailabilityMode = settings.availabilityMode;
  let tempUntil: string | null = settings.tempUnavailableUntil;
  let remainingSeconds: number | null = null;
  let reopenTimeText: string | null = null;

  if (mode === 'temp_closed') {
    const expiryMs = tempUntil ? new Date(tempUntil).getTime() : 0;
    const diffMs = expiryMs - now.getTime();
    if (!tempUntil || Number.isNaN(expiryMs) || diffMs <= 0) {
      // Timer expired -> automatically restore availability mode
      mode = 'available';
      tempUntil = null;
    } else {
      remainingSeconds = Math.ceil(diffMs / 1000);
      reopenTimeText = formatAlgiersTime(tempUntil);
    }
  } else {
    tempUntil = null;
  }

  if (mode === 'force_open') {
    return {
      isOpen: true,
      withinOpeningHours,
      mode: 'force_open',
      openTime: settings.openTime,
      closeTime: settings.closeTime,
      tempUnavailableUntil: null,
      reopenTimeText: null,
      remainingSeconds: null,
      reason: 'مفتوح يدوياً ويستقبل الطلبات الآن',
    };
  }

  if (mode === 'manual_closed') {
    return {
      isOpen: false,
      withinOpeningHours,
      mode,
      openTime: settings.openTime,
      closeTime: settings.closeTime,
      tempUnavailableUntil: null,
      reopenTimeText: null,
      remainingSeconds: null,
      reason: 'المطعم متوقف حالياً عن استقبال الطلبات، عاود طّل علينا من بعد',
    };
  }

  if (mode === 'temp_closed' && tempUntil) {
    return {
      isOpen: false,
      withinOpeningHours,
      mode,
      openTime: settings.openTime,
      closeTime: settings.closeTime,
      tempUnavailableUntil: tempUntil,
      reopenTimeText,
      remainingSeconds,
      reason: reopenTimeText
        ? `المطعم غير متاح مؤقتاً، نعاودو نفتحو على الساعة ${reopenTimeText}`
        : 'المطعم غير متاح مؤقتاً، نرجعو بعد شوية',
    };
  }

  if (!withinOpeningHours) {
    return {
      isOpen: false,
      withinOpeningHours: false,
      mode: 'available',
      openTime: settings.openTime,
      closeTime: settings.closeTime,
      tempUnavailableUntil: null,
      reopenTimeText: settings.openTime,
      remainingSeconds: null,
      reason:
        settings.closedMessage ||
        `المطعم مغلوق حالياً، نفتحو من ${settings.openTime} إلى ${settings.closeTime}`,
    };
  }

  return {
    isOpen: true,
    withinOpeningHours: true,
    mode: 'available',
    openTime: settings.openTime,
    closeTime: settings.closeTime,
    tempUnavailableUntil: null,
    reopenTimeText: null,
    remainingSeconds: null,
    reason: 'مفتوح الآن ويستقبل الطلبات',
  };
}
