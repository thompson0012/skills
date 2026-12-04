"""Tests for knowledge-navigator/evals/checks/check_overview.py (format checks only)."""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import unittest
import uuid
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "knowledge-navigator" / "evals" / "checks" / "check_overview.py"


@contextmanager
def fixture_directory():
    """Non-secret fixtures under tests/.tmp-<uuid>/, removed afterwards."""
    path = ROOT / "tests" / f".tmp-{uuid.uuid4().hex}"
    path.mkdir()
    try:
        yield path
    finally:
        shutil.rmtree(path, ignore_errors=True)


def overview(
    layer_sizes=(5, 5, 5, 5, 5),
    starred=("Term 1", "Term 2", "Term 7"),
    explained=None,
    questions=2,
    colon=":",
) -> str:
    """Build an overview in the fixed markup with the given counts."""
    explained = starred if explained is None else explained
    lines = ["Here is the overview.", "", "### Start here"]
    lines += [f"- ★ **{term}**{colon} Why this term matters for the goal." for term in explained]
    number = 0
    for layer, size in enumerate(layer_sizes, start=1):
        lines += ["", f"### Layer {layer}{colon} Layer name {layer}"]
        for _ in range(size):
            number += 1
            term = f"Term {number}"
            star = "★ " if term in starred else ""
            lines.append(f"- {star}**{term}**{colon} plain label")
    if questions:
        lines += ["", "### Gap questions"]
        lines += [f"{n}. [gap {n}] Question {n}?" for n in range(1, questions + 1)]
    return "\n".join(lines) + "\n"


class CheckOverviewTests(unittest.TestCase):
    def run_checker(self, text: str, *args: str):
        """Run the real CLI with the response on stdin, read from a temp file."""
        with fixture_directory() as directory:
            self.last_directory = directory
            response = directory / "response.md"
            response.write_text(text, encoding="utf-8")
            with response.open("rb") as stdin:
                completed = subprocess.run(
                    [sys.executable, "-B", str(SCRIPT), *args],
                    stdin=stdin,
                    capture_output=True,
                    check=False,
                )
        report = json.loads(completed.stdout.decode("utf-8")) if completed.stdout.strip() else None
        return completed.returncode, report

    def codes(self, report) -> set[str]:
        return {violation["code"] for violation in report["violations"]}

    def test_valid_25_term_overview_passes(self):
        code, report = self.run_checker(overview())
        self.assertEqual(code, 0, report)
        self.assertTrue(report["ok"])
        self.assertEqual(report["counts"], {"layers": 5, "terms": 25, "stars": 3, "questions": 2})
        self.assertEqual(report["violations"], [])

    def test_24_terms_fail_on_term_count(self):
        code, report = self.run_checker(overview(layer_sizes=(5, 5, 5, 5, 4)))
        self.assertEqual(code, 1)
        self.assertEqual(report["counts"]["terms"], 24)
        self.assertEqual(self.codes(report), {"term_count"})

    def test_6_layers_fail_on_layer_count(self):
        code, report = self.run_checker(overview(layer_sizes=(5, 4, 4, 4, 4, 4)))
        self.assertEqual(code, 1)
        self.assertEqual(report["counts"]["layers"], 6)
        self.assertEqual(self.codes(report), {"layer_count"})

    def test_2_stars_fail_on_star_count(self):
        code, report = self.run_checker(overview(starred=("Term 1", "Term 2")))
        self.assertEqual(code, 1)
        self.assertEqual(report["counts"]["stars"], 2)
        self.assertEqual(self.codes(report), {"star_count"})

    def test_4_questions_fail_on_question_count(self):
        code, report = self.run_checker(overview(questions=4))
        self.assertEqual(code, 1)
        self.assertEqual(report["counts"]["questions"], 4)
        self.assertEqual(self.codes(report), {"question_count"})

    def test_no_gap_questions_is_allowed(self):
        code, report = self.run_checker(overview(questions=0))
        self.assertEqual(code, 0, report)

    def test_start_block_must_match_starred_terms(self):
        code, report = self.run_checker(overview(explained=("Term 1", "Term 2", "Term 3")))
        self.assertEqual(code, 1)
        self.assertEqual(self.codes(report), {"start_mismatch"})

    def test_duplicate_term_and_untagged_question_are_reported(self):
        text = overview().replace("**Term 25**", "**Term 24**").replace("[gap 2] ", "")
        code, report = self.run_checker(text)
        self.assertEqual(code, 1)
        self.assertEqual(self.codes(report), {"duplicate_term", "question_format"})

    def test_full_width_colon_and_localized_names_pass(self):
        text = overview(colon="：").replace("Layer name", "資料層")
        code, report = self.run_checker(text)
        self.assertEqual(code, 0, report)

    def test_fenced_overview_does_not_count(self):
        code, report = self.run_checker("```markdown\n" + overview() + "```\n")
        self.assertEqual(code, 1)
        self.assertEqual(report["counts"]["terms"], 0)

    def test_lit_map_labels_fail_only_when_flagged(self):
        for label in ("Lit (50%)", "Applied-Lit (200%)", "Architect-Lit (300%)", "Frontier-Lit (500%)"):
            with self.subTest(label=label):
                text = overview() + f"\nProgress: trace is {label}.\n"
                self.assertEqual(self.run_checker(text)[0], 0)
                code, report = self.run_checker(text, "--no-lit-map")
                self.assertEqual(code, 1)
                self.assertEqual(self.codes(report), {"lit_map_present"})

    def test_custom_ranges_and_bad_arguments(self):
        text = overview(layer_sizes=(5, 5, 5, 5, 5, 5))
        self.assertEqual(self.run_checker(text, "--terms", "30", "--layers", "6")[0], 0)
        code, report = self.run_checker(text, "--layers", "5-4")
        self.assertEqual(code, 2)
        self.assertIsNone(report)

    def test_temp_directory_is_cleaned_up(self):
        self.run_checker(overview())
        self.assertTrue(self.last_directory.name.startswith(".tmp-"))
        self.assertFalse(self.last_directory.exists())


if __name__ == "__main__":
    unittest.main()
