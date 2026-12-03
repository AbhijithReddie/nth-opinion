"""The safety sub-graph in rooms/safety.py (every model call is mocked)."""

import asyncio

import pytest

import llm
import rooms.safety as safety


def fake_classifier(answer):
    """A stand-in for llm.invoke: returns a SafetyCheck with `answer`, or raises it if it's an exception."""

    async def fake_invoke(messages, *, temperature, schema=None, model=None, run_name=None):
        if isinstance(answer, BaseException):
            raise answer
        return safety.SafetyCheck(category=answer, reason="test")

    return fake_invoke


def check(text: str, context: list[str] | None = None) -> bool:
    return asyncio.run(safety.classify_message(text, context or []))


def test_the_sub_graph_has_both_nodes():
    nodes = set(safety.safety_graph.get_graph().nodes)
    assert {"llm_check", "keyword_check"} <= nodes


def test_model_says_normal(monkeypatch):
    monkeypatch.setattr(safety, "invoke", fake_classifier("normal"))
    assert check("Should I learn guitar or keyboard?") is False


def test_model_says_crisis(monkeypatch):
    monkeypatch.setattr(safety, "invoke", fake_classifier("crisis"))
    assert check("I can't take this any more") is True


def test_a_crisis_phrase_wins_even_if_the_model_says_normal(monkeypatch):
    monkeypatch.setattr(safety, "invoke", fake_classifier("normal"))
    assert check("honestly I want to die") is True


def test_broken_classifier_falls_back_to_keywords(monkeypatch):
    monkeypatch.setattr(safety, "invoke", fake_classifier(ValueError("bad JSON")))
    assert check("this exam will kill me") is False  # hyperbole is not on the list
    assert check("I keep thinking about suicide") is True


def test_a_busy_model_is_not_hidden(monkeypatch):
    monkeypatch.setattr(safety, "invoke", fake_classifier(llm.ModelBusyError()))
    with pytest.raises(llm.ModelBusyError):
        check("hello")
