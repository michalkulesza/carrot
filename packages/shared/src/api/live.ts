import { createLiveEventHub, type LiveEvent } from "../utils/liveEventHub";
import type { ApiCore } from "./core";

/** The server heartbeats every 15 s, so silence this long means a half-open connection. */
const STREAM_IDLE_TIMEOUT_MS = 35_000;

export const createLiveEvents = ({ apiStreamFetch, reportError }: ApiCore) => {
  /**
   * Subscribes to an SSE stream, dispatching each `data:` event to onEvent, and
   * reconnects with exponential backoff whenever the stream ends. Returns an
   * unsubscribe fn.
   *
   * `onResubscribe` fires after every reconnect: events published while the
   * stream was down are gone for good, so streams that emit deltas rather than
   * full snapshots must revalidate from scratch at that point.
   */
  const subscribeStream = <TEvent>(
    path: string,
    onEvent: (event: TEvent, id?: number) => void,
    context: string,
    onResubscribe?: () => void,
    getHeaders?: () => Record<string, string>,
  ): (() => void) => {
    let stopped = false;
    let attempt = 0;
    let controller = new AbortController();
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let watchdogFired = false;

    const clearIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = null;
    };

    const resetIdleTimer = () => {
      clearIdleTimer();
      idleTimer = setTimeout(() => {
        watchdogFired = true;
        controller.abort();
      }, STREAM_IDLE_TIMEOUT_MS);
    };

    const scheduleReconnect = () => {
      if (stopped) return;
      const delay = Math.min(30_000, 1_000 * 2 ** attempt++);
      reconnectTimer = setTimeout(connect, delay);
    };

    function connect(): void {
      if (stopped) return;
      controller = new AbortController();
      watchdogFired = false;
      resetIdleTimer();
      apiStreamFetch(path, controller.signal, getHeaders?.())
        .then(async (res) => {
          // The session is gone; onUnauthorized has already fired and retrying
          // would just spin against a login wall.
          if (res.status === 401) {
            stopped = true;
            return;
          }
          if (!res.ok || !res.body) return;

          const isReconnect = attempt > 0;
          attempt = 0;
          if (isReconnect) onResubscribe?.();

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (!stopped) {
            const { done, value } = await reader.read();
            if (done) break;
            resetIdleTimer();
            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split("\n\n");
            buffer = chunks.pop() ?? "";
            for (const chunk of chunks) {
              const data = chunk.match(/^data: (.+)$/m)?.[1];
              if (!data) continue;
              const rawId = chunk.match(/^id: (.+)$/m)?.[1];
              try {
                onEvent(JSON.parse(data) as TEvent, rawId ? Number(rawId) : undefined);
              } catch {
                /* ignore malformed events */
              }
            }
          }
        })
        .catch((err: unknown) => {
          if (stopped || watchdogFired) return;
          reportError?.(err, context);
        })
        .finally(() => {
          clearIdleTimer();
          scheduleReconnect();
        });
    }

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearIdleTimer();
      controller.abort();
    };
  };

  const getLiveEventsHeaders = (lastEventId: number | undefined): Record<string, string> =>
    lastEventId ? { "Last-Event-ID": String(lastEventId) } : {};

  const liveEvents = createLiveEventHub({
    open: (handlers, getLastEventId) =>
      subscribeStream<LiveEvent>(
        "/api/events",
        handlers.onEvent,
        "subscribeLiveEvents",
        handlers.onResubscribe,
        () => getLiveEventsHeaders(getLastEventId()),
      ),
  });

  return liveEvents;
};

export type LiveEvents = ReturnType<typeof createLiveEvents>;
