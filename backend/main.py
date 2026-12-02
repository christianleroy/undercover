"""The UnderCover backend."""

import json
import sqlite3
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException

from backend.db import connect
from backend.models import (
    Claim,
    ClaimHistory,
    ClaimSummary,
    Decision,
    Handler,
    Instructions,
    NewDecision,
    NewPayment,
    NewStep,
    Payment,
    Policy,
    PolicyWording,
    SignOff,
    StartClaim,
    Step,
)

app = FastAPI(title="UnderCover")

Db = Annotated[sqlite3.Connection, Depends(connect)]

INSTRUCTIONS = Path(__file__).with_name("instructions.md")

CLAIMS = """
SELECT claims.claim_id, claims.status, claims.thread_id, claims.record,
       json_extract(customers.record, '$.name') AS customer_name,
       decisions.outcome, decisions.payout
FROM claims
JOIN customers ON customers.customer_id = json_extract(claims.record, '$.customer_id')
LEFT JOIN decisions ON decisions.claim_id = claims.claim_id
"""

PAYMENT = """
SELECT payments.amount, payments.paid_at,
       json_extract(handlers.record, '$.name') AS signed_off_by
FROM payments
LEFT JOIN handlers ON handlers.handler_id = payments.signed_off_by
WHERE payments.claim_id = ?
"""

NOT_STARTABLE = {
    "awaiting_sign_off": "is waiting for sign-off",
    "decided": "is already decided",
}


def now() -> str:
    """Return the time now, in UTC, to the second."""
    return datetime.now(UTC).isoformat(timespec="seconds")


def money(amount: float) -> str:
    """Format an amount in US dollars, such as $1,250.00."""
    return f"${amount:,.2f}"


def fetch(db: sqlite3.Connection, sql: str, key: str, missing: str) -> dict[str, Any]:
    """Return the JSON record sql finds for key, or raise a 404."""
    row = db.execute(sql, (key,)).fetchone()
    if row is None:
        raise HTTPException(404, missing)
    return json.loads(row["record"])


def claim_fields(row: sqlite3.Row) -> dict[str, Any]:
    """Return a claim's record with its live status, thread, decision and customer."""
    return json.loads(row["record"]) | {
        key: row[key]
        for key in ("status", "thread_id", "customer_name", "outcome", "payout")
    }


def claim_row(db: sqlite3.Connection, claim_id: str) -> sqlite3.Row:
    """Return one claim's row, or raise a 404."""
    row = db.execute(CLAIMS + "WHERE claims.claim_id = ?", (claim_id,)).fetchone()
    if row is None:
        raise HTTPException(404, f"No claim {claim_id}")
    return row


def approval_limit(db: sqlite3.Connection) -> float:
    """Return the largest payout that can be paid without a handler's sign-off."""
    row = db.execute("SELECT content FROM documents WHERE name = 'company'").fetchone()
    return json.loads(row["content"])["payout_approval_limit"]


@app.get("/api/health", operation_id="health")
def health() -> dict[str, str]:
    """Check that the backend is running."""
    return {"status": "ok"}


@app.get("/api/claims", operation_id="list_claims")
def list_claims(db: Db) -> list[ClaimSummary]:
    """List the claims queue in order, with where each claim stands."""
    rows = db.execute(CLAIMS + "ORDER BY claims.position").fetchall()
    return [ClaimSummary.model_validate(claim_fields(row)) for row in rows]


@app.get("/api/claims/{claim_id}", operation_id="get_claim")
def get_claim(claim_id: str, db: Db) -> Claim:
    """Get one claim in full: the story, the items, the documents and any decision."""
    fields = claim_fields(claim_row(db, claim_id))
    decision = db.execute(
        "SELECT * FROM decisions WHERE claim_id = ?", (claim_id,)
    ).fetchone()
    payment = db.execute(PAYMENT, (claim_id,)).fetchone()
    return Claim.model_validate(
        fields
        | {
            "decision": Decision.model_validate(dict(decision)) if decision else None,
            "payment": Payment.model_validate(dict(payment)) if payment else None,
        }
    )


@app.get("/api/policies/{policy_id}", operation_id="get_policy")
def get_policy(policy_id: str, db: Db) -> Policy:
    """Get a policy with its plan's limits, add-ons, trip and travelers."""
    policy = fetch(
        db,
        "SELECT record FROM policies WHERE policy_id = ?",
        policy_id,
        f"No policy {policy_id}",
    )
    plan = fetch(
        db, "SELECT record FROM plans WHERE plan = ?", policy["plan"], "No plan"
    )
    return Policy.model_validate(policy | {"plan_limits": plan})


@app.get("/api/customers/{customer_id}/claim-history", operation_id="get_claim_history")
def get_claim_history(customer_id: str, db: Db) -> ClaimHistory:
    """Get a customer's name and earlier claims, without their contact details."""
    customer = fetch(
        db,
        "SELECT record FROM customers WHERE customer_id = ?",
        customer_id,
        f"No customer {customer_id}",
    )
    return ClaimHistory.model_validate(customer)


@app.get("/api/policy-wording", operation_id="get_policy_wording")
def get_policy_wording(db: Db) -> PolicyWording:
    """Get the policy wording, the contract that decisions follow."""
    documents = dict(db.execute("SELECT name, content FROM documents").fetchall())
    version = json.loads(documents["company"])["policy_wording_version"]
    return PolicyWording(version=version, wording=documents["policy_wording"])


