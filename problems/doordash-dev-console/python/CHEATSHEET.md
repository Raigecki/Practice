# Python for CodeCraft: TypeScript → Python cheat sheet

Only what this round needs. Python 3.11+ assumed (3.13 installed here).

## Basics

| TypeScript | Python |
|---|---|
| `const x = 1` / `let x = 1` | `x = 1` (no const; use `UPPER_CASE` for constants) |
| `null` / `undefined` | `None` |
| `x === null` | `x is None` (never `== None`) |
| `a && b`, `a \|\| b`, `!a` | `a and b`, `a or b`, `not a` |
| `x ?? 5` | `x if x is not None else 5` (`x or 5` also treats `0`/`""` as missing) |
| `cond ? a : b` | `a if cond else b` |
| `` `hi ${name}` `` | `f"hi {name}"` |
| `i++` | `i += 1` |
| `Math.floor(a / b)` | `a // b` |
| `arr.length` | `len(arr)` |
| `for (const x of arr)` | `for x in arr:` |
| `arr.forEach((x, i) => …)` | `for i, x in enumerate(arr):` |
| `for (let i = 0; i < n; i++)` | `for i in range(n):` |
| `throw new Error("x")` | `raise ValueError("x")` |
| `try {} catch (e) {} finally {}` | `try: … except Exception as e: … finally: …` |
| `// comment` | `# comment` |

**Truthiness:** `0`, `""`, `[]`, `{}` and `None` are all falsy. Use `is None` when `0` is a valid value.

## Lists (arrays)

```python
xs = [3, 1, 2]
xs.append(4)                       # push
xs.pop()                           # pop last;  xs.pop(0) = shift (O(n), use deque)
xs[-1]                             # last element
xs[1:3]                            # slice
[x * 2 for x in xs]                # map
[x for x in xs if x > 1]           # filter
sum(xs), min(xs), max(xs)
any(x > 2 for x in xs)             # some
all(x > 0 for x in xs)             # every
sorted(xs)                         # returns new list
sorted(xs, key=lambda o: (-o.cost, o.name))   # cost desc, then name asc
xs.sort(key=...)                   # in place
list(zip(a, b))                    # pair up
```

## Dicts (Map / object)

```python
d = {"a": 1}
d["b"] = 2                         # set
d.get("z")                         # None if missing (d["z"] raises KeyError)
d.get("z", 0)                      # default
"a" in d                           # has
d.pop("a", None)                   # delete, no error if missing
for k, v in d.items(): ...
{k: v for k, v in pairs}           # dict comprehension

from collections import defaultdict, Counter, deque
totals = defaultdict(int); totals["team"] += 500      # no "if missing" check
Counter(["a", "b", "a"]).most_common(1)               # [('a', 2)]
q = deque(); q.append(x); q.popleft()                 # O(1) queue (BFS, Kahn's)
```

Sets: `s = set(); s.add(x); x in s; a | b; a & b; a - b`

## Data types

```python
from dataclasses import dataclass, field
from typing import Literal, Protocol, Callable

@dataclass(frozen=True)            # frozen = immutable + hashable (usable as dict key)
class Store:
    id: str
    name: str
    phone: str | None = None       # optional field with default

@dataclass
class View:
    warnings: list[str] = field(default_factory=list)   # NEVER `= []` (shared mutable default)

Status = Literal["placed", "delivered"]                  # TS string union

class StoresClient(Protocol):                            # TS interface
    async def get_store(self, store_id: str) -> Store: ...

from enum import Enum
class Color(Enum):
    RED = "red"
```

Type hints: `list[str]`, `dict[str, int]`, `tuple[int, str]`, `X | None`, `Callable[[int], str]`. Python doesn't enforce them at runtime. They're documentation, and interviewers like seeing them.

## Classes

```python
class Resolver:
    def __init__(self, client: StoresClient, *, timeout_s: float = 0.2):   # * = keyword-only after
        self.client = client
        self._cache: dict[str, Store] = {}      # leading _ = "private" by convention

    async def get(self, store_id: str) -> Store:
        return await self.client.get_store(store_id)

class NotFoundError(Exception):                 # custom error
    def __init__(self, key: str):
        super().__init__(f"not found: {key}")
        self.key = key

isinstance(err, NotFoundError)                  # instanceof
raise UpstreamError("x") from None              # re-raise as a new type, hide the original traceback
```

