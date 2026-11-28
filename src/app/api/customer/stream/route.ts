import type { NextRequest } from 'next/server';
import { getCustomerSessionFromRequest } from '@/lib/auth';
import { subscribeRealtime } from '@/lib/realtime';

export async function GET(request: NextRequest) {
  const session = getCustomerSessionFromRequest(request);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: unknown) => {
        const chunk = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(chunk));
      };

      send('connected', { ok: true, timestamp: Date.now() });

      const unsubscribe = subscribeRealtime((evt) => {
        if (evt.type === 'settings:updated') {
          send('settings:updated', {
            settings: evt.settings,
            status: evt.status,
          });
          return;
        }

        // Only push order events that strictly belong to this customer's session
        if (
          session?.sessionId &&
          (evt.type === 'order:created' || evt.type === 'order:updated') &&
          evt.order.customerSessionId === session.sessionId
        ) {
          send(evt.type, {
            order: { ...evt.order, customerSessionId: undefined },
          });
        }
      });

      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: keepalive ${Date.now()}\n\n`));
        } catch {
          clearInterval(keepAlive);
          unsubscribe();
        }
      }, 20000);

      request.signal.addEventListener('abort', () => {
        clearInterval(keepAlive);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
