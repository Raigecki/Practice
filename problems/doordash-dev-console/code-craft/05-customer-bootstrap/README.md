# Code Craft: Customer Bootstrap API

Implement `bootstrapCustomer` in `solution.ts`. `reference.ts` has a working solution (spoilers).

Run: `npx vitest 05-customer-bootstrap`

## Problem

Implement a customer-bootstrap endpoint that calls three other services.

First resolve an email address through `USER` to get a customer id. After that succeeds, resolve
`PAYMENT` and `ADDRESS` independently (in a real system these run at the same time).

`responses` lists the replies as rows `[service, attempt, latencyMs, statusCode, value]`.
A missing row means that attempt timed out. For each service, check attempts `1..maxAttempts`:

- **Success**: latency `<= timeoutMs` and status `200`. Return its value.
- **Retryable**: latency `> timeoutMs`, a missing row, or status `500`–`599`.
- **Terminal**: any other status. Stop trying that service.

If `USER` does not succeed, return `["", "", ""]`. Otherwise return `[customerId, defaultCard, address]`.
A failed `PAYMENT` gives `"UNKNOWN_CARD"`; a failed `ADDRESS` gives `"UNKNOWN_ADDRESS"`.
One downstream lookup can succeed even when the other fails.

```ts
bootstrapCustomer(email: string, timeoutMs: number, maxAttempts: number, responses: string[][]): string[]
```

### Example

```
email = "alex@example.com", timeoutMs = 100, maxAttempts = 2
responses = [
  ["USER","1","20","200","c42"],
  ["PAYMENT","1","150","200","card-old"],   // too slow -> retry
  ["PAYMENT","2","40","200","card-7"],
  ["ADDRESS","1","30","503",""],            // 5xx -> retry
  ["ADDRESS","2","25","200","12 Main St"],
]
=> ["c42", "card-7", "12 Main St"]
```

### Constraints

- `1 <= timeoutMs <= 60000`, `1 <= maxAttempts <= 10`, `0 <= responses.length <= 30`
- At most one row per (service, attempt). Attempt numbers are in `[1, maxAttempts]`.
- Every field is a string, including the numbers.

## Clarifications (decided for these tests)

- A timeout wins over the status: a slow `404` is retryable, not terminal.
- `latency == timeoutMs` counts as on time.
- Rows can come in any order.
- `email` isn't used to pick rows. It's there because the real endpoint would send it to USER.

## What interviewers reportedly look for

- Build a lookup first (`service -> attempt -> row`) instead of scanning the array for every attempt.
- One reusable `callWithRetry(service)` helper with a clear success/retry/terminal classification, not three copies of the loop.
- Talking points: in real code, `PAYMENT` and `ADDRESS` go in `Promise.all` (or `Promise.allSettled`) after
  `USER` resolves. Discuss backoff with jitter between retries, a per-call timeout (`AbortController`),
  and why 4xx shouldn't be retried.
