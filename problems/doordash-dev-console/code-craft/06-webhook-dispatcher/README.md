# Code Craft: Webhook Dispatcher

Read [PROMPT.md](PROMPT.md) one part at a time. Implement in `solution.ts`. Types are in `types.ts`.
`reference.ts` has a working solution (spoilers).

Run: `npx vitest 06-webhook-dispatcher` (or `-t "Part 1"` to run one part).

Timer: 60 minutes. Rough pacing: Part 1 by 15 min, Part 2 by 30, Part 3 by 45.

## Clarifications (decided for these tests)

- Validation errors may be thrown synchronously or returned as a rejected promise. The tests accept both.
- Subscriptions are matched when `publish` is called. Unsubscribing later doesn't cancel deliveries already queued.
- A thrown `send` gives `lastStatus: undefined`. A `delivered` result still includes `lastStatus` (e.g. `201`).
- `retryAfterMs` is used as-is, not capped by `maxDelayMs`.
- No `sleep` after the final attempt.
- The breaker checks its state when a delivery **starts** (after it reaches the front of the endpoint's queue), not when `publish` is called.
- A `circuit_open` result doesn't change the failure count.

## What interviewers reportedly look for

- One `sendWithRetry` helper with a clear success/retryable/terminal classification.
- Part 3: a per-endpoint promise chain (`tail = tail.then(() => deliver(...))`), or a queue. Be ready to explain why the chain must never reject (a rejected tail would poison every later delivery).
- Part 4: because Part 3 already makes deliveries to one endpoint sequential, the half-open "exactly one trial" rule is free. Say this out loud.
- Talking points:
  - The idempotency map grows forever. Use a TTL or LRU, and in production a unique key in the DB.
  - Add jitter to backoff to avoid a thundering herd.
  - Use `AbortController` for per-attempt timeouts.
  - This in-memory version loses events on a crash. In production, use a durable queue (SQS or Kafka partitioned by endpoint for ordering), a DLQ after max attempts, and HMAC signatures on bodies.
