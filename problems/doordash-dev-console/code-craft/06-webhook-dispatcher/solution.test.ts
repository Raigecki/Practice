import { describe, expect, it } from "vitest";
import { WebhookDispatcher } from "./solution";
import {
  DuplicateEndpointError,
  SendResult,
  Sender,
  UnknownEndpointError,
  ValidationError,
  WebhookEvent,
} from "./types";

// ---------- helpers ----------

/** 200 | 503 ... | "throw" (network error) | full SendResult | "hold" (stays pending until you release it) */
type Step = number | "throw" | "hold" | SendResult;

interface Held {
  url: string;
  eventId: string;
  resolve: (r: SendResult) => void;
  reject: (e: Error) => void;
}

/** Each URL gets its own script of responses. Once a script runs out, every call returns 200. */
function fakeSender(script: Record<string, Step[]> = {}) {
  const calls: { url: string; eventId: string }[] = [];
  const held: Held[] = [];
  const send: Sender = (url, body) => {
    calls.push({ url, eventId: body.eventId });
    const step = script[url]?.shift() ?? 200;
    if (step === "throw") return Promise.reject(new Error("ECONNRESET"));
    if (step === "hold") {
      return new Promise<SendResult>((resolve, reject) => held.push({ url, eventId: body.eventId, resolve, reject }));
    }
    return Promise.resolve(typeof step === "number" ? { status: step } : step);
  };
  const callsTo = (url: string) => calls.filter((c) => c.url === url).map((c) => c.eventId);
  return { send, calls, held, callsTo };
}

function fakeSleep() {
  const delays: number[] = [];
  return { delays, sleep: async (ms: number) => void delays.push(ms) };
}

/** Let all pending promise callbacks run. */
const flush = () => new Promise((r) => setTimeout(r, 0));

/** Accepts both a sync throw and a rejected promise. */
const attempt = (fn: () => unknown) => Promise.resolve().then(fn);

const A = "https://a.example/hook";
const B = "https://b.example/hook";
const C = "https://c.example/hook";

const evt = (id: string, type = "order.created", payload: unknown = { id }): WebhookEvent => ({ id, type, payload });

const RETRY = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 10_000 };

// ---------- Part 1 ----------

