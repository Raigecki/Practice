import asyncio
import time

import pytest

from models import (
    Location,
    Order,
    OrderNotFoundError,
    Store,
    UpstreamTimeoutError,
)
from solution import TrackingService

# --- fake data --------------------------------------------------------------------------------

ORDERS = {
    "o1": Order("o1", "c1", "s1", "d1", "picked_up"),
    "o2": Order("o2", "c2", "s1", None, "placed"),  # no dasher yet
    "o3": Order("o3", "c3", "s2", "d2", "delivered"),
}
for i in range(12):
    ORDERS[f"bulk-{i}"] = Order(f"bulk-{i}", "c9", "s2", "d2", "picked_up")

STORES = {
    "s1": Store("s1", "Burger Barn", "555-0101"),
    "s2": Store("s2", "Taco Town", "555-0102"),
}
LOCATIONS = {"d1": Location(37.77, -122.42), "d2": Location(47.61, -122.33)}


class Upstream:
    """Fake upstream: counts calls and concurrency; configurable latency and failures."""

    def __init__(self):
        self.calls = 0
        self.in_flight = 0
        self.max_in_flight = 0
        self.delay_s = 0.0
        self.fail_next = 0
        self.fail_all = False

    async def call(self, value):
        self.calls += 1
        self.in_flight += 1
        self.max_in_flight = max(self.max_in_flight, self.in_flight)
        try:
            await asyncio.sleep(self.delay_s)
            if self.fail_all or self.fail_next > 0:
                self.fail_next = max(0, self.fail_next - 1)
                raise RuntimeError("upstream 503")
            return value()
        finally:
            self.in_flight -= 1


class FakeOrders:
    def __init__(self, up):
        self.up = up

    async def get_order(self, order_id):
        return await self.up.call(lambda: ORDERS.get(order_id))


class FakeStores:
    def __init__(self, up):
        self.up = up

    async def get_store(self, store_id):
        return await self.up.call(lambda: STORES[store_id])


class FakeDashers:
    def __init__(self, up):
        self.up = up

    async def get_location(self, dasher_id):
        return await self.up.call(lambda: LOCATIONS[dasher_id])


class FakeEta:
    def __init__(self, up):
        self.up = up

    async def get_eta(self, order_id):
        return await self.up.call(lambda: 12)


class Harness:
    def __init__(self, **options):
        self.orders, self.stores, self.dashers, self.eta = Upstream(), Upstream(), Upstream(), Upstream()
        self.clock = 0.0
        self.service = TrackingService(
            FakeOrders(self.orders),
            FakeStores(self.stores),
            FakeDashers(self.dashers),
            FakeEta(self.eta),
            now=lambda: self.clock,
            **options,
        )


def run(coro):
    return asyncio.run(coro)


# --- Part 1 -----------------------------------------------------------------------------------


class TestPart1:
    def test_in_progress_order(self):
        h = Harness()
        view = run(h.service.get_tracking("o1"))
        assert view.order_id == "o1"
        assert view.status == "picked_up"
        assert view.store == STORES["s1"]
        assert view.dasher_location == LOCATIONS["d1"]
        assert view.eta_minutes == 12
        assert view.warnings == []

    def test_no_dasher_yet_skips_location_call(self):
        h = Harness()
        view = run(h.service.get_tracking("o2"))
        assert view.dasher_location is None
        assert view.warnings == []
        assert h.dashers.calls == 0

    def test_delivered_order_skips_eta_call(self):
        h = Harness()
        view = run(h.service.get_tracking("o3"))
        assert view.eta_minutes is None
        assert view.warnings == []
        assert h.eta.calls == 0

    def test_unknown_order(self):
        h = Harness()
        with pytest.raises(OrderNotFoundError):
            run(h.service.get_tracking("nope"))

    def test_enrichments_run_in_parallel(self):
        h = Harness()
        h.stores.delay_s = h.dashers.delay_s = h.eta.delay_s = 0.05
        start = time.monotonic()
        run(h.service.get_tracking("o1"))
        assert time.monotonic() - start < 0.09


# --- Part 2 -----------------------------------------------------------------------------------


