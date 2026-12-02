import pytest
from fastapi.testclient import TestClient
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage

from agent import tools
from backend.db import build
from backend.main import app


class StubModel(GenericFakeChatModel):
    """A chat model that gives scripted replies and keeps what it was sent."""

    seen: list = []

    def bind_tools(self, tools, **kwargs):
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        self.seen.append(messages)
        return super()._generate(messages, stop, run_manager, **kwargs)


def calls(*tool_calls, text=""):
    """An AI message that calls each (name, args) tool."""
    return AIMessage(
        content=text,
        tool_calls=[
            {"name": name, "args": args, "id": f"{name}-{n}"}
            for n, (name, args) in enumerate(tool_calls)
        ],
    )


def stub(*replies):
    return StubModel(messages=iter(replies), seen=[])


@pytest.fixture
def backend(tmp_path, monkeypatch):
    """The backend in-process on a fresh database, standing in for the real one."""
    path = tmp_path / "undercover.db"
    monkeypatch.setenv("UNDERCOVER_DB", str(path))
    build(path)
    monkeypatch.setattr(tools, "backend", lambda: TestClient(app))
    return TestClient(app)
