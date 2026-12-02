import { expect, it } from "vitest";
import { day, decisionLabel, label, money } from "./format";

it("formats money in US dollars", () => {
  expect(money(1250)).toBe("$1,250.00");
  expect(money(0)).toBe("$0.00");
});

it("formats a date", () => {
  expect(day("2026-06-24")).toBe("Jun 24, 2026");
  expect(day("2026-12-02T04:22:11+00:00")).toBe("Dec 2, 2026");
});

it("turns a code into a label", () => {
  expect(label("trip_delay")).toBe("Trip delay");
  expect(label("passport")).toBe("Passport");
});

it("describes a decision", () => {
  expect(decisionLabel(null, null)).toBe("");
  expect(decisionLabel("approve", 420)).toBe("Approved $420.00");
  expect(decisionLabel("decline", 0)).toBe("Declined");
  expect(decisionLabel("refer", 0)).toBe("Referred");
});
