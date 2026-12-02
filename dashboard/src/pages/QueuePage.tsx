import { Link } from "react-router";
import { api, type Status } from "../api";
import { StatusBadge } from "../components/StatusBadge";
import { STATUS_LABELS, day, decisionLabel, label, money } from "../format";
import { usePoll } from "../usePoll";

const STATUSES: Status[] = [
  "waiting",
  "in_progress",
  "awaiting_sign_off",
  "decided",
];

const every2Seconds = () => 2000;

export function QueuePage() {
  const { data: claims, error } = usePoll(api.claims, every2Seconds);

  return (
    <>
      <h1>Claims queue</h1>
      {error && (
        <p className="alert" role="alert">
          Could not load the queue: {error}
        </p>
      )}
      <dl className="tiles" aria-label="Claims by status">
        {STATUSES.map((status) => (
          <div key={status} className={`tile tile-${status}`}>
            <dt>{STATUS_LABELS[status]}</dt>
            <dd>
              {claims ? claims.filter((c) => c.status === status).length : "-"}
            </dd>
          </div>
        ))}
      </dl>
      <div className="panel table-panel">
        <table>
          <thead>
            <tr>
              <th>Claim</th>
              <th>Customer</th>
              <th>Type</th>
              <th className="number">Claimed</th>
              <th>Submitted</th>
              <th>Status</th>
              <th>Decision</th>
            </tr>
          </thead>
          <tbody>
            {claims?.map((claim) => (
              <tr key={claim.claim_id}>
                <td>
                  <Link className="mono" to={`/claims/${claim.claim_id}`}>
                    {claim.claim_id}
                  </Link>
                </td>
                <td>{claim.customer_name}</td>
                <td>{label(claim.claim_type)}</td>
                <td className="number money">{money(claim.amount_claimed)}</td>
                <td>{day(claim.submitted_on)}</td>
                <td>
                  <StatusBadge status={claim.status} />
                </td>
                <td>{decisionLabel(claim.outcome, claim.payout)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!claims && !error && <p className="lede">Loading the queue...</p>}
      </div>
    </>
  );
}
