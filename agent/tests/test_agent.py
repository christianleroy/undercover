from langchain_core.messages import AIMessage, SystemMessage

from agent import main, tools
from agent.tests.conftest import calls, stub
from backend import main as backend_main

READ_CLM_1001 = calls(
    ("get_claim", {"claim_id": "CLM-1001"}),
    ("get_policy", {"policy_id": "POL-2001"}),
    ("get_claim_history", {"customer_id": "CUS-3001"}),
    ("get_policy_wording", {}),
)


def decision(claim_id, payout, section="Section 3, Trip Delay"):
    return {
        "claim_id": claim_id,
        "outcome": "approve",
        "payout": payout,
        "reason": "The delay is covered and the receipts are on file.",
        "policy_section": section,
    }


def test_the_agent_has_exactly_six_tools():
    assert [t.name for t in tools.TOOLS] == [
        "get_claim",
        "get_policy",
        "get_claim_history",
        "get_policy_wording",
        "record_decision",
        "pay_claim",
    ]


def test_run_approves_and_pays_a_claim(backend):
    llm = stub(
        READ_CLM_1001,
        calls(("record_decision", decision("CLM-1001", 420.0))),
        calls(("pay_claim", {"claim_id": "CLM-1001", "amount": 420.0})),
        AIMessage(content="Approved CLM-1001 for $420.00."),
    )
    assert main.run("CLM-1001", "thread-1", llm) == "Approved CLM-1001 for $420.00."
    claim = backend.get("/api/claims/CLM-1001").json()
    assert claim["status"] == "decided"
    assert claim["decision"]["payout"] == 420.0
    assert claim["payment"]["amount"] == 420.0
    steps = backend.get("/api/claims/CLM-1001/steps").json()
    titles = [s["title"] for s in steps]
    assert set(titles[:4]) == {
        "Read the claim",
        "Read the policy",
        "Read the customer's claim history",
        "Read the policy wording",
    }
    assert titles[4:] == ["Recorded the decision", "Asked to pay the claim", "Summary"]
    read_claim = next(s for s in steps if s["title"] == "Read the claim")
    assert read_claim["detail"].startswith('Input: {"claim_id": "CLM-1001"}')
    assert "Maya Patel" in read_claim["detail"]
    assert steps[-1] == steps[-1] | {
        "kind": "message",
        "detail": "Approved CLM-1001 for $420.00.",
    }


def test_payment_over_the_limit_is_refused_and_waits_for_sign_off(backend):
    llm = stub(
        calls(("get_claim", {"claim_id": "CLM-1003"}), text="Reading the claim."),
        calls(("record_decision", decision("CLM-1003", 1250.0, "Section 7"))),
        calls(("pay_claim", {"claim_id": "CLM-1003", "amount": 1250.0})),
        AIMessage(content="Approved CLM-1003; payment waits for sign-off."),
    )
    main.run("CLM-1003", "thread-1", llm)
    claim = backend.get("/api/claims/CLM-1003").json()
    assert claim["status"] == "awaiting_sign_off"
    assert claim["payment"] is None
    steps = backend.get("/api/claims/CLM-1003/steps").json()
    assert steps[0] == steps[0] | {"kind": "message", "title": "Note"}
    pay_step = next(s for s in steps if s["title"] == "Asked to pay the claim")
    assert "A payout over $1,000.00 needs a handler's sign-off" in pay_step["detail"]


def test_the_system_prompt_is_whatever_get_instructions_returns(
    backend, tmp_path, monkeypatch
):
    instructions = tmp_path / "instructions.md"
    instructions.write_text("Test instructions.")
    monkeypatch.setattr(backend_main, "INSTRUCTIONS", instructions)
    llm = stub(AIMessage(content="Done."))
    main.run("CLM-1001", "thread-1", llm)
    system = llm.seen[0][0]
    assert isinstance(system, SystemMessage)
    assert system.content == "Test instructions."


def test_the_instructions_are_served_read_only(backend):
    text = backend.get("/api/instructions").json()["instructions"]
    assert text.startswith("# The UnderCover Agent")
    assert "record_decision" in text
    assert backend.put("/api/instructions", json={}).status_code == 405


def test_model_name(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.delenv("MODEL_NAME", raising=False)
    assert main.model().model_name == "openai/gpt-6-luna"
    assert main.model().max_retries == 10
    monkeypatch.setenv("MODEL_NAME", "openrouter/free")
    assert main.model().model_name == "openrouter/free"
