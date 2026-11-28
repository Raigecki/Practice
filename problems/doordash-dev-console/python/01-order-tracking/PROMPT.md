# Order Tracking Page

_Format: 50 minutes, CodeCraft, Python. Parts are revealed one at a time. Don't read ahead._

---

## Part 1

When a customer opens an order in the DoorDash app, the tracking page shows the order status, the store, where the Dasher is, and the ETA. Build the backend method that assembles that page.

You get four async clients (types in `models.py`):

```python
await orders.get_order(order_id)      # → Order | None   (None = no such order)
await stores.get_store(store_id)      # → Store(id, name, phone)
await dashers.get_location(dasher_id) # → Location(lat, lng)
await eta.get_eta(order_id)           # → int (minutes)
```

The tests' fake data:

| Order | Store | Dasher | Status |
|---|---|---|---|
| `o1` | `s1` Burger Barn | `d1` | `picked_up` |
| `o2` | `s1` Burger Barn | none yet (`None`) | `placed` |
| `o3` | `s2` Taco Town | `d2` | `delivered` |

**Write `get_tracking(order_id)`**, returning a `TrackingView`:

```python
await service.get_tracking("o1")
# TrackingView(order_id="o1", status="picked_up",
#              store=Store("s1", "Burger Barn", "555-0101"),
#              dasher_location=Location(37.77, -122.42),
#              eta_minutes=12, warnings=[])
```

- Unknown order → raise `OrderNotFoundError`.
- If no Dasher is assigned yet, don't call the location service. `dasher_location` is `None`.
- If the order is delivered, don't call the ETA service. `eta_minutes` is `None`.
- The page feels slow. Don't wait on calls one at a time when you don't have to.

---

## Part 2

The location and ETA services are flaky during dinner rush. Sometimes they error, and sometimes they hang.

**Make `get_tracking` resilient:**

- Each upstream call gets a timeout (`timeout_s`, default 0.2 seconds).
- If the store, location or ETA call fails or times out, return the page anyway, with that field set to `None`, and add a warning: `"store_unavailable"`, `"location_unavailable"`, `"eta_unavailable"`. Keep warnings in that order.
- If the orders service fails, we can't show anything, so let the error propagate. A timeout there raises `UpstreamTimeoutError` with `upstream="orders"`.

---

## Part 3

The support team's dashboard shows tracking for every order a customer is asking about, sometimes 100 at once.

**Write `get_trackings(order_ids)`:**

- One `TrackingResult` per input, **in input order**.
- A bad order doesn't fail the batch: `TrackingResult(order_id, ok=False, error="not_found" | "orders_unavailable")`.
- At most `max_concurrency` (default 5) orders processed at once.

---

## Part 4

The stores service team says we're hammering them. Every tracking page refresh fetches the same store again.

**Add a store cache:**

- A fetched store is cached for `store_ttl_s` (default 300 seconds). Use the injected `now()`.
- Failed fetches are not cached.
- Concurrent lookups for the same store share **one** request.
- **New:** if the cache entry has expired and the refresh **fails**, serve the expired copy anyway, with the warning `"store_stale"` instead of `"store_unavailable"`. A store's name and phone rarely change, so an old answer beats no answer.

---

## Discussion

- Part 4's "serve stale on error": where is it a good idea, and where is it dangerous? (Store phone: fine. Dasher location or a price: not fine.)
- Your timeout stops waiting. Does it stop the work? (`asyncio.wait_for` actually **cancels** the coroutine, unlike JS `Promise.race`.) What does that mean for the shared in-flight store task if one caller's wait is cancelled? (`asyncio.shield`)
- The ETA service is down for 10 minutes. Every page load still waits the full timeout before giving up. How would you fail fast? (**circuit breaker**: closed → open → half-open)
- You add retries to the location call. Why add **jitter** to the backoff?
- This runs on 30 pods. Where does the store cache live: in-process, Redis, or both? What changes for the in-flight dedupe?
