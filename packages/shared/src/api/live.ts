import { createLiveEventHub, type LiveEvent } from "../utils/liveEventHub";
import type { ApiCore } from "./core";

/** The server heartbeats every 15 s, so silence this long means a half-open connection. */
const STREAM_IDLE_TIMEOUT_MS = 35_000;

const reportHandlerFailure = (
  reportError: StreamSubscriberDeps["reportError"],
  error: unknown,
  context: string,
) => {
  if (reportError) reportError(error, context);
  else console.error(`[${context}]`, error);
};

type StreamFetch = ApiCore["apiStreamFetch"];

export interface StreamSubscriberDeps {
  apiStreamFetch: StreamFetch;
  reportError?: (error: unknown, context: string) => void;
}

interface SubscribeStreamOptions<TEvent> {
  path: string;
  onEvent: (event: TEvent, id?: number) => void;
  context: string;
  onResubscribe?: () => void;
  /** The server permanently refused the stream (403/404): no more retries until a new subscription. */
  onTerminated?: () => void;
  getHeaders?: () => Record<string, string>;
}

type ParsedFrame<TEvent> =
  | { kind: "heartbeat" }
  | { kind: "malformed" }
  | { kind: "event"; event: TEvent; id: number | undefined };

const parseFrame = <TEvent>(chunk: string): ParsedFrame<TEvent> => {
  const data = chunk.match(/^data: (.+)$/m)?.[1];
  if (!data) return chunk.trim() === "" ? { kind: "malformed" } : { kind: "heartbeat" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return { kind: "malformed" };
  }
  if (typeof parsed !== "object" || parsed === null) return { kind: "malformed" };
  const rawId = chunk.match(/^id: (.+)$/m)?.[1];
  const id = rawId ? Number(rawId) : undefined;
  return { kind: "event", event: parsed as TEvent, id: Number.isFinite(id) ? id : undefined };
};

export const createStreamSubscriber = ({ apiStreamFetch, reportError }: StreamSubscriberDeps) => {
  const reportFailure = (error: unknown, context: string) => reportHandlerFailure(reportError, error, context);

  /**
   * Subscribes to an SSE stream, dispatching each `data:` event to onEvent, and
   * reconnects with exponential backoff whenever the stream ends. Returns an
   * unsubscribe fn.
   *
   * The backoff only resets once the server has sent a valid frame (event or
   * heartbeat), so a stream that opens and immediately dies keeps backing off.
   *
   * `onResubscribe` fires on the first valid frame after a reconnect: events
   * published while the stream was down are gone for good, so streams that emit
   * deltas rather than full snapshots must revalidate from scratch at that point.
   */
  return <TEvent>({
    path,
    onEvent,
    context,
    onResubscribe,
    onTerminated,
    getHeaders,
  }: SubscribeStreamOptions<TEvent>): (() => void) => {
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

    const terminate = () => {
      stopped = true;
      onTerminated?.();
    };

    function connect(): void {
      if (stopped) return;
      reconnectTimer = null;
      controller = new AbortController();
      watchdogFired = false;
      resetIdleTimer();
      const needsResubscribe = attempt > 0;
      let sawFrame = false;
      apiStreamFetch(path, controller.signal, getHeaders?.())
        .then(async (res) => {
          // The session is gone; onUnauthorized has already fired and retrying
          // would just spin against a login wall.
          if (res.status === 401) {
            stopped = true;
            return;
          }
          // Forbidden / not found never fix themselves; a 409 (no active household) can.
          if (res.status === 403 || res.status === 404) {
            terminate();
            return;
          }
          if (!res.ok || !res.body) return;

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
              if (chunk === "") continue;
              const frame = parseFrame<TEvent>(chunk);
              if (frame.kind === "malformed") {
                continue;
              }
              if (!sawFrame) {
                sawFrame = true;
                attempt = 0;
                if (needsResubscribe) runHandler(() => onResubscribe?.());
              }
              if (frame.kind === "event") runHandler(() => onEvent(frame.event, frame.id));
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

    // A throwing listener is a bug in the app, not a bad frame: report it and keep the stream alive.
    const runHandler = (handler: () => void) => {
      try {
        handler();
      } catch (error) {
        reportFailure(error, `${context}:handler`);
      }
    };

    // Skip the remaining backoff when the network or the tab comes back.
    const reconnectNow = () => {
      if (stopped || !reconnectTimer) return;
      clearTimeout(reconnectTimer);
      connect();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") reconnectNow();
    };
    const hasWindow = typeof window !== "undefined" && typeof window.addEventListener === "function";
    const hasDocument = typeof document !== "undefined" && typeof document.addEventListener === "function";
    if (hasWindow) window.addEventListener("online", reconnectNow);
    if (hasDocument) document.addEventListener("visibilitychange", onVisibilityChange);

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearIdleTimer();
      controller.abort();
      if (hasWindow) window.removeEventListener("online", reconnectNow);
      if (hasDocument) document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  };
};

export const createLiveEvents = ({ apiStreamFetch, reportError }: ApiCore) => {
  const subscribeStream = createStreamSubscriber({ apiStreamFetch, reportError });

  const getLiveEventsHeaders = (lastEventId: number | undefined): Record<string, string> =>
    lastEventId ? { "Last-Event-ID": String(lastEventId) } : {};

  return createLiveEventHub(
    {
      open: (handlers, getLastEventId) =>
        subscribeStream<LiveEvent>({
          path: "/api/events",
          onEvent: handlers.onEvent,
          context: "subscribeLiveEvents",
          onResubscribe: handlers.onResubscribe,
          onTerminated: handlers.onTerminated,
          getHeaders: () => getLiveEventsHeaders(getLastEventId()),
        }),
    },
    { onListenerError: (error) => reportHandlerFailure(reportError, error, "subscribeLiveEvents:listener") },
  );
};

export type LiveEvents = ReturnType<typeof createLiveEvents>;
