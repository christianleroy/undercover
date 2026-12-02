import { Link, useParams } from "react-router";

export function ClaimPage() {
  const { claimId = "" } = useParams();

  return (
    <>
      <p>
        <Link to="/">Back to the queue</Link>
      </p>
      <h1 className="mono">{claimId}</h1>
    </>
  );
}