class TestPart2:
    def test_eta_failure_degrades(self):
        h = Harness()
        h.eta.fail_all = True
        view = run(h.service.get_tracking("o1"))
        assert view.eta_minutes is None
        assert view.store == STORES["s1"]
        assert view.warnings == ["eta_unavailable"]

    def test_store_failure_degrades(self):
        h = Harness()
        h.stores.fail_all = True
        view = run(h.service.get_tracking("o1"))
        assert view.store is None
        assert view.warnings == ["store_unavailable"]

    def test_all_enrichments_fail_warnings_in_order(self):
        h = Harness()
        h.stores.fail_all = h.dashers.fail_all = h.eta.fail_all = True
        view = run(h.service.get_tracking("o1"))
        assert view.warnings == ["store_unavailable", "location_unavailable", "eta_unavailable"]

    def test_slow_location_times_out(self):
        h = Harness(timeout_s=0.02)
        h.dashers.delay_s = 0.3
        start = time.monotonic()
        view = run(h.service.get_tracking("o1"))
        assert time.monotonic() - start < 0.15
        assert view.warnings == ["location_unavailable"]

    def test_orders_error_propagates(self):
        h = Harness()
        h.orders.fail_all = True
        with pytest.raises(RuntimeError, match="upstream 503"):
            run(h.service.get_tracking("o1"))

    def test_slow_orders_raises_upstream_timeout(self):
        h = Harness(timeout_s=0.02)
        h.orders.delay_s = 0.3
        with pytest.raises(UpstreamTimeoutError) as exc:
            run(h.service.get_tracking("o1"))
        assert exc.value.upstream == "orders"


# --- Part 3 -----------------------------------------------------------------------------------


class TestPart3:
    def test_input_order_and_per_item_errors(self):
        h = Harness()
        results = run(h.service.get_trackings(["o2", "nope", "o1"]))
        assert [(r.order_id, r.ok) for r in results] == [("o2", True), ("nope", False), ("o1", True)]
        assert results[1].error == "not_found"
        assert results[1].view is None
        assert results[2].view.eta_minutes == 12

    def test_orders_outage_maps_to_orders_unavailable(self):
        h = Harness()
        h.orders.fail_next = 1
        results = run(h.service.get_trackings(["o1", "o2"]))
        assert (results[0].ok, results[0].error) == (False, "orders_unavailable")
        assert results[1].ok is True

    def test_empty(self):
        h = Harness()
        assert run(h.service.get_trackings([])) == []

    def test_respects_max_concurrency(self):
        h = Harness(max_concurrency=3)
        h.orders.delay_s = 0.005
        results = run(h.service.get_trackings([f"bulk-{i}" for i in range(12)]))
        assert len(results) == 12
        assert all(r.ok for r in results)
        assert h.orders.max_in_flight == 3


# --- Part 4 -----------------------------------------------------------------------------------


class TestPart4:
    def test_store_cached_within_ttl(self):
        h = Harness(store_ttl_s=300)

        async def scenario():
            await h.service.get_tracking("o1")
            h.clock = 299.9
            await h.service.get_tracking("o2")  # same store s1

        run(scenario())
        assert h.stores.calls == 1

    def test_store_refetched_after_ttl(self):
        h = Harness(store_ttl_s=300)

        async def scenario():
            await h.service.get_tracking("o1")
            h.clock = 300.0
            await h.service.get_tracking("o1")

        run(scenario())
        assert h.stores.calls == 2

    def test_concurrent_lookups_share_one_request(self):
        h = Harness()
        h.stores.delay_s = 0.02

        async def scenario():
            await asyncio.gather(h.service.get_tracking("o1"), h.service.get_tracking("o2"))

        run(scenario())
        assert h.stores.calls == 1

    def test_failures_are_not_cached(self):
        h = Harness()
        h.stores.fail_next = 1

        async def scenario():
            first = await h.service.get_tracking("o1")
            second = await h.service.get_tracking("o1")
            return first, second

        first, second = run(scenario())
        assert first.store is None
        assert second.store == STORES["s1"]
        assert h.stores.calls == 2

    def test_serves_stale_store_when_refresh_fails(self):
        h = Harness(store_ttl_s=300)

        async def scenario():
            await h.service.get_tracking("o1")  # cache s1 at t=0
            h.clock = 301.0  # expired
            h.stores.fail_next = 1
            stale = await h.service.get_tracking("o1")  # refresh fails → stale copy
            fresh = await h.service.get_tracking("o1")  # refresh succeeds
            return stale, fresh

        stale, fresh = run(scenario())
        assert stale.store == STORES["s1"]
        assert stale.warnings == ["store_stale"]
        assert fresh.warnings == []
        assert h.stores.calls == 3
