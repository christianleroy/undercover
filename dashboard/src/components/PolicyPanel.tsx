import { useCallback } from "react";
import { api } from "../api";
import { day, label, money } from "../format";
import { usePoll } from "../usePoll";

const once = () => null;

export function PolicyPanel({ policyId }: Readonly<{ policyId: string }>) {
  const load = useCallback(() => api.policy(policyId), [policyId]);
  const { data: policy } = usePoll(load, once);

  return (
    <section className="panel" aria-labelledby="policy">
      <h2 id="policy">
        Policy <span className="mono">{policyId}</span>
      </h2>
      {policy && (
        <dl className="facts">
          <dt>Plan</dt>
          <dd>{policy.plan_limits.name}</dd>
          <dt>Add-ons</dt>
          <dd>{policy.add_ons.map(label).join(", ") || "None"}</dd>
          <dt>Trip</dt>
          <dd>
            {policy.trip.destination}, {day(policy.trip.departs_on)} to{" "}
            {day(policy.trip.returns_on)}
          </dd>
          <dt>Trip cost</dt>
          <dd className="money">{money(policy.trip.trip_cost)}</dd>
          <dt>Travelers</dt>
          <dd>{policy.travelers.join(", ")}</dd>
          <dt>Bought</dt>
          <dd>{day(policy.purchased_on)}</dd>
        </dl>
      )}
    </section>
  );
}