## asyncio (the core of this round)

```python
import asyncio

async def main(): ...
asyncio.run(main())                                   # entry point (once per program/test)

await asyncio.sleep(0.1)                              # seconds, not ms!

# Promise.all
a, b = await asyncio.gather(fetch_a(), fetch_b())

# Promise.allSettled: exceptions come back as values
results = await asyncio.gather(fa(), fb(), return_exceptions=True)
for r in results:
    if isinstance(r, BaseException): ...

# Timeout (unlike Promise.race, this CANCELS the slow coroutine)
try:
    v = await asyncio.wait_for(fetch(), timeout=0.2)
except asyncio.TimeoutError:                          # == built-in TimeoutError in 3.11+
    ...
async with asyncio.timeout(0.2):                      # 3.11+ alternative, covers a whole block
    v = await fetch()

# Concurrency limit (replaces a hand-written worker pool)
sem = asyncio.Semaphore(5)
async def one(x):
    async with sem:
        return await work(x)
results = await asyncio.gather(*(one(x) for x in items))   # order preserved

# Start now, await later (in-flight dedupe)
task = asyncio.create_task(fetch())
task.add_done_callback(lambda t: in_flight.pop(key, None))
result = await task
await asyncio.shield(task)        # a caller's cancellation won't cancel the shared task

# Structured concurrency (3.11+): if one fails, the others are cancelled
async with asyncio.TaskGroup() as tg:
    t1 = tg.create_task(fa()); t2 = tg.create_task(fb())
```

**Gotchas**
- Forgetting `await` gives you a coroutine object, not the value, plus a "never awaited" warning.
- Calling `fetch()` creates a coroutine but **does not start it**. It starts when awaited or wrapped in `create_task`/`gather`. This differs from JS, where calling an async function starts it immediately.
- Without `return_exceptions`, `gather` raises the first error, but the other calls **keep running** (they're not cancelled).
- Like JS, asyncio is single-threaded. Code between two `await`s can't be interrupted, so check-then-set is safe if there's no `await` in between.

## Sync concurrency (if the stubs aren't async)

```python
from concurrent.futures import ThreadPoolExecutor, as_completed

with ThreadPoolExecutor(max_workers=5) as pool:       # max_workers = concurrency limit
    results = list(pool.map(fetch, ids))              # order preserved, raises on first error
    future = pool.submit(fetch, "id")
    future.result(timeout=0.2)                        # raises concurrent.futures.TimeoutError

import threading
lock = threading.Lock()
with lock: ...                                        # threads CAN interleave; guard shared state
```

## Time, retries, jitter

```python
import time, random
time.monotonic()                   # for measuring durations/TTLs (never goes backwards)
time.time()                        # wall clock epoch seconds

from datetime import date, datetime, timedelta, timezone
date.fromisoformat("2026-10-12") + timedelta(days=7)
datetime.now(timezone.utc)

# exponential backoff with full jitter
for attempt in range(max_attempts):
    try:
        return await call()
    except TransientError:
        if attempt == max_attempts - 1:
            raise
        await asyncio.sleep(random.uniform(0, base_s * 2 ** attempt))
```

Money: use integer cents. Never float.

## pytest

```python
import pytest

def test_basic():
    assert add(1, 2) == 3                                  # plain assert, no expect()

def test_raises():
    with pytest.raises(NotFoundError, match="nope"):
        lookup("nope")

@pytest.mark.parametrize("inp,expected", [(1, 2), (2, 4)])
def test_double(inp, expected):
    assert double(inp) == expected

@pytest.fixture
def service():
    return Service(FakeClient())

def test_uses_fixture(service):                           # injected by name
    ...

def test_async():
    result = asyncio.run(service.get("x"))                # no plugin needed
```

Run: `pytest -q`, `-k Part2` (filter by name), `-x` (stop at first failure), `-s` (show prints).

## Other handy built-ins

```python
from functools import lru_cache          # @lru_cache(maxsize=128) memoize a pure function
import heapq                             # heapq.heappush(h, (priority, item)); heapq.heappop(h)
import bisect                            # bisect.bisect_left(sorted_list, x): binary search
from abc import ABC, abstractmethod      # abstract base classes
import json                              # json.loads(s), json.dumps(obj)
```
