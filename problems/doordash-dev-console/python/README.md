# Python CodeCraft practice

The onsite CodeCraft round allows Java/Kotlin/Python/Go. These are the same problem types as `../code-craft/`, in Python.

## Setup (done once)

```sh
cd problems/doordash-dev-console/python
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

## Problems

| # | Problem | Concepts |
|---|---|---|
| 01 | [Order Tracking Page](01-order-tracking/) | fan-out, critical vs. optional, timeouts, Semaphore, TTL cache + in-flight dedupe, stale-if-error |

Run tests from inside a problem folder: `../.venv/bin/pytest -q`

Reference: [CHEATSHEET.md](CHEATSHEET.md)
