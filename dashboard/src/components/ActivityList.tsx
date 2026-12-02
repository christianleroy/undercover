import type { Status, Step } from "../api";
import { time } from "../format";

interface Props {
  steps: Step[];
  status: Status;
}

export function ActivityList({ steps, status }: Readonly<Props>) {
  return (
    <section className="panel" aria-labelledby="activity">
      <h2 id="activity">The agent's work</h2>
      {steps.length === 0 && (
        <p className="lede">
          {status === "waiting"
            ? "The agent hasn't worked this claim yet."
            : "No steps recorded."}
        </p>
      )}
      <ol className="activity">
        {steps.map((step) => (
          <li key={step.step_id}>
            <span className="mono time">{time(step.created_at)}</span>
            {step.kind === "tool" ? (
              <details>
                <summary>{step.title}</summary>
                <pre>{step.detail}</pre>
              </details>
            ) : (
              <div>
                <strong>{step.title}</strong>
                <p>{step.detail}</p>
              </div>
            )}
          </li>
        ))}
      </ol>
      {status === "in_progress" && (
        <p className="working" role="status">
          The agent is working on this claim.
        </p>
      )}
    </section>
  );
}
