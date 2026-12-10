import { describe, expect, it } from "vitest";
import { bootstrapCustomer } from "./solution";

const EMAIL = "alex@example.com";
const USER_OK = ["USER", "1", "20", "200", "c42"];

describe("bootstrapCustomer", () => {
  it("example 1: both downstream services succeed on retry", () => {
    const responses = [
      USER_OK,
      ["PAYMENT", "1", "150", "200", "card-old"],
      ["PAYMENT", "2", "40", "200", "card-7"],
      ["ADDRESS", "1", "30", "503", ""],
      ["ADDRESS", "2", "25", "200", "12 Main St"],
    ];
    expect(bootstrapCustomer(EMAIL, 100, 2, responses)).toEqual(["c42", "card-7", "12 Main St"]);
  });

  it("everything succeeds on the first try", () => {
    const responses = [USER_OK, ["PAYMENT", "1", "10", "200", "card-1"], ["ADDRESS", "1", "10", "200", "1 Elm"]];
    expect(bootstrapCustomer(EMAIL, 100, 3, responses)).toEqual(["c42", "card-1", "1 Elm"]);
  });

  describe("USER failures", () => {
    it("no responses at all", () => {
      expect(bootstrapCustomer(EMAIL, 100, 3, [])).toEqual(["", "", ""]);
    });

    it("USER terminal 404 skips downstream even if they'd succeed", () => {
      const responses = [
        ["USER", "1", "10", "404", ""],
        ["USER", "2", "10", "200", "c42"],
        ["PAYMENT", "1", "10", "200", "card-1"],
        ["ADDRESS", "1", "10", "200", "1 Elm"],
      ];
      expect(bootstrapCustomer(EMAIL, 100, 3, responses)).toEqual(["", "", ""]);
    });

    it("USER retries exhausted", () => {
      const responses = [
        ["USER", "1", "10", "500", ""],
        ["USER", "2", "200", "200", "c42"], // too slow
      ];
      expect(bootstrapCustomer(EMAIL, 100, 2, responses)).toEqual(["", "", ""]);
    });

    it("USER success on an attempt beyond maxAttempts is ignored", () => {
      const responses = [["USER", "1", "10", "503", ""], ["USER", "3", "10", "200", "c42"]];
      expect(bootstrapCustomer(EMAIL, 100, 2, responses)).toEqual(["", "", ""]);
    });
  });

  describe("retry classification", () => {
    it("missing row is retryable (timeout)", () => {
      const responses = [["USER", "2", "10", "200", "c42"], ["PAYMENT", "3", "10", "200", "card-3"], ["ADDRESS", "1", "10", "200", "1 Elm"]];
      expect(bootstrapCustomer(EMAIL, 100, 3, responses)).toEqual(["c42", "card-3", "1 Elm"]);
    });

    it("latency exactly at timeout counts as on time", () => {
      const responses = [["USER", "1", "100", "200", "c42"], ["PAYMENT", "1", "100", "200", "card-1"], ["ADDRESS", "1", "101", "200", "late"]];
      expect(bootstrapCustomer(EMAIL, 100, 1, responses)).toEqual(["c42", "card-1", "UNKNOWN_ADDRESS"]);
    });

    it("slow 4xx is retryable because the timeout wins", () => {
      const responses = [USER_OK, ["PAYMENT", "1", "500", "404", ""], ["PAYMENT", "2", "10", "200", "card-2"], ["ADDRESS", "1", "10", "200", "1 Elm"]];
      expect(bootstrapCustomer(EMAIL, 100, 2, responses)).toEqual(["c42", "card-2", "1 Elm"]);
    });

    it("500 and 599 are retryable; 600 and 499 are terminal", () => {
      const r = (status: string) => [USER_OK, ["PAYMENT", "1", "10", status, ""], ["PAYMENT", "2", "10", "200", "card-2"], ["ADDRESS", "1", "10", "200", "a"]];
      expect(bootstrapCustomer(EMAIL, 100, 2, r("500"))[1]).toBe("card-2");
      expect(bootstrapCustomer(EMAIL, 100, 2, r("599"))[1]).toBe("card-2");
      expect(bootstrapCustomer(EMAIL, 100, 2, r("600"))[1]).toBe("UNKNOWN_CARD");
      expect(bootstrapCustomer(EMAIL, 100, 2, r("499"))[1]).toBe("UNKNOWN_CARD");
    });

    it("other 2xx (e.g. 201, 204) is terminal, not success", () => {
      const responses = [USER_OK, ["PAYMENT", "1", "10", "201", "card-1"], ["PAYMENT", "2", "10", "200", "card-2"], ["ADDRESS", "1", "10", "204", ""]];
      expect(bootstrapCustomer(EMAIL, 100, 2, responses)).toEqual(["c42", "UNKNOWN_CARD", "UNKNOWN_ADDRESS"]);
    });
  });

  describe("downstream independence", () => {
    it("PAYMENT fails, ADDRESS succeeds", () => {
      const responses = [USER_OK, ["PAYMENT", "1", "10", "403", ""], ["ADDRESS", "1", "10", "200", "1 Elm"]];
      expect(bootstrapCustomer(EMAIL, 100, 2, responses)).toEqual(["c42", "UNKNOWN_CARD", "1 Elm"]);
    });

    it("ADDRESS fails, PAYMENT succeeds", () => {
      const responses = [USER_OK, ["PAYMENT", "1", "10", "200", "card-1"], ["ADDRESS", "1", "10", "502", ""], ["ADDRESS", "2", "10", "502", ""]];
      expect(bootstrapCustomer(EMAIL, 100, 2, responses)).toEqual(["c42", "card-1", "UNKNOWN_ADDRESS"]);
    });

    it("both downstream missing entirely", () => {
      expect(bootstrapCustomer(EMAIL, 100, 3, [USER_OK])).toEqual(["c42", "UNKNOWN_CARD", "UNKNOWN_ADDRESS"]);
    });
  });

  describe("input handling", () => {
    it("rows in any order", () => {
      const responses = [
        ["ADDRESS", "2", "25", "200", "12 Main St"],
        ["PAYMENT", "2", "40", "200", "card-7"],
        ["ADDRESS", "1", "30", "503", ""],
        ["USER", "1", "20", "200", "c42"],
        ["PAYMENT", "1", "150", "200", "card-old"],
      ];
      expect(bootstrapCustomer(EMAIL, 100, 2, responses)).toEqual(["c42", "card-7", "12 Main St"]);
    });

    it("values with spaces and punctuation are returned as-is", () => {
      const responses = [["USER", "1", "0", "200", "cust_9-x"], ["PAYMENT", "1", "0", "200", "visa **** 4242"], ["ADDRESS", "1", "0", "200", "Apt #4, 9 Oak Rd."]];
      expect(bootstrapCustomer(EMAIL, 1, 1, responses)).toEqual(["cust_9-x", "visa **** 4242", "Apt #4, 9 Oak Rd."]);
    });

    it("an empty-string 200 value still counts as success", () => {
      const responses = [USER_OK, ["PAYMENT", "1", "10", "200", ""], ["PAYMENT", "2", "10", "200", "card-2"], ["ADDRESS", "1", "10", "200", "a"]];
      expect(bootstrapCustomer(EMAIL, 100, 2, responses)).toEqual(["c42", "", "a"]);
    });
  });
});