@app.get("/api/instructions", operation_id="get_instructions")
def get_instructions() -> Instructions:
    """Get the UnderCover Agent's instructions."""
    return Instructions(instructions=INSTRUCTIONS.read_text(encoding="utf-8"))


@app.get("/api/handlers", operation_id="list_handlers")
def list_handlers(db: Db) -> list[Handler]:
    """List the claims handlers."""
    rows = db.execute("SELECT record FROM handlers ORDER BY handler_id").fetchall()
    return [Handler.model_validate(json.loads(row["record"])) for row in rows]


@app.post("/api/claims/{claim_id}/start", operation_id="start_claim")
def start_claim(claim_id: str, start: StartClaim, db: Db) -> ClaimSummary:
    """Start working a claim on a new thread, which puts it in progress."""
    status = claim_row(db, claim_id)["status"]
    if status in NOT_STARTABLE:
        raise HTTPException(409, f"{claim_id} {NOT_STARTABLE[status]}")
    with db:
        db.execute(
            "UPDATE claims SET status = 'in_progress', thread_id = ?"
            " WHERE claim_id = ?",
            (start.thread_id, claim_id),
        )
    return ClaimSummary.model_validate(claim_fields(claim_row(db, claim_id)))


@app.post("/api/claims/{claim_id}/steps", operation_id="add_step")
def add_step(claim_id: str, step: NewStep, db: Db) -> Step:
    """Add a step to the agent's activity on a claim."""
    claim_row(db, claim_id)
    created_at = now()
    with db:
        cursor = db.execute(
            "INSERT INTO steps (claim_id, thread_id, kind, title, detail, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (claim_id, step.thread_id, step.kind, step.title, step.detail, created_at),
        )
    return Step(
        step_id=cursor.lastrowid or 0, created_at=created_at, **step.model_dump()
    )


@app.get("/api/claims/{claim_id}/steps", operation_id="list_steps")
def list_steps(claim_id: str, db: Db) -> list[Step]:
    """List the steps of the agent's latest run on a claim, oldest first."""
    thread_id = claim_row(db, claim_id)["thread_id"]
    rows = db.execute(
        "SELECT * FROM steps WHERE claim_id = ? AND thread_id = ? ORDER BY step_id",
        (claim_id, thread_id),
    ).fetchall()
    return [Step.model_validate(dict(row)) for row in rows]


@app.post("/api/claims/{claim_id}/decision", operation_id="record_decision")
def record_decision(claim_id: str, decision: NewDecision, db: Db) -> ClaimSummary:
    """Record the decision on a claim in progress: approve, decline or refer."""
    row = claim_row(db, claim_id)
    if row["status"] != "in_progress":
        raise HTTPException(409, f"{claim_id} is not in progress")
    payout = round(decision.payout, 2)
    over_limit = decision.outcome == "approve" and payout > approval_limit(db)
    with db:
        db.execute(
            "INSERT INTO decisions VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                claim_id,
                row["thread_id"],
                decision.outcome,
                payout,
                decision.reason,
                decision.policy_section,
                now(),
            ),
        )
        db.execute(
            "UPDATE claims SET status = ? WHERE claim_id = ?",
            ("awaiting_sign_off" if over_limit else "decided", claim_id),
        )
    return ClaimSummary.model_validate(claim_fields(claim_row(db, claim_id)))


@app.post("/api/claims/{claim_id}/payment", operation_id="pay_claim")
def pay_claim(claim_id: str, payment: NewPayment, db: Db) -> Payment:
    """Pay an approved claim its payout, if it's within the payout approval limit."""
    claim = get_claim(claim_id, db)
    if claim.decision is None or claim.decision.outcome != "approve":
        raise HTTPException(409, f"{claim_id} has not been approved")
    if claim.payment is not None:
        raise HTTPException(409, f"{claim_id} has already been paid")
    amount = round(payment.amount, 2)
    if amount != claim.decision.payout:
        raise HTTPException(
            409, f"The approved payout is {money(claim.decision.payout)}"
        )
    limit = approval_limit(db)
    if amount > limit:
        raise HTTPException(
            403, f"A payout over {money(limit)} needs a handler's sign-off"
        )
    paid_at = now()
    with db:
        db.execute(
            "INSERT INTO payments VALUES (?, ?, ?, NULL)", (claim_id, amount, paid_at)
        )
    return Payment(amount=amount, paid_at=paid_at, signed_off_by=None)


@app.post("/api/claims/{claim_id}/sign-off", operation_id="sign_off")
def sign_off(claim_id: str, by: SignOff, db: Db) -> Payment:
    """Sign off a payout over the approval limit as a handler, which pays it."""
    claim = get_claim(claim_id, db)
    if claim.status != "awaiting_sign_off" or claim.decision is None:
        raise HTTPException(409, f"{claim_id} is not waiting for sign-off")
    handler = fetch(
        db,
        "SELECT record FROM handlers WHERE handler_id = ?",
        by.handler_id,
        f"No handler {by.handler_id}",
    )
    paid_at = now()
    with db:
        db.execute(
            "INSERT INTO payments VALUES (?, ?, ?, ?)",
            (claim_id, claim.decision.payout, paid_at, by.handler_id),
        )
        db.execute(
            "UPDATE claims SET status = 'decided' WHERE claim_id = ?", (claim_id,)
        )
    return Payment(
        amount=claim.decision.payout, paid_at=paid_at, signed_off_by=handler["name"]
    )
