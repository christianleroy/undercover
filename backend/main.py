"""The UnderCover backend."""

import json
import sqlite3
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException

from backend.db import connect
from backend.models import (
    Claim,
    ClaimHistory,
    ClaimSummary,
    Handler,
    Policy,
    PolicyWording,
)

app = FastAPI(title="UnderCover")

Db = Annotated[sqlite3.Connection, Depends(connect)]

CLAIMS = """
SELECT claims.claim_id, claims.status, claims.record,
       json_extract(customers.record, '$.name') AS customer_name
FROM claims
JOIN customers ON customers.customer_id = json_extract(claims.record, '$.customer_id')
"""


def fetch(db: sqlite3.Connection, sql: str, key: str, missing: str) -> dict[str, Any]:
    """Return the JSON record sql finds for key, or raise a 404."""
    row = db.execute(sql, (key,)).fetchone()
    if row is None:
        raise HTTPException(404, missing)
    return json.loads(row["record"])


def claim_fields(row: sqlite3.Row) -> dict[str, Any]:
    """Return a claim's record with its live status and its customer's name."""
    return json.loads(row["record"]) | {
        "status": row["status"],
        "customer_name": row["customer_name"],
    }


def claim_row(db: sqlite3.Connection, claim_id: str) -> sqlite3.Row:
    """Return one claim's row, or raise a 404."""
    row = db.execute(CLAIMS + "WHERE claims.claim_id = ?", (claim_id,)).fetchone()
    if row is None:
        raise HTTPException(404, f"No claim {claim_id}")
    return row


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
    """Get one claim in full: the story, the items claimed and the documents."""
    return Claim.model_validate(claim_fields(claim_row(db, claim_id)))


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


@app.get("/api/handlers", operation_id="list_handlers")
def list_handlers(db: Db) -> list[Handler]:
    """List the claims handlers."""
    rows = db.execute("SELECT record FROM handlers ORDER BY handler_id").fetchall()
    return [Handler.model_validate(json.loads(row["record"])) for row in rows]