describe("Part 1: fan-out", () => {
  it("delivers only to endpoints subscribed to the type, sorted by endpointId", async () => {
    const f = fakeSender();
    const d = new WebhookDispatcher({ send: f.send });
    d.subscribe("zeta", A, ["order.created"]);
    d.subscribe("alpha", B, ["order.created", "order.cancelled"]);
    d.subscribe("other", C, ["dasher.assigned"]);

    expect(await d.publish(evt("e1"))).toEqual([
      { endpointId: "alpha", status: "delivered", attempts: 1, lastStatus: 200 },
      { endpointId: "zeta", status: "delivered", attempts: 1, lastStatus: 200 },
    ]);
    expect(f.callsTo(C)).toEqual([]);
  });

  it("'*' matches every event type", async () => {
    const f = fakeSender();
    const d = new WebhookDispatcher({ send: f.send });
    d.subscribe("audit", A, ["*"]);
    expect(await d.publish(evt("e1", "anything.at.all"))).toEqual([
      { endpointId: "audit", status: "delivered", attempts: 1, lastStatus: 200 },
    ]);
  });

  it("returns [] when nobody is subscribed", async () => {
    const d = new WebhookDispatcher({ send: fakeSender().send });
    expect(await d.publish(evt("e1"))).toEqual([]);
  });

  it("sends { eventId, type, payload } to the endpoint's url", async () => {
    const bodies: unknown[] = [];
    const d = new WebhookDispatcher({
      send: async (url, body) => {
        bodies.push({ url, body });
        return { status: 200 };
      },
    });
    d.subscribe("a", A, ["order.created"]);
    await d.publish({ id: "e1", type: "order.created", payload: { orderId: "o1" } });
    expect(bodies).toEqual([{ url: A, body: { eventId: "e1", type: "order.created", payload: { orderId: "o1" } } }]);
  });

  it("any 2xx is delivered; non-2xx and network errors are failed", async () => {
    const f = fakeSender({ [A]: [201], [B]: [400], [C]: ["throw"] });
    const d = new WebhookDispatcher({ send: f.send });
    d.subscribe("a", A, ["*"]);
    d.subscribe("b", B, ["*"]);
    d.subscribe("c", C, ["*"]);
    expect(await d.publish(evt("e1"))).toEqual([
      { endpointId: "a", status: "delivered", attempts: 1, lastStatus: 201 },
      { endpointId: "b", status: "failed", attempts: 1, lastStatus: 400 },
      { endpointId: "c", status: "failed", attempts: 1 },
    ]);
  });

  it("delivers to endpoints concurrently", async () => {
    const f = fakeSender({ [A]: ["hold"], [B]: ["hold"] });
    const d = new WebhookDispatcher({ send: f.send });
    d.subscribe("a", A, ["*"]);
    d.subscribe("b", B, ["*"]);
    const p = d.publish(evt("e1"));
    await flush();
    expect(f.held.map((h) => h.url).sort()).toEqual([A, B]); // both started before either finished
    f.held.forEach((h) => h.resolve({ status: 200 }));
    expect((await p).map((r) => r.status)).toEqual(["delivered", "delivered"]);
  });

  describe("idempotent publish", () => {
    it("re-publishing a finished event id sends nothing and returns the same results", async () => {
      const f = fakeSender({ [A]: [500] });
      const d = new WebhookDispatcher({ send: f.send });
      d.subscribe("a", A, ["*"]);
      const first = await d.publish(evt("e1"));
      const second = await d.publish(evt("e1"));
      expect(second).toEqual(first);
      expect(f.calls).toHaveLength(1);
    });

    it("re-publishing while the first is still in flight shares the same delivery", async () => {
      const f = fakeSender({ [A]: ["hold"] });
      const d = new WebhookDispatcher({ send: f.send });
      d.subscribe("a", A, ["*"]);
      const p1 = d.publish(evt("e1"));
      const p2 = d.publish(evt("e1"));
      await flush();
      expect(f.calls).toHaveLength(1);
      f.held[0].resolve({ status: 200 });
      expect(await p2).toEqual(await p1);
    });

    it("a different event id with the same payload is delivered again", async () => {
      const f = fakeSender();
      const d = new WebhookDispatcher({ send: f.send });
      d.subscribe("a", A, ["*"]);
      await d.publish(evt("e1", "order.created", { same: true }));
      await d.publish(evt("e2", "order.created", { same: true }));
      expect(f.callsTo(A)).toEqual(["e1", "e2"]);
    });
  });

  describe("subscriptions and validation", () => {
    it("duplicate subscribe throws DuplicateEndpointError", () => {
      const d = new WebhookDispatcher({ send: fakeSender().send });
      d.subscribe("a", A, ["*"]);
      expect(() => d.subscribe("a", B, ["*"])).toThrow(DuplicateEndpointError);
    });

    it("subscribe with missing fields throws ValidationError", () => {
      const d = new WebhookDispatcher({ send: fakeSender().send });
      expect(() => d.subscribe("", A, ["*"])).toThrow(ValidationError);
      expect(() => d.subscribe("a", "", ["*"])).toThrow(ValidationError);
      expect(() => d.subscribe("a", A, [])).toThrow(ValidationError);
    });

    it("unsubscribe stops future deliveries; unknown id throws UnknownEndpointError", async () => {
      const f = fakeSender();
      const d = new WebhookDispatcher({ send: f.send });
      d.subscribe("a", A, ["*"]);
      d.unsubscribe("a");
      expect(await d.publish(evt("e1"))).toEqual([]);
      expect(() => d.unsubscribe("a")).toThrow(UnknownEndpointError);
    });

    it("can re-subscribe after unsubscribing", async () => {
      const d = new WebhookDispatcher({ send: fakeSender().send });
      d.subscribe("a", A, ["*"]);
      d.unsubscribe("a");
      d.subscribe("a", B, ["*"]);
      expect(await d.publish(evt("e1"))).toHaveLength(1);
    });

    it("publish with missing id or type is a ValidationError", async () => {
      const d = new WebhookDispatcher({ send: fakeSender().send });
      await expect(attempt(() => d.publish({ id: "", type: "x", payload: null }))).rejects.toThrow(ValidationError);
      await expect(attempt(() => d.publish({ id: "e1", type: "", payload: null }))).rejects.toThrow(ValidationError);
    });
  });
});

