"""The evaluator-optimizer loop in persona_builder.py (every model call is mocked)."""

import asyncio

import pytest

import llm
import persona_builder as pb


def draft(name: str = "Papa", verdict: str = "ok") -> pb.PersonaDraft:
    return pb.PersonaDraft(
        verdict=verdict,
        name=name,
        emoji="👨",
        colour="teal",
        personality="A strict but caring dad.",
        speaking_habits="Short messages, full stops, no emoji.",
        typical_stance="Study first, fun later.",
        avatar=pb.AvatarParams(face="oval", skin=3, hair="short", hair_colour="grey", accessory="glasses", expression="calm"),
    )


def fake_model(reviews: list, drafts: list | None = None):
    """A stand-in for llm.invoke: PersonaDraft calls get `drafts` in order, PersonaReview calls get `reviews`.

    An item that is an exception is raised instead. Every call's run_name is recorded.
    """
    drafts = drafts or [draft()]
    calls = []

    async def fake_invoke(messages, *, temperature, schema=None, model=None, run_name=None):
        calls.append(run_name)
        answer = drafts.pop(0) if schema is pb.PersonaDraft else reviews.pop(0)
        if isinstance(answer, BaseException):
            raise answer
        return answer

    return fake_invoke, calls


def review(evaluate: str) -> pb.PersonaReview:
    return pb.PersonaReview(evaluate=evaluate, feedback="Make him warmer and more specific.")


def build(monkeypatch, reviews: list, drafts: list | None = None, review_on: bool = True):
    fake_invoke, calls = fake_model(reviews, drafts)
    monkeypatch.setattr(pb, "invoke", fake_invoke)
    monkeypatch.setattr(pb, "REVIEW", review_on)
    persona = asyncio.run(pb.generate_persona("my strict but caring dad", None, "dad", "english"))
    return persona, calls


def test_review_is_off_by_default_so_one_call(monkeypatch):
    assert pb.REVIEW is False  # tests run without PERSONA_REVIEW
    persona, calls = build(monkeypatch, [], review_on=False)
    assert persona["name"] == "Papa"
    assert calls == ["persona_builder"]


def test_approved_first_time(monkeypatch):
    persona, calls = build(monkeypatch, [review("approved")])
    assert persona["name"] == "Papa"
    assert calls == ["persona_builder", "persona_evaluator"]


def test_rejected_draft_is_rewritten_with_the_feedback(monkeypatch):
    persona, calls = build(monkeypatch, [review("rejected"), review("approved")], [draft("Papa"), draft("Appa")])
    assert persona["name"] == "Appa"
    assert calls == ["persona_builder", "persona_evaluator", "persona_optimizer", "persona_evaluator"]


def test_rewrites_are_capped(monkeypatch):
    persona, calls = build(monkeypatch, [review("rejected"), review("rejected")], [draft("Papa"), draft("Appa")])
    assert persona["name"] == "Appa"  # the last rewrite is kept
    assert calls.count("persona_optimizer") == pb.MAX_IMPROVEMENTS


def test_refused_description_is_not_evaluated(monkeypatch):
    fake_invoke, calls = fake_model([], [draft(verdict="real_person")])
    monkeypatch.setattr(pb, "invoke", fake_invoke)
    monkeypatch.setattr(pb, "REVIEW", True)
    with pytest.raises(pb.PersonaRefused):
        asyncio.run(pb.generate_persona("Virat Kohli", None, None, "english"))
    assert calls == ["persona_builder"]


def test_broken_evaluator_keeps_the_draft(monkeypatch):
    persona, calls = build(monkeypatch, [llm.ModelBusyError()])
    assert persona["name"] == "Papa"
    assert "persona_optimizer" not in calls


def test_failed_or_refused_rewrite_keeps_the_old_draft(monkeypatch):
    persona, _ = build(monkeypatch, [review("rejected"), review("approved")], [draft("Papa"), draft("X", verdict="hateful")])
    assert persona["name"] == "Papa"
    persona, _ = build(monkeypatch, [review("rejected"), review("approved")], [draft("Papa"), llm.ModelBusyError()])
    assert persona["name"] == "Papa"
