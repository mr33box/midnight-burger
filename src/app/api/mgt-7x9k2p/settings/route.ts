import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { logAuditEvent } from '@/lib/audit';
import { requireAdminApi } from '@/lib/auth';
import { syncBackupToCloud } from '@/lib/backup';
import { computeRestaurantStatus } from '@/lib/hours';
import {
  getRestaurantSettings,
  updateRestaurantSettings,
} from '@/lib/queries';
import { publishRealtime } from '@/lib/realtime';
import { getClientIp } from '@/lib/security';
import type { AvailabilityMode } from '@/lib/types';

export async function GET(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: false });
  if (!auth.ok) return auth.response;

  const settings = getRestaurantSettings();
  const status = computeRestaurantStatus(settings);
  return NextResponse.json(
    { settings, status },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function PATCH(request: NextRequest) {
  const auth = requireAdminApi(request, { csrf: true });
  if (!auth.ok) return auth.response;

  const body = (await request.json()) as Partial<{
    name: string;
    tagline: string;
    logoUrl: string;
    openTime: string;
    closeTime: string;
    availabilityMode: AvailabilityMode;
    tempDurationMinutes: number;
    tempUnavailableUntil: string | null;
    closedMessage: string;
    deliveryInfo: string;
    currency: string;
    soundNotifications: boolean;
  }>;

  const VALID_MODES: AvailabilityMode[] = [
    'available',
    'force_open',
    'temp_closed',
    'manual_closed',
  ];
  if (
    body.availabilityMode !== undefined &&
    !VALID_MODES.includes(body.availabilityMode)
  ) {
    return NextResponse.json(
      { error: 'وضع التوفر غير صالح' },
      { status: 400 }
    );
  }

  let resolvedTempUntil = body.tempUnavailableUntil;
  if (
    body.availabilityMode === 'temp_closed' &&
    typeof body.tempDurationMinutes === 'number' &&
    body.tempDurationMinutes > 0
  ) {
    resolvedTempUntil = new Date(
      Date.now() + Math.round(body.tempDurationMinutes) * 60 * 1000
    ).toISOString();
  } else if (
    body.availabilityMode &&
    body.availabilityMode !== 'temp_closed'
  ) {
    resolvedTempUntil = null;
  }

  const updated = updateRestaurantSettings({
    name: body.name,
    tagline: body.tagline,
    logoUrl: body.logoUrl,
    openTime: body.openTime,
    closeTime: body.closeTime,
    availabilityMode: body.availabilityMode,
    tempUnavailableUntil: resolvedTempUntil,
    closedMessage: body.closedMessage,
    deliveryInfo: body.deliveryInfo,
    currency: body.currency,
    soundNotifications: body.soundNotifications,
  });

  const status = computeRestaurantStatus(updated);

  logAuditEvent({
    eventType: 'settings_updated',
    actor: auth.session.username,
    ipAddress: getClientIp(request),
    userAgent: request.headers.get('user-agent'),
    details: { availabilityMode: updated.availabilityMode },
  });

  publishRealtime({ type: 'settings:updated', settings: updated, status });
  await syncBackupToCloud();

  return NextResponse.json({ settings: updated, status });
}