// ---------- Part 2 ----------

describe("Part 2: retries", () => {
  it("no retry options means a single attempt", async () => {
    const f = fakeSender({ [A]: [503, 200] });
    const s = fakeSleep();
    const d = new WebhookDispatcher({ send: f.send, sleep: s.sleep });
    d.subscribe("a", A, ["*"]);
    expect(await d.publish(evt("e1"))).toEqual([{ endpointId: "a", status: "failed", attempts: 1, lastStatus: 503 }]);
    expect(s.delays).toEqual([]);
  });

  it("retries 5xx with exponential backoff until success", async () => {
    const f = fakeSender({ [A]: [500, 503, 200] });
    const s = fakeSleep();
    const d = new WebhookDispatcher({ send: f.send, sleep: s.sleep, retry: RETRY });
    d.subscribe("a", A, ["*"]);
    expect(await d.publish(evt("e1"))).toEqual([{ endpointId: "a", status: "delivered", attempts: 3, lastStatus: 200 }]);
    expect(s.delays).toEqual([100, 200]);
  });

  it("network errors are retryable", async () => {
    const f = fakeSender({ [A]: ["throw", 200] });
    const s = fakeSleep();
    const d = new WebhookDispatcher({ send: f.send, sleep: s.sleep, retry: RETRY });
    d.subscribe("a", A, ["*"]);
    expect(await d.publish(evt("e1"))).toEqual([{ endpointId: "a", status: "delivered", attempts: 2, lastStatus: 200 }]);
  });

  it("4xx (other than 429) is terminal: no retry, no sleep", async () => {
    const f = fakeSender({ [A]: [404, 200] });
    const s = fakeSleep();
    const d = new WebhookDispatcher({ send: f.send, sleep: s.sleep, retry: RETRY });
    d.subscribe("a", A, ["*"]);
    expect(await d.publish(evt("e1"))).toEqual([{ endpointId: "a", status: "failed", attempts: 1, lastStatus: 404 }]);
    expect(s.delays).toEqual([]);
  });

  it("429 is retryable and honors retryAfterMs (uncapped)", async () => {
    const f = fakeSender({ [A]: [{ status: 429, retryAfterMs: 50_000 }, 429, 200] });
    const s = fakeSleep();
    const d = new WebhookDispatcher({ send: f.send, sleep: s.sleep, retry: RETRY });
    d.subscribe("a", A, ["*"]);
    expect(await d.publish(evt("e1"))).toEqual([{ endpointId: "a", status: "delivered", attempts: 3, lastStatus: 200 }]);
    expect(s.delays).toEqual([50_000, 200]); // second 429 had no hint, so normal backoff for attempt 2
  });

  it("gives up after maxAttempts and reports the last status, no sleep after the last attempt", async () => {
    const f = fakeSender({ [A]: [500, 502, 503, 200] });
    const s = fakeSleep();
    const d = new WebhookDispatcher({ send: f.send, sleep: s.sleep, retry: RETRY });
    d.subscribe("a", A, ["*"]);
    expect(await d.publish(evt("e1"))).toEqual([{ endpointId: "a", status: "failed", attempts: 3, lastStatus: 503 }]);
    expect(s.delays).toEqual([100, 200]);
  });

  it("last attempt throwing leaves lastStatus undefined", async () => {
    const f = fakeSender({ [A]: [500, "throw"] });
    const d = new WebhookDispatcher({ send: f.send, sleep: fakeSleep().sleep, retry: { ...RETRY, maxAttempts: 2 } });
    d.subscribe("a", A, ["*"]);
    expect(await d.publish(evt("e1"))).toEqual([{ endpointId: "a", status: "failed", attempts: 2 }]);
  });

  it("backoff is capped at maxDelayMs", async () => {
    const f = fakeSender({ [A]: [500, 500, 500, 500, 500] });
    const s = fakeSleep();
    const d = new WebhookDispatcher({
      send: f.send,
      sleep: s.sleep,
      retry: { maxAttempts: 5, baseDelayMs: 100, maxDelayMs: 300 },
    });
    d.subscribe("a", A, ["*"]);
    await d.publish(evt("e1"));
    expect(s.delays).toEqual([100, 200, 300, 300]);
  });

  it("one endpoint retrying doesn't change another's result", async () => {
    const f = fakeSender({ [A]: [500, 500, 500], [B]: [200] });
    const d = new WebhookDispatcher({ send: f.send, sleep: fakeSleep().sleep, retry: RETRY });
    d.subscribe("a", A, ["*"]);
    d.subscribe("b", B, ["*"]);
    expect(await d.publish(evt("e1"))).toEqual([
      { endpointId: "a", status: "failed", attempts: 3, lastStatus: 500 },
      { endpointId: "b", status: "delivered", attempts: 1, lastStatus: 200 },
    ]);
  });

});

