from __future__ import annotations

import asyncio
import time
from typing import Callable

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

    async def get_tracking(self, order_id: str) -> TrackingView:
        """Parts 1, 2 and 4."""
        order = await self.orders.get_order(order_id)
        if order is None:
            raise OrderNotFoundError
        raise NotImplementedError

    async def get_trackings(self, order_ids: list[str]) -> list[TrackingResult]:
        """Part 3. Results come back in input order."""
        raise NotImplementedError
