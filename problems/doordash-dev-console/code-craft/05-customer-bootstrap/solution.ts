export function bootstrapCustomer(
  email: string,
  timeoutMs: number,
  maxAttempts: number,
  responses: string[][],
): string[] {
  function grabCertainResponse(resType: string): string | null {
    const allTypeResponses = responses.filter((res) => res[0] === resType);
    const all200 = allTypeResponses
      .filter(
        (res) => Number(res[2]) <= timeoutMs && Number(res[1]) <= maxAttempts,
      )
      .sort((a, b) => Number(a[1]) - Number(b[1]));

    for (const res of all200) {
      const status = Number(res[3]);
      if (status === 200) {
        return res[4];
      } else if (status < 500 || status > 599) {
        return null;
      }
    }

    return null;
  }

  const uid = grabCertainResponse("USER");
  if (uid == null) {
    return ["", "", ""];
  }
  const card = grabCertainResponse("PAYMENT") ?? "UNKNOWN_CARD";
  const address = grabCertainResponse("ADDRESS") ?? "UNKNOWN_ADDRESS";

  return [uid, card, address];
}