// ---------- Part 3 ----------

describe("Part 3: per-endpoint ordering", () => {
  it("a slow retry on one endpoint doesn't block another endpoint from finishing", async () => {
    const sleepers: (() => void)[] = [];
    const f = fakeSender({ [A]: [500, 200] });
    const d = new WebhookDispatcher({
      send: f.send,
      sleep: () => new Promise<void>((r) => sleepers.push(r)),
      retry: RETRY,
    });
    d.subscribe("a", A, ["*"]);
    d.subscribe("b", B, ["*"]);
    const p1 = d.publish(evt("e1"));
    const p2 = d.publish(evt("e2", "order.cancelled"));
    await flush();
    expect(sleepers.length).toBeGreaterThan(0); // A is sleeping before its retry
    expect(f.callsTo(B)).toEqual(["e1", "e2"]); // B isn't waiting on A
    while (sleepers.length) {
      sleepers.shift()!();
      await flush();
    }
    await Promise.all([p1, p2]);
  });
  it("the next event to an endpoint waits for the previous one; other endpoints don't wait", async () => {
    const f = fakeSender({ [A]: ["hold"] });
    const d = new WebhookDispatcher({ send: f.send });
    d.subscribe("a", A, ["*"]);
    d.subscribe("b", B, ["*"]);

    const p1 = d.publish(evt("e1", "order.created"));
    const p2 = d.publish(evt("e2", "order.cancelled"));
    await flush();

    expect(f.callsTo(A)).toEqual(["e1"]); // e2 not sent yet
    expect(f.callsTo(B)).toEqual(["e1", "e2"]); // B isn't held up by A

    f.held[0].resolve({ status: 200 });
    await Promise.all([p1, p2]);
    expect(f.callsTo(A)).toEqual(["e1", "e2"]);
  });

  it("all retries of an event finish before the next event starts", async () => {
    const f = fakeSender({ [A]: [500, 500, 200, 200] });
    const d = new WebhookDispatcher({ send: f.send, sleep: fakeSleep().sleep, retry: RETRY });
    d.subscribe("a", A, ["*"]);
    await Promise.all([d.publish(evt("e1")), d.publish(evt("e2"))]);
    expect(f.callsTo(A)).toEqual(["e1", "e1", "e1", "e2"]);
  });

  it("a failed delivery doesn't block the queue", async () => {
    const f = fakeSender({ [A]: [400, "throw", 200] });
    const d = new WebhookDispatcher({ send: f.send });
    d.subscribe("a", A, ["*"]);
    const [r1, r2, r3] = await Promise.all([d.publish(evt("e1")), d.publish(evt("e2")), d.publish(evt("e3"))]);
    expect([r1[0].status, r2[0].status, r3[0].status]).toEqual(["failed", "failed", "delivered"]);
    expect(f.callsTo(A)).toEqual(["e1", "e2", "e3"]);
  });

  it("each publish resolves when its own deliveries are done", async () => {
    const f = fakeSender({ [A]: ["hold", "hold"] });
    const d = new WebhookDispatcher({ send: f.send });
    d.subscribe("a", A, ["*"]);
    let firstDone = false;
    let secondDone = false;
    d.publish(evt("e1")).then(() => (firstDone = true));
    d.publish(evt("e2")).then(() => (secondDone = true));
    await flush();

    f.held[0].resolve({ status: 200 });
    await flush();
    expect([firstDone, secondDone]).toEqual([true, false]);

    f.held[1].resolve({ status: 200 });
    await flush();
    expect(secondDone).toBe(true);
  });

  it("a send that rejects in the middle of the queue doesn't poison later deliveries", async () => {
    const f = fakeSender({ [A]: ["hold", 200] });
    const d = new WebhookDispatcher({ send: f.send });
    d.subscribe("a", A, ["*"]);
    const p1 = d.publish(evt("e1"));
    const p2 = d.publish(evt("e2"));
    await flush();
    f.held[0].reject(new Error("socket hang up"));
    expect((await p1)[0]).toEqual({ endpointId: "a", status: "failed", attempts: 1 });
    expect((await p2)[0].status).toBe("delivered");
  });
});

