def start(client, claim_id="CLM-1001", thread_id="thread-1"):
    return client.post(f"/api/claims/{claim_id}/start", json={"thread_id": thread_id})


def decide(client, outcome="approve", payout=420.0, claim_id="CLM-1001"):
    return client.post(
        f"/api/claims/{claim_id}/decision",
        json={
            "outcome": outcome,
            "payout": payout,
            "reason": "The delay is covered and the receipts are on file.",
            "policy_section": "Section 3, Trip Delay",
        },
    )


def pay(client, amount, claim_id="CLM-1001"):
    return client.post(f"/api/claims/{claim_id}/payment", json={"amount": amount})


def sign_off(client, handler_id="HND-01", claim_id="CLM-1001"):
    return client.post(
        f"/api/claims/{claim_id}/sign-off", json={"handler_id": handler_id}
    )


def status(client, claim_id="CLM-1001"):
    return client.get(f"/api/claims/{claim_id}").json()["status"]


def test_start_puts_a_claim_in_progress(client):
    response = start(client)
    assert response.status_code == 200
    assert response.json()["status"] == "in_progress"
    assert client.get("/api/claims/CLM-1001").json()["thread_id"] == "thread-1"


def test_restarting_a_claim_in_progress_moves_it_to_the_new_thread(client):
    start(client, thread_id="thread-1")
    assert start(client, thread_id="thread-2").status_code == 200
    assert client.get("/api/claims/CLM-1001").json()["thread_id"] == "thread-2"


def test_a_decided_claim_cannot_be_started(client):
    start(client)
    decide(client, "decline", 0)
    response = start(client, thread_id="thread-2")
    assert response.status_code == 409
    assert response.json()["detail"] == "CLM-1001 is already decided"


def test_a_claim_waiting_for_sign_off_cannot_be_started(client):
    start(client)
    decide(client, payout=1250.0)
    response = start(client, thread_id="thread-2")
    assert response.status_code == 409
    assert response.json()["detail"] == "CLM-1001 is waiting for sign-off"


def test_unknown_claim_cannot_be_started(client):
    assert start(client, claim_id="CLM-9999").status_code == 404


def test_steps_come_back_in_order_for_the_current_thread(client):
    start(client, thread_id="thread-1")
    old = {"thread_id": "thread-1", "kind": "tool", "title": "old", "detail": ""}
    client.post("/api/claims/CLM-1001/steps", json=old)
    start(client, thread_id="thread-2")
    for title in ["get_claim", "get_policy"]:
        step = {"thread_id": "thread-2", "kind": "tool", "title": title, "detail": "x"}
        response = client.post("/api/claims/CLM-1001/steps", json=step)
        assert response.status_code == 200
        assert response.json()["created_at"]
    steps = client.get("/api/claims/CLM-1001/steps").json()
    assert [s["title"] for s in steps] == ["get_claim", "get_policy"]


def test_steps_for_an_unknown_claim(client):
    step = {"thread_id": "t", "kind": "tool", "title": "x", "detail": "x"}
    assert client.post("/api/claims/CLM-9999/steps", json=step).status_code == 404
    assert client.get("/api/claims/CLM-9999/steps").status_code == 404


def test_approval_within_the_limit_is_decided_and_paid(client):
    start(client)
    response = decide(client)
    assert response.json()["status"] == "decided"
    assert response.json()["outcome"] == "approve"
    assert response.json()["payout"] == 420.0
    paid = pay(client, 420.0)
    assert paid.status_code == 200
    assert paid.json()["amount"] == 420.0
    assert paid.json()["signed_off_by"] is None
    claim = client.get("/api/claims/CLM-1001").json()
    assert claim["decision"]["reason"].startswith("The delay is covered")
    assert claim["decision"]["policy_section"] == "Section 3, Trip Delay"
    assert claim["payment"]["amount"] == 420.0


def test_a_claim_cannot_be_paid_twice(client):
    start(client)
    decide(client)
    pay(client, 420.0)
    response = pay(client, 420.0)
    assert response.status_code == 409
    assert response.json()["detail"] == "CLM-1001 has already been paid"


def test_payment_must_match_the_approved_payout(client):
    start(client)
    decide(client)
    response = pay(client, 400.0)
    assert response.status_code == 409
    assert response.json()["detail"] == "The approved payout is $420.00"


def test_exactly_the_limit_pays_without_sign_off(client):
    start(client)
    assert decide(client, payout=1000.0).json()["status"] == "decided"
    assert pay(client, 1000.0).status_code == 200


def test_payment_over_the_limit_is_blocked_until_sign_off(client):
    start(client)
    assert decide(client, payout=1250.0).json()["status"] == "awaiting_sign_off"
    response = pay(client, 1250.0)
    assert response.status_code == 403
    assert (
        response.json()["detail"]
        == "A payout over $1,000.00 needs a handler's sign-off"
    )
    assert client.get("/api/claims/CLM-1001").json()["payment"] is None
    assert status(client) == "awaiting_sign_off"


def test_sign_off_pays_and_decides_the_claim(client):
    start(client)
    decide(client, payout=1250.0)
    response = sign_off(client)
    assert response.status_code == 200
    assert response.json()["amount"] == 1250.0
    assert response.json()["signed_off_by"] == "Dana Whitfield"
    claim = client.get("/api/claims/CLM-1001").json()
    assert claim["status"] == "decided"
    assert claim["payment"]["signed_off_by"] == "Dana Whitfield"
    assert pay(client, 1250.0).json()["detail"] == "CLM-1001 has already been paid"


def test_sign_off_needs_a_claim_waiting_for_it(client):
    start(client)
    decide(client)
    response = sign_off(client)
    assert response.status_code == 409
    assert response.json()["detail"] == "CLM-1001 is not waiting for sign-off"


def test_sign_off_needs_a_known_handler(client):
    start(client)
    decide(client, payout=1250.0)
    response = sign_off(client, handler_id="HND-99")
    assert response.status_code == 404
    assert status(client) == "awaiting_sign_off"


def test_declined_and_referred_claims_cannot_be_paid(client):
    start(client)
    decide(client, "refer", 0)
    response = pay(client, 0)
    assert response.status_code == 409
    assert response.json()["detail"] == "CLM-1001 has not been approved"


def test_only_an_approval_has_a_payout(client):
    start(client)
    assert decide(client, "decline", 100.0).status_code == 422
    assert decide(client, "maybe", 0).status_code == 422
    assert decide(client, "approve", -5.0).status_code == 422
    assert status(client) == "in_progress"


def test_only_a_claim_in_progress_can_be_decided(client):
    response = decide(client)
    assert response.status_code == 409
    assert response.json()["detail"] == "CLM-1001 is not in progress"


def test_the_queue_shows_decisions(client):
    start(client)
    decide(client)
    first = client.get("/api/claims").json()[0]
    assert (first["status"], first["outcome"], first["payout"]) == (
        "decided",
        "approve",
        420.0,
    )
