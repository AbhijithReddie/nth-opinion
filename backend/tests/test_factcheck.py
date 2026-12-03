"""The debate fact-checker in factcheck.py: a tool-calling agent with a fake search tool and a fake model."""

import asyncio

from langchain_core.messages import AIMessage
from langchain_core.tools import tool

import factcheck
from tests.test_sse import parse_sse

NOTES = "✓ Pro: India has over 5 million STEM graduates a year - sources agree."


@tool
def tavily_search(query: str) -> str:
    """Search the web (a fake for tests)."""
    return f"Results for {query}: a source that supports the claim."


def fake_checker(replies: list[AIMessage]):
    """A stand-in for llm.invoke: answers with `replies` in order (the last one repeats), and records each call."""
    calls = []

    async def fake_invoke(messages, *, temperature, schema=None, model=None, run_name=None, tools=None):
        calls.append({"messages": messages, "tools": tools})
        return replies[min(len(calls), len(replies)) - 1]

    return fake_invoke, calls


def search_call(query: str = "India STEM graduates per year") -> AIMessage:
    return AIMessage(content="", tool_calls=[{"name": "tavily_search", "args": {"query": query}, "id": query}])


def check(monkeypatch, replies: list[AIMessage]):
    fake_invoke, calls = fake_checker(replies)
    monkeypatch.setattr(factcheck, "invoke", fake_invoke)
    monkeypatch.setattr(factcheck, "fact_check_graph", factcheck.build_fact_check_graph(tavily_search))
    notes = asyncio.run(factcheck.run_fact_check("AI will help India", "[Round 1] PRO: 5 million STEM grads..."))
    return notes, calls


def test_off_without_a_tavily_key():
    # Tests run without TAVILY_API_KEY, so the fact-check is off and the debate is unchanged.
    assert factcheck.search_tool is None and not factcheck.is_enabled()
    assert asyncio.run(factcheck.run_fact_check("topic", "transcript")) == ""


def test_searches_then_writes_notes(monkeypatch):
    notes, calls = check(monkeypatch, [search_call(), AIMessage(content=NOTES)])
    assert notes == NOTES
    assert len(calls) == 2  # ask for a search, then write the notes
    assert calls[0]["tools"][0].name == "tavily_search"
    # The second call sees the search results as a tool message.
    assert "a source that supports the claim" in calls[1]["messages"][-1].content


def test_no_checkable_claims_means_no_search(monkeypatch):
    notes, calls = check(monkeypatch, [AIMessage(content="No checkable factual claims.")])
    assert notes == "No checkable factual claims." and len(calls) == 1


def test_searches_are_capped(monkeypatch):
    # A model that keeps asking for searches stops at MAX_SEARCHES, and no half-done notes are shown.
    notes, calls = check(monkeypatch, [search_call("a"), search_call("b"), search_call("c")])
    assert notes == ""
    assert len(calls) == factcheck.MAX_SEARCHES + 1


def test_a_failed_fact_check_never_stops_the_debate(monkeypatch):
    async def broken(*args, **kwargs):
        raise RuntimeError("Tavily is down")

    monkeypatch.setattr(factcheck, "invoke", broken)
    monkeypatch.setattr(factcheck, "fact_check_graph", factcheck.build_fact_check_graph(tavily_search))
    assert asyncio.run(factcheck.run_fact_check("topic", "transcript")) == ""


def test_debate_stream_with_fact_check(client, fake_llm, monkeypatch):
    fake_invoke, _ = fake_checker([search_call(), AIMessage(content=NOTES)])
    monkeypatch.setattr(factcheck, "invoke", fake_invoke)
    monkeypatch.setattr(factcheck, "fact_check_graph", factcheck.build_fact_check_graph(tavily_search))

    r = client.post("/api/debate", json={"topic": "AI will help India grow", "rounds": 1})
    events = parse_sse(r.text)
    names = [e for e, _ in events]
    assert names[-3:] == ["fact_check", "judge", "done"]
    assert dict(events)["fact_check"] == {"notes": NOTES}
    # The judge sees the notes.
    assert NOTES in fake_llm.prompts[-1][2]
