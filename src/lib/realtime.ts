import type {
  Ingredient,
  OrderRecord,
  Product,
  RestaurantSettings,
  RestaurantStatus,
} from './types';

export type RealtimeEvent =
  | { type: 'order:created'; order: OrderRecord }
  | {
      type: 'order:updated';
      order: OrderRecord;
      cancelledByCustomer?: boolean;
    }
  | {
      type: 'settings:updated';
      settings: RestaurantSettings;
      status: RestaurantStatus;
    }
  | {
      type: 'menu:updated';
      products: Product[];
      ingredients: Ingredient[];
    };

type Listener = (event: RealtimeEvent) => void;

declare global {
  var __midnightBurgerRealtimeListeners: Set<Listener> | undefined;
}

function getListeners(): Set<Listener> {
  if (!globalThis.__midnightBurgerRealtimeListeners) {
    globalThis.__midnightBurgerRealtimeListeners = new Set<Listener>();
  }
  return globalThis.__midnightBurgerRealtimeListeners;
}

export function subscribeRealtime(listener: Listener): () => void {
  const listeners = getListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function publishRealtime(event: RealtimeEvent): void {
  const listeners = getListeners();
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Ignore individual broken stream subscribers
    }
  }

  // Trigger non-blocking cloud backup on any persisted state event
  import('./backup')
    .then((m) => m.scheduleCloudBackup())
    .catch(() => {});
}
