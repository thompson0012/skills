#!/usr/bin/env python3
"""Eval-time structural check for the fixed 50% overview markup.

Reads the response text on stdin and prints a JSON report on stdout.
Exit 0: the markup holds. Exit 1: at least one violation. Exit 2: bad arguments.

This checks structure only (layers, term count, stars, the start block, gap
questions). It cannot judge accuracy, relevance, or what the learner knows.
The markup is defined in references/fixed-overview-format.md.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from typing import Any

FENCE_RE = re.compile(r"^\s*(```|~~~)")
H3_RE = re.compile(r"^###\s+(.*?)\s*#*\s*$")
HIGHER_HEADING_RE = re.compile(r"^#{1,2}\s")
LAYER_RE = re.compile(r"^Layer\s+(\d+)\s*[:：]\s*(\S.*)$", re.IGNORECASE)
START_RE = re.compile(r"^Start\s+here\b", re.IGNORECASE)
GAPS_RE = re.compile(r"^Gap\s+questions\b", re.IGNORECASE)
TERM_RE = re.compile(r"^[-*]\s+(★\s*)?\*\*(.+?)\*\*\s*[:：]\s*(\S.*)$")
LIST_ITEM_RE = re.compile(r"^[-*]\s+")
QUESTION_RE = re.compile(r"^\d+[.)]\s+(.*)$")
GAP_TAG_RE = re.compile(r"^\[([^\]]*)\]\s*(.*)$")
LIT_LABEL_RE = re.compile(
    r"Lit \(50%\)|Partially Lit|Deep-Lit \(100%\)|Applied-Lit \(200%\)|Architect-Lit \(300%\)|Frontier-Lit \(500%\)|Unlit \("
)


def _range(text: str) -> tuple[int, int]:
    match = re.fullmatch(r"\s*(\d+)\s*(?:-\s*(\d+))?\s*", text)
    if not match:
        raise argparse.ArgumentTypeError(f"expected N or N-M, got {text!r}")
    low = int(match.group(1))
    high = int(match.group(2) or match.group(1))
    if low > high:
        raise argparse.ArgumentTypeError(f"range low end exceeds high end: {text!r}")
    return low, high


def _norm(term: str) -> str:
    return re.sub(r"\s+", " ", term).strip().casefold()


def _unfenced_lines(text: str) -> list[str]:
    lines: list[str] = []
    fenced = False
    for line in text.splitlines():
        if FENCE_RE.match(line):
            fenced = not fenced
            continue
        if not fenced:
            lines.append(line.rstrip())
    return lines


def parse(text: str) -> dict[str, Any]:
    """Split the response into the start block, layers, and gap questions."""
    start: list[dict[str, str]] = []
    start_blocks = 0
    layers: list[dict[str, Any]] = []
    questions: list[dict[str, str]] = []
    gap_blocks = 0
    order: list[str] = []
    malformed: list[str] = []
    section: str | None = None

    for line in _unfenced_lines(text):
        stripped = line.strip()
        heading = H3_RE.match(stripped)
        if heading:
            title = heading.group(1)
            layer = LAYER_RE.match(title)
            if layer:
                section = "layer"
                layers.append({"number": int(layer.group(1)), "name": layer.group(2), "terms": []})
                order.append("layer")
            elif START_RE.match(title):
                section = "start"
                start_blocks += 1
                order.append("start")
            elif GAPS_RE.match(title):
                section = "gaps"
                gap_blocks += 1
                order.append("gaps")
            else:
                section = None
            continue
        if HIGHER_HEADING_RE.match(stripped):
            section = None
            continue
        if not stripped or section is None:
            continue

        if section in ("start", "layer"):
            if line[:1].isspace() and LIST_ITEM_RE.match(stripped):
                if section == "layer":
                    malformed.append(f"Nested list item inside a layer: {stripped!r}")
                continue
            if not LIST_ITEM_RE.match(stripped):
                continue  # Prose or an explanation's continuation line.
            term = TERM_RE.match(stripped)
            if not term:
                malformed.append(f"List item is not '- **Term**: label': {stripped!r}")
                continue
            entry = {"term": term.group(2).strip(), "starred": bool(term.group(1)), "text": term.group(3)}
            if section == "start":
                start.append(entry)
            else:
                layers[-1]["terms"].append(entry)
        elif section == "gaps":
            question = QUESTION_RE.match(stripped)
            if question:
                body = question.group(1)
                tagged = GAP_TAG_RE.match(body)
                questions.append(
                    {
                        "gap": tagged.group(1).strip() if tagged else "",
                        "question": (tagged.group(2) if tagged else body).strip(),
                    }
                )

    return {
        "start": start,
        "start_blocks": start_blocks,
        "layers": layers,
        "questions": questions,
        "gap_blocks": gap_blocks,
        "order": order,
        "malformed": malformed,
    }


def check(
    text: str,
    terms: int = 25,
    layers: tuple[int, int] = (4, 5),
    stars: tuple[int, int] = (3, 5),
    max_questions: int = 3,
    no_lit_map: bool = False,
) -> dict[str, Any]:
    parsed = parse(text)
    violations: list[dict[str, str]] = []

    def violate(code: str, message: str) -> None:
        violations.append({"code": code, "message": message})

    layer_list = parsed["layers"]
    all_terms = [entry for layer in layer_list for entry in layer["terms"]]
    starred = [entry["term"] for entry in all_terms if entry["starred"]]

    if not layers[0] <= len(layer_list) <= layers[1]:
        violate("layer_count", f"Found {len(layer_list)} layers; expected {layers[0]}-{layers[1]}.")
    numbers = [layer["number"] for layer in layer_list]
    if numbers != list(range(1, len(numbers) + 1)):
        violate("layer_numbering", f"Layers must be numbered 1..N in order; found {numbers}.")
    for layer in layer_list:
        if not layer["terms"]:
            violate("empty_layer", f"Layer {layer['number']} ({layer['name']}) has no terms.")

    if len(all_terms) != terms:
        violate("term_count", f"Found {len(all_terms)} terms across layers; expected exactly {terms}.")
    seen: dict[str, str] = {}
    for entry in all_terms:
        key = _norm(entry["term"])
        if key in seen:
            violate("duplicate_term", f"Term {entry['term']!r} appears more than once.")
        seen[key] = entry["term"]

    if not stars[0] <= len(starred) <= stars[1]:
        violate("star_count", f"Found {len(starred)} starred terms; expected {stars[0]}-{stars[1]}.")

    if parsed["start_blocks"] != 1:
        violate("start_block", f"Expected one '### Start here' block; found {parsed['start_blocks']}.")
    else:
        explained = {_norm(entry["term"]) for entry in parsed["start"]}
        wanted = {_norm(term) for term in starred}
        if explained != wanted:
            violate(
                "start_mismatch",
                "Start-here terms must be exactly the starred map terms; "
                f"missing {sorted(wanted - explained)}, extra {sorted(explained - wanted)}.",
            )
        if "layer" in parsed["order"] and parsed["order"].index("start") > parsed["order"].index("layer"):
            violate("start_order", "'### Start here' must come before the first layer.")

    if parsed["gap_blocks"] > 1:
        violate("gap_block", f"Expected at most one '### Gap questions' block; found {parsed['gap_blocks']}.")
    if parsed["gap_blocks"] and parsed["order"][-1] != "gaps":
        violate("gap_order", "'### Gap questions' must come after every layer.")
    questions = parsed["questions"]
    if len(questions) > max_questions:
        violate("question_count", f"Found {len(questions)} gap questions; expected at most {max_questions}.")
    for index, question in enumerate(questions, start=1):
        if not question["gap"] or not question["question"]:
            violate("question_format", f"Gap question {index} must read '[<gap>] <question>'.")
    gaps = [_norm(question["gap"]) for question in questions if question["gap"]]
    if len(gaps) != len(set(gaps)):
        violate("duplicate_gap", "Each gap question must name a distinct gap.")

    for message in parsed["malformed"]:
        violate("malformed_item", message)

    if no_lit_map and LIT_LABEL_RE.search(text):
        violate("lit_map_present", "Response contains Lit-Knowledge Map labels without a progress request.")

    return {
        "ok": not violations,
        "counts": {
            "layers": len(layer_list),
            "terms": len(all_terms),
            "stars": len(starred),
            "questions": len(questions),
        },
        "violations": violations,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--terms", type=int, default=25, help="exact number of map terms (default 25)")
    parser.add_argument("--layers", type=_range, default=(4, 5), help="layer range N-M (default 4-5)")
    parser.add_argument("--stars", type=_range, default=(3, 5), help="starred range N-M (default 3-5)")
    parser.add_argument("--max-questions", type=int, default=3, help="most gap questions (default 3)")
    parser.add_argument("--no-lit-map", action="store_true", help="fail if Lit-Knowledge Map labels appear")
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:
        return 0 if exc.code == 0 else 2

    report = check(
        sys.stdin.read(),
        terms=args.terms,
        layers=args.layers,
        stars=args.stars,
        max_questions=args.max_questions,
        no_lit_map=args.no_lit_map,
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
