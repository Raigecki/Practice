// SPOILERS: reference solution.
import {
  CircuitState,
  DeliveryResult,
  DispatcherOptions,
  DuplicateEndpointError,
  RetryOptions,
  SendResult,
  Sender,
  UnknownEndpointError,
  ValidationError,
  WebhookEvent,
} from "./types";

interface Subscription {
  endpointId: string;
  url: string;
  eventTypes: Set<string>;
}

interface Breaker {
  consecutiveFailures: number;
  openedAt: number | null;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class WebhookDispatcher {
  private readonly send: Sender;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly retry: RetryOptions;
  private readonly breakerOptions: DispatcherOptions["breaker"];

  private readonly subscriptions = new Map<string, Subscription>();
  /** eventId -> results promise (Part 1 idempotency). */
  private readonly published = new Map<string, Promise<DeliveryResult[]>>();
  /** endpointId -> promise for the last queued delivery (Part 3 ordering). Never rejects. */
  private readonly tails = new Map<string, Promise<unknown>>();
  private readonly breakers = new Map<string, Breaker>();

  constructor(options: DispatcherOptions) {
    this.send = options.send;
    this.sleep = options.sleep ?? realSleep;
    this.now = options.now ?? Date.now;
    this.retry = options.retry ?? { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 };
    this.breakerOptions = options.breaker;
  }

  subscribe(endpointId: string, url: string, eventTypes: string[]): void {
    if (!endpointId || !url || eventTypes.length === 0) {
      throw new ValidationError("endpointId, url and at least one event type are required");
    }
    if (this.subscriptions.has(endpointId)) throw new DuplicateEndpointError(endpointId);
    this.subscriptions.set(endpointId, { endpointId, url, eventTypes: new Set(eventTypes) });
  }

  unsubscribe(endpointId: string): void {
    if (!this.subscriptions.delete(endpointId)) throw new UnknownEndpointError(endpointId);
  }

  publish(event: WebhookEvent): Promise<DeliveryResult[]> {
    if (!event.id || !event.type) throw new ValidationError("event id and type are required");

    const existing = this.published.get(event.id);
    if (existing) return existing;

    const targets = [...this.subscriptions.values()]
      .filter((s) => s.eventTypes.has(event.type) || s.eventTypes.has("*"))
      .sort((a, b) => (a.endpointId < b.endpointId ? -1 : a.endpointId > b.endpointId ? 1 : 0));

    const results = Promise.all(targets.map((sub) => this.enqueue(sub, event)));
    this.published.set(event.id, results);
    return results;
  }

  circuitState(endpointId: string): CircuitState {
    const breaker = this.breakers.get(endpointId);
    return breaker ? this.stateOf(breaker) : "closed";
  }

  // ---- Part 3: per-endpoint FIFO via promise chain ----

  private enqueue(sub: Subscription, event: WebhookEvent): Promise<DeliveryResult> {
    const tail = this.tails.get(sub.endpointId) ?? Promise.resolve();
    const delivery = tail.then(() => this.deliver(sub, event));
    // deliver() never rejects, but guard anyway so one bug can't poison the queue.
    this.tails.set(sub.endpointId, delivery.catch(() => undefined));
    return delivery;
  }

  // ---- Part 4: breaker around the retrying send ----

  private async deliver(sub: Subscription, event: WebhookEvent): Promise<DeliveryResult> {
    const breaker = this.breakerFor(sub.endpointId);
    const state = this.stateOf(breaker);
    if (state === "open") return { endpointId: sub.endpointId, status: "circuit_open", attempts: 0 };

    const maxAttempts = state === "half_open" ? 1 : this.retry.maxAttempts;
    const result = await this.sendWithRetry(sub, event, maxAttempts);
    this.recordOutcome(breaker, result.status === "delivered");
    return result;
  }

  private breakerFor(endpointId: string): Breaker {
    let breaker = this.breakers.get(endpointId);
    if (!breaker) {
      breaker = { consecutiveFailures: 0, openedAt: null };
      this.breakers.set(endpointId, breaker);
    }
    return breaker;
  }

  private stateOf(breaker: Breaker): CircuitState {
    if (breaker.openedAt === null || !this.breakerOptions) return "closed";
    return this.now() - breaker.openedAt >= this.breakerOptions.cooldownMs ? "half_open" : "open";
  }

  private recordOutcome(breaker: Breaker, succeeded: boolean): void {
    if (succeeded) {
      breaker.consecutiveFailures = 0;
      breaker.openedAt = null;
      return;
    }
    breaker.consecutiveFailures++;
    // A failed half-open trial also lands here: its count is already >= threshold, so it reopens.
    if (this.breakerOptions && breaker.consecutiveFailures >= this.breakerOptions.failureThreshold) {
      breaker.openedAt = this.now();
    }
  }

  // ---- Part 2: retries ----

  private async sendWithRetry(
    sub: Subscription,
    event: WebhookEvent,
    maxAttempts: number,
  ): Promise<DeliveryResult> {
    const body = { eventId: event.id, type: event.type, payload: event.payload };

    for (let attempt = 1; ; attempt++) {
      let response: SendResult | undefined;
      try {
        response = await this.send(sub.url, body);
      } catch {
        response = undefined; // network error: retryable
      }

      const base = { endpointId: sub.endpointId, attempts: attempt, lastStatus: response?.status };
      if (response && response.status >= 200 && response.status < 300) {
        return { ...base, status: "delivered" };
      }

      const retryable = !response || response.status >= 500 || response.status === 429;
      if (!retryable || attempt >= maxAttempts) return { ...base, status: "failed" };

      await this.sleep(response?.retryAfterMs ?? this.backoff(attempt));
    }
  }

  private backoff(attempt: number): number {
    const { baseDelayMs, maxDelayMs } = this.retry;
    return Math.min(baseDelayMs * 2 ** (attempt - 1), maxDelayMs);
  }
}
