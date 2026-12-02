import { useCallback } from "react";
import { Link, useParams } from "react-router";
import { api, type Claim, type Step } from "../api";
import { ActivityList } from "../components/ActivityList";
import { DecisionPanel } from "../components/DecisionPanel";
import { HistoryPanel } from "../components/HistoryPanel";
import { PolicyPanel } from "../components/PolicyPanel";
import { StatusBadge } from "../components/StatusBadge";
import { day, label, money } from "../format";
import { usePoll } from "../usePoll";

interface Loaded {
  claim: Claim;
  steps: Step[];
}

/** Refresh every second until the agent has finished with the claim. */
function everySecondWhileLive(loaded: Loaded | undefined) {
  const status = loaded?.claim.status;
  return status === "awaiting_sign_off" || status === "decided" ? null : 1000;
}

export function ClaimPage() {
  const { claimId = "" } = useParams();
  const load = useCallback(
    () =>
      Promise.all([api.claim(claimId), api.steps(claimId)]).then(
        ([claim, steps]) => ({ claim, steps }),
      ),
    [claimId],
  );
  const { data, error, reload } = usePoll(load, everySecondWhileLive);

  if (!data) {
    return (
      <>
        <p>
          <Link to="/">Back to the queue</Link>
        </p>
        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : (
          <p className="lede">Loading {claimId}...</p>
        )}
      </>
    );
  }

  const { claim, steps } = data;
  return (
    <>
      <p>
        <Link to="/">Back to the queue</Link>
      </p>
      <div className="claim-title">
        <h1 className="mono">{claim.claim_id}</h1>
        <StatusBadge status={claim.status} />
      </div>
      <p className="lede">
        {label(claim.claim_type)} for {claim.customer_name}: {claim.summary}. In{" "}
        {claim.incident_location} on {day(claim.incident_date)}, submitted{" "}
        {day(claim.submitted_on)}.
      </p>
      <div className="claim-grid">
        <div className="column">
          <section className="panel" aria-labelledby="story">
            <h2 id="story">The customer's story</h2>
            <p>{claim.story}</p>
          </section>
          <section className="panel" aria-labelledby="items">
            <h2 id="items">Items claimed</h2>
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Category</th>
                  <th className="number">Amount</th>
                </tr>
              </thead>
              <tbody>
                {claim.items.map((item) => (
                  <tr key={item.description}>
                    <td>{item.description}</td>
                    <td>{label(item.category)}</td>
                    <td className="number money">{money(item.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={2}>Total claimed</th>
                  <td className="number money">
                    {money(claim.amount_claimed)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>
          <section className="panel" aria-labelledby="documents">
            <h2 id="documents">Documents</h2>
            {claim.documents.map((document) => (
              <article key={document.name} className="document">
                <h3>{document.name}</h3>
                <p className="lede">{label(document.type)}</p>
                <p>{document.content}</p>
              </article>
            ))}
          </section>
          <PolicyPanel policyId={claim.policy_id} />
        </div>
        <div className="column">
          <DecisionPanel claim={claim} onSignedOff={reload} />
          <ActivityList steps={steps} status={claim.status} />
          <HistoryPanel customerId={claim.customer_id} />
        </div>
      </div>
    </>
  );
}
