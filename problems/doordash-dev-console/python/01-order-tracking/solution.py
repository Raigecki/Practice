from __future__ import annotations

import asyncio
import time
from typing import Awaitable, Callable, TypeVar

from models import (
    DashersClient,
    EtaClient,
    OrderNotFoundError,
    OrdersClient,
    StoresClient,
    TrackingResult,
    TrackingView,
    UpstreamTimeoutError,
)

async def _none():
    return None

T = TypeVar("T")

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
        self.max_concurrency = max_concurrency
        self.store_ttl_s = store_ttl_s
        self.now = now

    async def call_service(self, awaitable: Awaitable[T], upstream: str) -> T:
        try:
            async with asyncio.timeout(self.timeout_s):
                result = await awaitable
        except TimeoutError:
            raise UpstreamTimeoutError(upstream, self.timeout_s) from None
        return result

    async def get_tracking(self, order_id: str) -> TrackingView:
        """Parts 1, 2 and 4."""
        order = await self.call_service(self.orders.get_order(order_id), "orders")
        if order is None:
            raise OrderNotFoundError(order_id)


        store_res, dasher_res, eta_res = await asyncio.gather(
            self.call_service(self.stores.get_store(order.store_id), "store"),
            self.call_service(self.dashers.get_location(order.dasher_id), "location") if  order.dasher_id else _none(),
            self.call_service(self.eta.get_eta(order.id), "eta") if order.status != "delivered"  else _none(),
            return_exceptions=True
        )

        warnings = []

        store = None
        if isinstance(store_res, BaseException):
            warnings.append("store_unavailable")
        else:
            store = store_res

        location = None
        if isinstance(dasher_res, BaseException):
            warnings.append("location_unavailable")
        else: 
            location = dasher_res

        eta = None
        if isinstance(eta_res, BaseException):
            warnings.append("eta_unavailable")
        else:
            eta = eta_res

        trackingView = TrackingView(
            order_id=order.id,
            status=order.status,
            store=store,
            dasher_location=location,
            eta_minutes=eta,
            warnings=warnings
        )
        return trackingView

    async def call_service_2(self, order_id: str) -> TrackingResult:
        try:
            result = await self.get_tracking(order_id)
            return TrackingResult(order_id, ok=True, view=result)
        except OrderNotFoundError:
            return TrackingResult(order_id, ok=False, error="not_found")
        except Exception:
            return TrackingResult(order_id, ok=False, error="orders_unavailable")



    async def get_trackings(self, order_ids: list[str]) -> list[TrackingResult]:

        tracking_result = [None] * len(order_ids)
        workers = []

        i = 0
        async def worker():
            nonlocal i
            while (i < len(order_ids)):
                curr = i
                i+=1
                tracking_result[curr] = await self.call_service_2(order_ids[curr])
                try:
                    result = await self.get_tracking(order_ids[curr])
                    tracking_result[curr] = TrackingResult(order_ids[curr], ok=True, view=result)
                except OrderNotFoundError:
                    tracking_result[curr] = TrackingResult(order_ids[curr], ok=False, error="not_found")

        for _ in range(self.max_concurrency):
            workers.append(worker())

        await asyncio.gather(*workers)

        return tracking_result
