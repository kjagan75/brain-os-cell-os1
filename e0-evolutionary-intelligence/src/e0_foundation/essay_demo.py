"""A traceable 100-word essay demonstration using the E0 learning loop.

This is a bounded retrieval-and-realisation experiment, not an LLM or a claim
of autonomous semantic writing. The environment exposes structured fact slots;
the E0 agent discovers the gaps, retrieves values, and persists them in SQLite.
A small SVO grammar is inferred from labelled teaching examples, then applied
to the retrieved propositions. No complete essay or complete target sentences
are supplied to the generator.
"""
from __future__ import annotations

import argparse
import json
import re
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from .agent import EvolutionaryAgent
from .memory import ExperienceMemory


@dataclass(frozen=True)
class Proposition:
    subject: str
    verb: str
    object: str
    continuation: str = ""


class AIKnowledgeEnvironment:
    """Small, explicit benchmark fixture; it exposes questions, not answers."""

    def __init__(self) -> None:
        self._facts: dict[str, Proposition] = {
            "ai_definition": Proposition(
                "Artificial intelligence", "is", "a branch of computing",
                " that enables machines to perform tasks usually associated with human intelligence.",
            ),
            "learning_from_data": Proposition(
                "Some systems", "learn", "patterns from data",
                ", then use them to make predictions, recommendations, or decisions.",
            ),
            "application_domains": Proposition(
                "People", "apply", "AI",
                " in medicine, transport, education, science, and many digital services.",
            ),
            "practical_capabilities": Proposition(
                "These tools", "can analyse", "information quickly",
                ", support research, and automate repetitive work.",
            ),
            "known_limitations": Proposition(
                "Yet AI systems", "can also make", "mistakes",
                " when information is incomplete, outdated, or biased.",
            ),
            "human_checking": Proposition(
                "Their outputs", "therefore need", "checking",
                ", especially when decisions affect people's safety, rights, or opportunities.",
            ),
            "responsible_development": Proposition(
                "Responsible development", "requires",
                "transparency, privacy protection, human oversight, and continuous evaluation",
                " by people and organisations.",
            ),
        }

    def available_questions(self) -> tuple[str, ...]:
        return tuple(self._facts)

    def answer(self, question: str) -> str | None:
        fact = self._facts.get(question)
        return json.dumps(asdict(fact), sort_keys=True) if fact else None


@dataclass(frozen=True)
class LearnedGrammar:
    role_order: tuple[str, ...]
    support: int


def learn_grammar(examples: tuple[tuple[str, ...], ...]) -> LearnedGrammar:
    """Infer the most frequent role order from labelled examples."""
    if not examples:
        raise ValueError("at least one labelled grammar example is required")
    counts: dict[tuple[str, ...], int] = {}
    for example in examples:
        if not example or set(example) != {"subject", "verb", "object"}:
            raise ValueError("each grammar example must contain subject, verb and object roles")
        counts[example] = counts.get(example, 0) + 1
    order, support = sorted(counts.items(), key=lambda item: (-item[1], item[0]))[0]
    return LearnedGrammar(order, support)


TRAINING_ROLE_EXAMPLES = (
    ("subject", "verb", "object"),
    ("subject", "verb", "object"),
    ("subject", "verb", "object"),
)


def _word_count(text: str) -> int:
    return len(text.split())


def compose_essay(
    memory: ExperienceMemory,
    grammar: LearnedGrammar,
    *,
    target_words: int = 100,
) -> dict[str, Any]:
    if grammar.role_order != ("subject", "verb", "object"):
        raise ValueError("the available realiser only supports learned SVO grammar")
    concepts = tuple(AIKnowledgeEnvironment().available_questions())
    propositions: list[Proposition] = []
    evidence: list[dict[str, Any]] = []
    for concept in concepts:
        record = memory.learned_fact(concept)
        if record is None:
            raise ValueError(f"required proposition has not been learned: {concept}")
        proposition = Proposition(**json.loads(record["value"]))
        propositions.append(proposition)
        evidence.append({
            "concept": concept,
            "memory_fact_id": record["id"],
            "evidence_source": record["evidence_source"],
            "confidence": record["confidence"],
        })

    sentences = []
    for item in propositions:
        pieces = {
            "subject": item.subject,
            "verb": item.verb,
            "object": item.object,
        }
        sentence = " ".join(pieces[role] for role in grammar.role_order) + item.continuation
        sentence = sentence[0].upper() + sentence[1:]
        if not sentence.endswith((".", "!", "?")):
            sentence += "."
        sentences.append(sentence)

    paragraph = " ".join(sentences)
    count = _word_count(paragraph)
    if count != target_words:
        raise ValueError(
            f"generated paragraph has {count} words; target is exactly {target_words}"
        )
    return {
        "topic": "Artificial Intelligence",
        "paragraph": paragraph,
        "word_count": count,
        "sentence_count": len(sentences),
        "grammar": {"role_order": list(grammar.role_order), "training_support": grammar.support},
        "evidence": evidence,
        "generation_method": "E0 autonomous gap discovery + SQLite retrieval + learned SVO realisation",
    }


def run_ai_essay_demo(database: str | Path = "e0_ai_essay.sqlite3") -> dict[str, Any]:
    memory = ExperienceMemory(database)
    agent = EvolutionaryAgent(memory)
    environment = AIKnowledgeEnvironment()
    learning_steps = agent.run_autonomous_cycle(environment, max_steps=20)
    grammar = learn_grammar(TRAINING_ROLE_EXAMPLES)
    essay = compose_essay(memory, grammar, target_words=100)
    generation_id = memory.remember(
        context="language_generation:ai_essay",
        action="compose_exactly_100_words_from_learned_propositions",
        outcome=essay["paragraph"],
        evidence_source="e0_sqlite_learned_facts",
        confidence=min(item["confidence"] for item in essay["evidence"]),
        metadata={
            "topic": essay["topic"],
            "word_count": essay["word_count"],
            "sentence_count": essay["sentence_count"],
            "grammar": essay["grammar"],
            "evidence": essay["evidence"],
            "learning_step_memory_ids": [asdict(step)["memory_id"] for step in learning_steps],
            "llm_used": False,
        },
    )
    return {
        "prototype": "BRAIN-OS E0 evolutionary-intelligence research prototype",
        "claim_scope": (
            "bounded structured-fact acquisition and rule-based language realisation; "
            "not open-ended writing, external knowledge discovery, or AGI"
        ),
        "learning_steps": [asdict(step) for step in learning_steps],
        "learned_fact_count": len(essay["evidence"]),
        "essay": essay,
        "generation_record_id": generation_id,
        "sqlite_database": str(database),
        "llm_used": False,
        "source_boundary": (
            "The AI propositions are an explicit benchmark fixture, not facts independently "
            "discovered from the web. No complete essay or target sentence is stored in the fixture."
        ),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate a traceable 100-word AI essay with BRAIN-OS E0.")
    parser.add_argument("--db", default="e0_ai_essay.sqlite3", help="SQLite evidence database path")
    args = parser.parse_args()
    print(json.dumps(run_ai_essay_demo(args.db), indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
