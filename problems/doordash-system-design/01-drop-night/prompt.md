# Drop Night — Payments Under a Traffic Spike

**DoorDash "Drop Night"**: A celebrity chef partners with DoorDash for a one-time, 15-minute event.

- At **7:00 PM ET**, **50,000** limited-edition meal kits go on sale nationally.
- **$40** each, **max 2 per customer**.
- Marketing expects **~2M users** in the app at 7:00 PM, and most of them hit "Buy" in the **first 60 seconds**.
- Payments go through a **third-party processor** (think Stripe):
  - Limited to **1,000 req/sec** for our account
  - Sometimes **times out** or returns **5xx** errors

**Design the purchase flow, from tapping "Buy" to a confirmed order.**

## Time plan (~60 min)

| Time     | Phase                                             |
|----------|---------------------------------------------------|
| 0–5      | Clarifying questions + functional/non-functional requirements |
| 5–10     | Back-of-envelope (QPS, storage)                   |
| 10–15    | Core entities + API                               |
| 15–35    | High-level design                                 |
| 35–55    | Deep dives (interviewer pushes here)              |
| 55–60    | Wrap-up / tradeoffs                               |

## Topics the real round is known to probe

Idempotency keys, avoiding double charges, retries with exponential backoff, dead-letter queues, a queue to absorb spikes, QPS math, API + data model, SQL vs NoSQL.
