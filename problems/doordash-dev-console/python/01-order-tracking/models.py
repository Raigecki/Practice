"""Data types and upstream client interfaces. Read this first; don't change it."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal, Protocol

OrderStatus = Literal["placed", "picked_up", "delivered"]

# Ordered: store, location, eta.
Warning = Literal["store_unavailable", "store_stale", "location_unavailable", "eta_unavailable"]


@dataclass(frozen=True)
class Order:
    id: str
    customer_id: str
    store_id: str
    dasher_id: str | None  # None until a dasher accepts
    status: OrderStatus


@dataclass(frozen=True)
class Store:
    id: str
    name: str
    phone: str


@dataclass(frozen=True)
class Location:
    lat: float
    lng: float


@dataclass
class TrackingView:
    order_id: str
    status: OrderStatus
    store: Store | None
    dasher_location: Location | None
    eta_minutes: int | None
    warnings: list[Warning] = field(default_factory=list)


@dataclass
class TrackingResult:
    order_id: str
    ok: bool
    view: TrackingView | None = None
    error: Literal["not_found", "orders_unavailable"] | None = None


# --- Upstream clients. Every method may be slow, or raise. ---------------------------------


class OrdersClient(Protocol):
    async def get_order(self, order_id: str) -> Order | None: ...  # None = no such order


class StoresClient(Protocol):
    async def get_store(self, store_id: str) -> Store: ...


class DashersClient(Protocol):
    async def get_location(self, dasher_id: str) -> Location: ...


class EtaClient(Protocol):
    async def get_eta(self, order_id: str) -> int: ...  # minutes


# --- Errors ---------------------------------------------------------------------------------


class OrderNotFoundError(Exception):
    def __init__(self, order_id: str):
        super().__init__(f"Order not found: {order_id}")
        self.order_id = order_id


class UpstreamTimeoutError(Exception):
    def __init__(self, upstream: str, timeout_s: float):
        super().__init__(f"{upstream} timed out after {timeout_s}s")
        self.upstream = upstream
