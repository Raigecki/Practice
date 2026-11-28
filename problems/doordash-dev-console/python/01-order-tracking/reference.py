"""Reference solution — spoilers. Tests run against solution.py, not this file."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from typing import Awaitable, Callable, TypeVar

from models import (
    DashersClient,
    EtaClient,
    Location,
    OrderNotFoundError,
    OrdersClient,
    Store,
    StoresClient,
    TrackingResult,
    TrackingView,
    UpstreamTimeoutError,
    Warning,
)

T = TypeVar("T")


@dataclass
class _CacheEntry:
    store: Store
    fetched_at: float


async def _none() -> None:
    return None


class TrackingService:
    def __init__(
        self,
        orders: OrdersClient,
        stores: StoresClient,
        dashers: DashersClient,
        eta: EtaClient,
        *,
        timeout_s: float = 0.2,
        max_concurrency: int = 5,
        store_ttl_s: float = 300.0,
        now: Callable[[], float] = time.monotonic,
    ):
        self.orders = orders
        self.stores = stores
        self.dashers = dashers
        self.eta = eta
        self.timeout_s = timeout_s
        self.max_concurrency = max(1, max_concurrency)
        self.store_ttl_s = store_ttl_s
        self.now = now

        self._store_cache: dict[str, _CacheEntry] = {}
        self._store_in_flight: dict[str, asyncio.Task[Store]] = {}

    # --- Part 1, 2, 4 ---------------------------------------------------------------------

    async def get_tracking(self, order_id: str) -> TrackingView:
        # Critical dependency: no order, no page. Let errors propagate.
        order = await self._call(self.orders.get_order(order_id), "orders")
        if order is None:
            raise OrderNotFoundError(order_id)

        # Enrichments: skip calls that can't have an answer, run the rest in parallel.
        location_call = (
            self._call(self.dashers.get_location(order.dasher_id), "dashers")
            if order.dasher_id is not None
            else _none()
        )
        eta_call = (
            self._call(self.eta.get_eta(order.id), "eta") if order.status != "delivered" else _none()
        )

        store_res, location_res, eta_res = await asyncio.gather(
            self._get_store(order.store_id),
            location_call,
            eta_call,
            return_exceptions=True,  # like Promise.allSettled: errors come back as values
        )

        warnings: list[Warning] = []

        store: Store | None = None
        if isinstance(store_res, BaseException):
            warnings.append("store_unavailable")
        else:
            store, stale = store_res
            if stale:
                warnings.append("store_stale")

        location: Location | None = None
        if isinstance(location_res, BaseException):
            warnings.append("location_unavailable")
        else:
            location = location_res

        eta_minutes: int | None = None
        if isinstance(eta_res, BaseException):
            warnings.append("eta_unavailable")
        else:
            eta_minutes = eta_res

        return TrackingView(
            order_id=order.id,
            status=order.status,
            store=store,
            dasher_location=location,
            eta_minutes=eta_minutes,
            warnings=warnings,
        )

    # --- Part 3 ---------------------------------------------------------------------------

    async def get_trackings(self, order_ids: list[str]) -> list[TrackingResult]:
        semaphore = asyncio.Semaphore(self.max_concurrency)

        async def one(order_id: str) -> TrackingResult:
            async with semaphore:  # at most max_concurrency inside this block at once
                try:
                    return TrackingResult(order_id, ok=True, view=await self.get_tracking(order_id))
                except OrderNotFoundError:
                    return TrackingResult(order_id, ok=False, error="not_found")
                except Exception:
                    return TrackingResult(order_id, ok=False, error="orders_unavailable")

        # gather returns results in the order the coroutines were passed in.
        return list(await asyncio.gather(*(one(oid) for oid in order_ids)))

    # --- helpers --------------------------------------------------------------------------

    async def _call(self, awaitable: Awaitable[T], upstream: str) -> T:
        try:
            return await asyncio.wait_for(awaitable, timeout=self.timeout_s)
        except asyncio.TimeoutError:
            raise UpstreamTimeoutError(upstream, self.timeout_s) from None

    async def _get_store(self, store_id: str) -> tuple[Store, bool]:
        """Returns (store, is_stale)."""
        entry = self._store_cache.get(store_id)
        if entry is not None and self.now() - entry.fetched_at < self.store_ttl_s:
            return entry.store, False

        # Share one in-flight request per store (stampede protection).
        task = self._store_in_flight.get(store_id)
        if task is None:
            task = asyncio.create_task(self._fetch_store(store_id))
            self._store_in_flight[store_id] = task
            task.add_done_callback(lambda _t: self._store_in_flight.pop(store_id, None))

        try:
            return await task, False
        except Exception:
            # Stale-if-error: an old answer beats no answer for a store name/phone.
            if entry is not None:
                return entry.store, True
            raise

    async def _fetch_store(self, store_id: str) -> Store:
        store = await self._call(self.stores.get_store(store_id), "stores")
        self._store_cache[store_id] = _CacheEntry(store, self.now())
        return store

