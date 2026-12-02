from agent import __main__ as cli


def decide(backend, claim_id, payout=100.0):
    backend.post(f"/api/claims/{claim_id}/start", json={"thread_id": "t"})
    backend.post(
        f"/api/claims/{claim_id}/decision",
        json={
            "outcome": "approve",
            "payout": payout,
            "reason": "Covered.",
            "policy_section": "Section 3",
        },
    )


def test_works_only_waiting_claims_in_queue_order(backend, monkeypatch, capsys):
    decide(backend, "CLM-1002")
    worked = []

    def fake_run(claim_id, thread_id):
        worked.append(claim_id)
        if claim_id == "CLM-1001":
            decide(backend, claim_id, 1250.0)
        return f"Worked {claim_id}."

    monkeypatch.setattr(cli, "run", fake_run)
    assert cli.main([]) == 0
    assert worked[:3] == ["CLM-1001", "CLM-1003", "CLM-1004"]
    assert len(worked) == 24
    out = capsys.readouterr().out
    assert (
        "CLM-1001: approve $1,250.00, waiting for sign-off\n  Worked CLM-1001." in out
    )


def test_reports_a_claim_with_no_decision(backend, monkeypatch, capsys):
    def fake_run(claim_id, thread_id):
        backend.post(f"/api/claims/{claim_id}/start", json={"thread_id": thread_id})
        return "I could not decide."

    monkeypatch.setattr(cli, "run", fake_run)
    assert cli.main(["CLM-1005"]) == 0
    assert capsys.readouterr().out == (
        "CLM-1005: no decision recorded, in progress\n  I could not decide.\n"
    )


def test_says_when_no_claims_are_waiting(backend, monkeypatch, capsys):
    monkeypatch.setattr(cli, "waiting_claims", list)
    assert cli.main([]) == 0
    assert capsys.readouterr().out == "No claims are waiting.\n"


def test_a_decided_claim_is_refused_with_the_backend_reason(backend, capsys):
    decide(backend, "CLM-1001")
    assert cli.main(["CLM-1001"]) == 1
    assert capsys.readouterr().out == "CLM-1001: CLM-1001 is already decided\n"
