export interface WebhookEvent {
  id: string;
  /** e.g. "order.created", "dasher.assigned" */
  type: string;
  payload: unknown;
}

/** What gets POSTed to the partner's URL. */
export interface WebhookBody {
  eventId: string;
  type: string;
  payload: unknown;
}

export interface SendResult {
  /** HTTP status code from the partner. */
  status: number;
  /** Only sent with 429s (Part 2). If present, wait exactly this long before the next attempt. */
  retryAfterMs?: number;
}

/** Makes the HTTP call. Rejects on network errors (connection reset, DNS, etc.). */
export type Sender = (url: string, body: WebhookBody) => Promise<SendResult>;

export interface RetryOptions {
  /** Total attempts including the first. */
  maxAttempts: number;
  /** Wait before attempt n+1 = min(baseDelayMs * 2^(n-1), maxDelayMs). */
  baseDelayMs: number;
  maxDelayMs: number;
}

export interface BreakerOptions {
  /** Consecutive failed deliveries that open the circuit. */
  failureThreshold: number;
  /** How long the circuit stays open before allowing one trial delivery. */
  cooldownMs: number;
}

export interface DispatcherOptions {
  send: Sender;
  /** Part 2. Default: { maxAttempts: 1 } (no retries). */
  retry?: RetryOptions;
  /** Part 4. Default: no circuit breaker. */
  breaker?: BreakerOptions;
  /** Injected for tests. Default: setTimeout-based sleep. */
  sleep?: (ms: number) => Promise<void>;
  /** Injected for tests. Default: Date.now. */
  now?: () => number;
}

export type DeliveryStatus = "delivered" | "failed" | "circuit_open";

export interface DeliveryResult {
  endpointId: string;
  status: DeliveryStatus;
  /** Number of times send() was called for this delivery. 0 when circuit_open. */
  attempts: number;
  /** Status code of the last response. Absent if the last attempt threw, or nothing was sent. */
  lastStatus?: number;
}

export type CircuitState = "closed" | "open" | "half_open";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class DuplicateEndpointError extends Error {
  constructor(public endpointId: string) {
    super(`Endpoint already subscribed: ${endpointId}`);
    this.name = "DuplicateEndpointError";
  }
}

export class UnknownEndpointError extends Error {
  constructor(public endpointId: string) {
    super(`Unknown endpoint: ${endpointId}`);
    this.name = "UnknownEndpointError";
  }
}
