"""Work the claims queue: uv run -m agent, or one claim: uv run -m agent CLM-1001"""

import sys
import uuid

from agent import tools
from agent.main import ClaimRefused, run

STATUSES = {
    "waiting": "waiting",
    "in_progress": "in progress",
    "awaiting_sign_off": "waiting for sign-off",
    "decided": "decided",
}


def waiting_claims() -> list[str]:
    """Return the ids of the claims waiting in the queue, in queue order."""
    with tools.backend() as client:
        claims = client.get("/api/claims").raise_for_status().json()
    return [claim["claim_id"] for claim in claims if claim["status"] == "waiting"]


def outcome(claim_id: str) -> str:
    """Describe where a claim stands: its decision, payout and status."""
    with tools.backend() as client:
        claim = client.get(f"/api/claims/{claim_id}").raise_for_status().json()
    status = STATUSES[claim["status"]]
    decision = claim["decision"]
    if decision is None:
        return f"no decision recorded, {status}"
    return f"{decision['outcome']} ${decision['payout']:,.2f}, {status}"


def main(claim_ids: list[str]) -> int:
    """Work each claim in turn, printing its outcome and the agent's summary."""
    claim_ids = claim_ids or waiting_claims()
    if not claim_ids:
        print("No claims are waiting.")
    for claim_id in claim_ids:
        try:
            reply = run(claim_id, uuid.uuid4().hex)
        except ClaimRefused as refusal:
            print(f"{claim_id}: {refusal}")
            return 1
        print(f"{claim_id}: {outcome(claim_id)}\n  {reply}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
