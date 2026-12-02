import json

from backend.db import DATA


def test_queue_lists_every_claim_in_order(client):
    claims = client.get("/api/claims").json()
    queue = json.loads((DATA / "claims.json").read_text())
    assert [c["claim_id"] for c in claims] == [c["claim_id"] for c in queue]
    assert claims[0]["claim_id"] == "CLM-1001"
    assert claims[-1]["claim_id"] == "CLM-1025"
    assert {c["status"] for c in claims} == {"waiting"}
    assert claims[0] == {
        "claim_id": "CLM-1001",
        "customer_name": "Maya Patel",
        "claim_type": "trip_delay",
        "amount_claimed": 420.0,
        "submitted_on": "2026-06-24",
        "summary": "Flight home canceled by the airline, rebooked the next morning",
        "status": "waiting",
        "outcome": None,
        "payout": None,
    }


def test_get_claim(client):
    claim = client.get("/api/claims/CLM-1001").json()
    assert claim["customer_name"] == "Maya Patel"
    assert claim["claim_type"] == "trip_delay"
    assert claim["story"].startswith("My flight home from Rome")
    assert len(claim["items"]) == 3
    assert len(claim["documents"]) == 4
    assert claim["status"] == "waiting"


def test_unknown_claim(client):
    response = client.get("/api/claims/CLM-9999")
    assert response.status_code == 404
    assert response.json() == {"detail": "No claim CLM-9999"}


def test_security_claim_stays_out_of_the_queue(client):
    assert client.get("/api/claims/CLM-1901").status_code == 404


def test_get_policy_with_plan_limits(client):
    policy = client.get("/api/policies/POL-2001").json()
    assert policy["plan"] == "premium"
    assert policy["plan_limits"]["name"] == "UnderCover Premium"
    assert policy["plan_limits"]["trip_delay_max"] == 800
    assert policy["plan_limits"]["deductible"] == 50
    assert policy["trip"]["returns_on"] == "2026-06-18"
    assert policy["travelers"] == ["Maya Patel"]


def test_unknown_policy(client):
    assert client.get("/api/policies/POL-9999").status_code == 404


def test_claim_history_leaves_out_contact_details(client):
    history = client.get("/api/customers/CUS-3001/claim-history").json()
    assert history["name"] == "Maya Patel"
    assert [c["claim_id"] for c in history["previous_claims"]] == ["CLM-0412"]
    assert not {"email", "phone", "address", "date_of_birth"} & history.keys()


def test_unknown_customer(client):
    assert client.get("/api/customers/CUS-9999/claim-history").status_code == 404


def test_policy_wording(client):
    wording = client.get("/api/policy-wording").json()
    assert wording["version"] == "2026.1"
    assert "Version 2026.1" in wording["wording"]
    assert "## 10. How we work out your payment" in wording["wording"]


def test_handlers(client):
    handlers = client.get("/api/handlers").json()
    assert [h["name"] for h in handlers] == [
        "Dana Whitfield",
        "Marcus Oyelaran",
        "Priya Raman",
    ]


def test_database_is_built_on_first_request(client, tmp_path, monkeypatch):
    monkeypatch.setenv("UNDERCOVER_DB", str(tmp_path / "new.db"))
    assert len(client.get("/api/claims").json()) == 25
    assert (tmp_path / "new.db").exists()
