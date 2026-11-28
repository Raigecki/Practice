# Python CodeCraft 01: Order Tracking Page

Read [PROMPT.md](PROMPT.md) one part at a time. Implement in `solution.py`. Types are in `models.py`.
`reference.py` has a working solution (spoilers).

The concepts are the same as [code-craft/01-service-owner](../../code-craft/01-service-owner/) (fan-out, critical vs. optional dependencies, timeouts, a concurrency limit, a cache with dedupe), set in a new domain. It adds two new twists: **conditional calls** and **stale-if-error**.

## Run

```sh
cd problems/doordash-dev-console/python/01-order-tracking
../.venv/bin/pytest -q                  # all tests
../.venv/bin/pytest -q -k Part1         # one part
../.venv/bin/pytest -q -x               # stop at first failure
```

## Clarifications (decided for these tests)

- The orders call happens first, since you need `store_id` and `dasher_id`. The other three run **in parallel**.
- A skipped call (no Dasher, or delivered) gives `None` with **no** warning.
- Timeouts apply to every upstream call, including the store fetch.
- Batch: `OrderNotFoundError` → `"not_found"`, anything else → `"orders_unavailable"`.
- Cache: fresh while `now() - fetched_at < store_ttl_s`. Stale-if-error only applies when an entry exists.

## TypeScript → Python for this problem

| You did in TS | Python |
|---|---|
| `Promise.all` | `await asyncio.gather(a, b, c)` |
| `Promise.allSettled` | `await asyncio.gather(a, b, c, return_exceptions=True)`, then `isinstance(r, BaseException)` |
| `withTimeout` + `Promise.race` | `await asyncio.wait_for(coro, timeout=s)` raises `asyncio.TimeoutError` |
| worker pool | `sem = asyncio.Semaphore(n)` + `async with sem:` |
| in-flight `Map<string, Promise>` | `dict[str, asyncio.Task]` + `asyncio.create_task(...)` |
| `instanceof` | `except OrderNotFoundError:` or `isinstance(err, OrderNotFoundError)` |

More in [../CHEATSHEET.md](../CHEATSHEET.md).
