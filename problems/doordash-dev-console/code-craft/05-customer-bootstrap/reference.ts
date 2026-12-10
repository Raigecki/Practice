type Outcome = { kind: "success"; value: string } | { kind: "retry" } | { kind: "terminal" };

export function bootstrapCustomer(
  email: string,
  timeoutMs: number,
  maxAttempts: number,
  responses: string[][],
): string[] {
  // service -> attempt -> row
  const byService = new Map<string, Map<number, string[]>>();
  for (const row of responses) {
    const [service, attempt] = row;
    if (!byService.has(service)) byService.set(service, new Map());
    byService.get(service)!.set(Number(attempt), row);
  }

  const classify = (row: string[] | undefined): Outcome => {
    if (!row) return { kind: "retry" }; // missing row = timeout
    const latency = Number(row[2]);
    const status = Number(row[3]);
    if (latency > timeoutMs) return { kind: "retry" };
    if (status === 200) return { kind: "success", value: row[4] };
    if (status >= 500 && status <= 599) return { kind: "retry" };
    return { kind: "terminal" };
  };

  const call = (service: string): string | null => {
    const attempts = byService.get(service);
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const outcome = classify(attempts?.get(attempt));
      if (outcome.kind === "success") return outcome.value;
      if (outcome.kind === "terminal") return null;
    }
    return null;
  };

  const customerId = call("USER");
  if (customerId === null) return ["", "", ""];

  const card = call("PAYMENT") ?? "UNKNOWN_CARD";
  const address = call("ADDRESS") ?? "UNKNOWN_ADDRESS";
  return [customerId, card, address];
}
