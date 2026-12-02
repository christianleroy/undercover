import type { Outcome, Status } from "./api";

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const days = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export const STATUS_LABELS: Record<Status, string> = {
  waiting: "Waiting",
  in_progress: "In progress",
  awaiting_sign_off: "Waiting for sign-off",
  decided: "Decided",
};

const OUTCOME_LABELS: Record<Outcome, string> = {
  approve: "Approved",
  decline: "Declined",
  refer: "Referred",
};

export function money(amount: number): string {
  return dollars.format(amount);
}

export function day(isoDate: string): string {
  return days.format(new Date(`${isoDate.slice(0, 10)}T00:00:00Z`));
}

export function label(code: string): string {
  const words = code.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function decisionLabel(
  outcome: Outcome | null,
  payout: number | null,
): string {
  if (outcome === null) return "";
  if (outcome === "approve" && payout !== null) {
    return `Approved ${money(payout)}`;
  }
  return OUTCOME_LABELS[outcome];
}