// ---------- Part 4 ----------

describe("Part 4: circuit breaker", () => {
  const BREAKER = { failureThreshold: 2, cooldownMs: 1000 };

  function setup(script: Record<string, Step[]>, retry = { ...RETRY, maxAttempts: 1 }) {
    let time = 0;
    const f = fakeSender(script);
    const d = new WebhookDispatcher({
      send: f.send,
      sleep: fakeSleep().sleep,
      now: () => time,
      retry,
      breaker: BREAKER,
    });
    d.subscribe("a", A, ["*"]);
    let n = 0;
    const pub = async () => (await d.publish(evt(`e${++n}`)))[0];
    return { d, f, pub, advance: (ms: number) => (time += ms) };
  }

  it("starts closed; unknown ids are closed", () => {
    const { d } = setup({});
    expect(d.circuitState("a")).toBe("closed");
    expect(d.circuitState("nope")).toBe("closed");
  });

  it("opens after failureThreshold consecutive failed deliveries, then short-circuits", async () => {
    const { d, f, pub } = setup({ [A]: [500, 500, 200] });
    await pub();
    expect(d.circuitState("a")).toBe("closed");
    await pub();
    expect(d.circuitState("a")).toBe("open");

    expect(await pub()).toEqual({ endpointId: "a", status: "circuit_open", attempts: 0 });
    expect(f.calls).toHaveLength(2); // nothing sent while open
  });

  it("a delivery that failed after several attempts counts as ONE failure", async () => {
    const { d, pub } = setup({ [A]: [500, 500, 500] }, RETRY);
    expect((await pub()).attempts).toBe(3);
    expect(d.circuitState("a")).toBe("closed");
  });

  it("a delivery that succeeds after retries is a success and resets the count", async () => {
    const { d, pub } = setup({ [A]: [500, 503, 200, 500] }, RETRY);
    await pub(); // e1: 500, 503, 200 -> delivered
    await pub(); // e2: 500 then default 200s -> delivered
    expect(d.circuitState("a")).toBe("closed");
  });

  it("success in between resets the consecutive count", async () => {
    const { d, pub } = setup({ [A]: [500, 200, 500] });
    await pub();
    await pub();
    await pub();
    expect(d.circuitState("a")).toBe("closed");
  });

  it("terminal 4xx failures count too", async () => {
    const { d, pub } = setup({ [A]: [400, 410] });
    await pub();
    await pub();
    expect(d.circuitState("a")).toBe("open");
  });

  it("becomes half_open after cooldown; a successful trial closes it", async () => {
    const { d, f, pub, advance } = setup({ [A]: [500, 500, 200] });
    await pub();
    await pub();
    advance(999);
    expect(d.circuitState("a")).toBe("open");
    advance(1);
    expect(d.circuitState("a")).toBe("half_open");

    expect(await pub()).toEqual({ endpointId: "a", status: "delivered", attempts: 1, lastStatus: 200 });
    expect(d.circuitState("a")).toBe("closed");
    expect(f.calls).toHaveLength(3);
  });

  it("a failed trial reopens and restarts the cooldown from now", async () => {
    const { d, pub, advance } = setup({ [A]: [500, 500, 500] });
    await pub();
    await pub();
    advance(1500);
    expect((await pub()).status).toBe("failed"); // trial
    expect(d.circuitState("a")).toBe("open");
    advance(999);
    expect(d.circuitState("a")).toBe("open");
    expect((await pub()).status).toBe("circuit_open");
    advance(1);
    expect(d.circuitState("a")).toBe("half_open");
  });

  it("the half-open trial makes exactly one attempt, even with retries configured", async () => {
    const { f, pub, advance } = setup({ [A]: [500, 500, 500, 500, 500, 500, 500, 200] }, RETRY);
    await pub(); // 3 attempts
    await pub(); // 3 attempts -> open
    advance(1000);
    expect(await pub()).toEqual({ endpointId: "a", status: "failed", attempts: 1, lastStatus: 500 });
    expect(f.calls).toHaveLength(7);
  });

  it("after closing, it takes failureThreshold new failures to reopen", async () => {
    const { d, pub, advance } = setup({ [A]: [500, 500, 200, 500] });
    await pub();
    await pub();
    advance(1000);
    await pub(); // trial ok -> closed
    await pub(); // one failure
    expect(d.circuitState("a")).toBe("closed");
  });

  it("breakers are per endpoint", async () => {
    let time = 0;
    const f = fakeSender({ [A]: [500, 500] });
    const d = new WebhookDispatcher({ send: f.send, now: () => time, breaker: BREAKER });
    d.subscribe("a", A, ["*"]);
    d.subscribe("b", B, ["*"]);
    await d.publish(evt("e1"));
    await d.publish(evt("e2"));
    expect(await d.publish(evt("e3"))).toEqual([
      { endpointId: "a", status: "circuit_open", attempts: 0 },
      { endpointId: "b", status: "delivered", attempts: 1, lastStatus: 200 },
    ]);
    expect(d.circuitState("b")).toBe("closed");
  });

  it("state is checked when the delivery starts, not when publish is called", async () => {
    const { d, f } = setup({ [A]: [500, "hold"] });
    await d.publish(evt("e1")); // 1 failure
    const p2 = d.publish(evt("e2")); // held
    const p3 = d.publish(evt("e3")); // queued behind e2
    await flush();
    f.held[0].resolve({ status: 500 }); // 2nd failure -> open
    expect((await p2)[0].status).toBe("failed");
    expect((await p3)[0]).toEqual({ endpointId: "a", status: "circuit_open", attempts: 0 });
  });

  it("without breaker options the circuit never opens", async () => {
    const f = fakeSender({ [A]: [500, 500, 500, 500, 500] });
    const d = new WebhookDispatcher({ send: f.send });
    d.subscribe("a", A, ["*"]);
    for (let i = 1; i <= 5; i++) await d.publish(evt(`e${i}`));
    expect(f.calls).toHaveLength(5);
    expect(d.circuitState("a")).toBe("closed");
  });
});
