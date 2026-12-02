import { useCallback } from "react";
import { api } from "../api";
import { day, label, money } from "../format";
import { usePoll } from "../usePoll";

const once = () => null;

export function HistoryPanel({ customerId }: Readonly<{ customerId: string }>) {
  const load = useCallback(() => api.history(customerId), [customerId]);
  const { data: history } = usePoll(load, once);

  return (
    <section className="panel" aria-labelledby="history">
      <h2 id="history">Claim history</h2>
      {history && (
        <>
          <p className="lede">
            {history.name}, a customer since {day(history.customer_since)}
          </p>
          {history.previous_claims.length === 0 && <p>No earlier claims.</p>}
          <ul className="history">
            {history.previous_claims.map((earlier) => (
              <li key={earlier.claim_id}>
                <span className="mono">{earlier.claim_id}</span>,{" "}
                {day(earlier.filed_on)}, {label(earlier.claim_type)}:{" "}
                {earlier.summary}. {label(earlier.outcome)},{" "}
                <span className="money">{money(earlier.amount_paid)}</span>{" "}
                paid.
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
