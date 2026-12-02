import type { Claim } from "../api";
import { OUTCOME_LABELS, day, money } from "../format";
import { SignOff } from "./SignOff";

interface Props {
  claim: Claim;
  onSignedOff: () => void;
}

export function DecisionPanel({ claim, onSignedOff }: Readonly<Props>) {
  const { decision, payment } = claim;

  if (decision === null) {
    return (
      <section className="panel" aria-labelledby="decision">
        <h2 id="decision">Decision</h2>
        <p className="lede">No decision yet.</p>
      </section>
    );
  }

  const approved = decision.outcome === "approve";
  return (
    <section className="panel" aria-labelledby="decision">
      <h2 id="decision">Decision</h2>
      <p className="outcome">
        {OUTCOME_LABELS[decision.outcome]}
        {approved && <span className="money"> {money(decision.payout)}</span>}
      </p>
      <p>{decision.reason}</p>
      <p className="lede">
        {decision.policy_section}. Decided by the UnderCover Agent on{" "}
        {day(decision.decided_at)}.
      </p>
      {payment && (
        <div className="payment">
          <p>
            <strong>Paid {money(payment.amount)}</strong> on{" "}
            {day(payment.paid_at)}
          </p>
          {payment.signed_off_by && (
            <p>Signed off by {payment.signed_off_by}</p>
          )}
        </div>
      )}
      {approved && !payment && claim.status === "awaiting_sign_off" && (
        <div className="payment">
          <p>
            The payout is over $1,000, so payment needs a handler to sign off.
          </p>
          <SignOff
            claimId={claim.claim_id}
            payout={decision.payout}
            onSignedOff={onSignedOff}
          />
        </div>
      )}
      {approved && !payment && claim.status === "decided" && (
        <p className="payment">Not paid yet.</p>
      )}
    </section>
  );
}
