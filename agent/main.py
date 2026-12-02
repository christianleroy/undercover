"""The UnderCover Agent."""

import json
import os
from typing import Any

import httpx
from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_openai import ChatOpenAI
from pydantic import SecretStr

from agent import tools

load_dotenv(override=True)

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_MODEL = "openai/gpt-6-luna"
# Enough retries, with the client's backoff, to ride out a minute of rate
# limiting, such as OpenRouter's limit on requests per minute for new accounts.
MAX_RETRIES = 10
RESULT_LIMIT = 600
TITLES = {
    "get_claim": "Read the claim",
    "get_policy": "Read the policy",
    "get_claim_history": "Read the customer's claim history",
    "get_policy_wording": "Read the policy wording",
    "record_decision": "Recorded the decision",
    "pay_claim": "Asked to pay the claim",
}


def model() -> ChatOpenAI:
    """Return the model named in MODEL_NAME, or GPT-6 Luna by default."""
    name = os.getenv("MODEL_NAME")
    return ChatOpenAI(
        model=name or DEFAULT_MODEL,
        base_url=OPENROUTER_BASE_URL,
        api_key=SecretStr(os.environ["OPENROUTER_API_KEY"]),
        reasoning_effort=None if name else "low",
        max_retries=MAX_RETRIES,
    )


class ClaimRefused(Exception):
    """The backend refused to start the claim, for the reason given."""


class Steps:
    """Posts what the agent does on a claim to the backend, one step at a time."""

    def __init__(self, client: httpx.Client, claim_id: str, thread_id: str) -> None:
        self.client = client
        self.claim_id = claim_id
        self.thread_id = thread_id
        self.calls: dict[str, dict[str, Any]] = {}

    def post(self, kind: str, title: str, detail: str) -> None:
        """Add one step to the claim's activity."""
        step = {"thread_id": self.thread_id, "kind": kind, "title": title}
        self.client.post(
            f"/api/claims/{self.claim_id}/steps", json=step | {"detail": detail}
        ).raise_for_status()

    def record(self, message: BaseMessage) -> None:
        """Post a step for a message the agent wrote or a tool it used."""
        if isinstance(message, AIMessage):
            self.calls |= {
                call["id"] or "": call["args"] for call in message.tool_calls
            }
            if message.text:
                title = "Note" if message.tool_calls else "Summary"
                self.post("message", title, message.text)
        elif isinstance(message, ToolMessage):
            inputs = json.dumps(self.calls.get(message.tool_call_id, {}))
            result = message.text[:RESULT_LIMIT]
            title = TITLES.get(message.name or "", message.name or "Tool")
            self.post("tool", title, f"Input: {inputs}\n\nResult: {result}")


def run(claim_id: str, thread_id: str, llm: BaseChatModel | None = None) -> str:
    """Work one claim on a thread and return the agent's final reply."""
    with tools.backend() as client:
        started = client.post(
            f"/api/claims/{claim_id}/start", json={"thread_id": thread_id}
        )
        if started.is_error:
            raise ClaimRefused(started.json()["detail"])
        instructions = client.get("/api/instructions").json()["instructions"]
        agent = create_agent(
            llm or model(), tools=tools.TOOLS, system_prompt=instructions
        )
        steps = Steps(client, claim_id, thread_id)
        reply = ""
        for update in agent.stream(
            {
                "messages": [
                    {"role": "user", "content": f"Please work claim {claim_id}."}
                ]
            },
            config={"configurable": {"thread_id": thread_id}},
            stream_mode="updates",
        ):
            for node in update.values():
                for message in (node or {}).get("messages", []):
                    steps.record(message)
                    if isinstance(message, AIMessage):
                        reply = message.text
    return reply
