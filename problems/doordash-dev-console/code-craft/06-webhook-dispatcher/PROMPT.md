# Webhook Dispatcher

_Format: 60 minutes, Code Craft (Node + TypeScript). Parts are revealed one at a time. Don't read ahead._

Developer Console lets partners (restaurants, POS vendors, logistics apps) register webhook URLs. When something happens on the platform (an order is created, a Dasher is assigned), we POST the event to every partner that subscribed to that event type.

You're building the in-process dispatcher. The HTTP call is injected as `send(url, body)`, so you never touch the network.

---

## Part 1: Fan-out

```ts
const d = new WebhookDispatcher({ send });
d.subscribe("toast-pos", "https://toast.example/hook", ["order.created", "order.cancelled"]);
d.subscribe("audit", "https://audit.example/hook", ["*"]);
await d.publish({ id: "evt_1", type: "order.created", payload: { orderId: "o1" } });
// => [{ endpointId: "audit", status: "delivered", attempts: 1, lastStatus: 200 },
//     { endpointId: "toast-pos", status: "delivered", attempts: 1, lastStatus: 200 }]
```

Implement `subscribe`, `unsubscribe`, and `publish`.

- `publish` sends `{ eventId, type, payload }` to every endpoint subscribed to `event.type`. `"*"` matches every type.
- Deliver to all matching endpoints **concurrently**.
- A 2xx response means `delivered`. Anything else, or a rejected `send`, means `failed`.
- `lastStatus` is the HTTP status code `send` returned (e.g. `200`, `503`). Leave it out when `send` rejected, since there's no response.
- Return one `DeliveryResult` per endpoint, sorted by `endpointId`.
- **Idempotent publish:** publishing an event id that was already published (finished or still in flight) sends nothing new and resolves to the same results.
- Errors:
  - `subscribe` with an id that already exists → `DuplicateEndpointError`
  - `subscribe` with an empty id, empty url, or no event types → `ValidationError`
  - `unsubscribe` of an unknown id → `UnknownEndpointError`
  - `publish` of an event with an empty `id` or `type` → `ValidationError`

---

## Part 2: Retries

Partners' servers are flaky. Add retries using `options.retry`.

- **Retryable:** `send` rejects, status `5xx`, or status `429`.
- **Terminal:** any other non-2xx (a `400` won't get better by retrying).
- Make at most `maxAttempts` attempts. Before attempt `n + 1`, wait `min(baseDelayMs * 2^(n-1), maxDelayMs)` using the injected `sleep`.
- If a `429` includes `retryAfterMs`, wait exactly that instead.
- `attempts` counts every `send` call. `lastStatus` is from the last attempt.
- One endpoint retrying must not delay the results of the others (they're still concurrent).

---

## Part 3: Ordering

A partner got `order.cancelled` before `order.created` and their system broke.

- Events to the **same endpoint** must be delivered one at a time, in the order `publish` was called. Delivery of the next event starts only after the previous one is finished, including all its retries.
- Different endpoints are independent. A slow partner must not hold up anyone else.
- A failed delivery doesn't block the queue. The next event still goes out.
- `publish` callers may not `await` between calls. Each returned promise resolves once that event's deliveries are done.

---

## Part 4: Circuit breaker

One partner's server is down for an hour, and we keep hammering it with retries. Add a per-endpoint circuit breaker using `options.breaker`.

- Count **consecutive failed deliveries** per endpoint. A delivery that needed retries but ended as `delivered` is a success. One delivery that failed after 3 attempts counts as one failure.
- When the count reaches `failureThreshold`, the circuit **opens**. While open, deliveries to that endpoint return `{ status: "circuit_open", attempts: 0 }` without calling `send`.
- Once `cooldownMs` has passed since it opened, the circuit is **half open**. The next delivery is a trial that makes exactly **one** attempt, with no retries.
  - Trial succeeds → circuit **closed**, count reset.
  - Trial fails → circuit opens again, and the cooldown restarts from now.
- Any successful delivery resets the count.
- Implement `circuitState(endpointId)`, which returns `"closed" | "open" | "half_open"` (`"closed"` for unknown ids). Use the injected `now()`.
