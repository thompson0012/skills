"""Structural and fixture-contract checks for the public Agent Skills.

These tests deliberately do not claim to evaluate model quality, trigger
recall, visual accuracy, or learning outcomes.  Those require a model runner
and a paired no-skill/skill-enabled protocol outside this static test suite.
"""
from __future__ import annotations

import importlib.util
import io
import json
import shutil
import unittest
import uuid
from contextlib import contextmanager, redirect_stdout
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
SKILLS = (
    "skill-architect",
    "prompt-auditor",
    "prompt-translator",
    "knowledge-navigator",
    "deep-image-inspection",
)
VALIDATOR_PATH = ROOT / "skill-architect" / "scripts" / "validate_skill.py"


def load_validator():
    spec = importlib.util.spec_from_file_location("skill_validator", VALIDATOR_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load validator: {VALIDATOR_PATH}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@contextmanager
def fixture_directory():
    """Create non-secret fixtures under this workspace.

    Windows TemporaryDirectory uses mode 700. Under a capability sandbox this
    can omit inherited grants needed by descendants of that new directory.
    Default-mode directories are sufficient for these non-secret test data.
    """
    root = Path(__file__).resolve().parents[1]
    path = root / "tests" / f".tmp-{uuid.uuid4().hex}"
    path.mkdir()
    try:
        yield path
    finally:
        shutil.rmtree(path, ignore_errors=True)


class EvalContractTests(unittest.TestCase):
    """Check eval declarations and fixtures, not model behaviour."""

    def test_eval_json_is_atomic_and_explicitly_unexecuted(self):
        for skill in SKILLS:
            for name in ("trigger-evals.json", "task-evals.json"):
                with self.subTest(skill=skill, eval=name):
                    path = ROOT / skill / "evals" / name
                    data = json.loads(path.read_text(encoding="utf-8"))
                    self.assertIsInstance(data, dict)
                    self.assertEqual(data.get("skill"), skill)
                    self.assertEqual(data.get("evaluation_status"), "unexecuted_draft")
                    cases = data.get("cases")
                    self.assertIsInstance(cases, list)
                    self.assertTrue(cases)
                    ids = [case.get("id") for case in cases if isinstance(case, dict)]
                    self.assertEqual(len(ids), len(set(ids)), f"Duplicate ids in {path}")
                    for case in cases:
                        self.assertIsInstance(case, dict)
                        self.assertIsInstance(case.get("id"), str)
                        self.assertIsInstance(case.get("prompt"), str)
                        self.assertTrue(case["prompt"].strip())
                        if name.startswith("trigger"):
                            self.assertIsInstance(case.get("expected_trigger"), bool)
                        else:
                            for key in ("critical_assertions", "critical_failures"):
                                values = case.get(key)
                                self.assertIsInstance(values, list, f"{path}: {case['id']}.{key}")
                                self.assertTrue(values, f"{path}: {case['id']}.{key} cannot be empty")
                                self.assertTrue(all(isinstance(item, str) and item.strip() for item in values))
                            # Older cases may use expectations as their sole summary;
                            # new cases need not repeat critical assertions redundantly.
                            if "expectations" in case:
                                self.assertIsInstance(case["expectations"], list)

    def test_visual_tasks_bind_real_png_assets_and_ground_truth(self):
        path = ROOT / "deep-image-inspection" / "evals" / "task-evals.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        bound_assets = []
        for case in data["cases"]:
            assets = case.get("assets", [])
            self.assertIsInstance(assets, list)
            if not assets:
                continue
            self.assertIn("ground_truth", case, f"Missing ground truth: {case['id']}")
            for asset in assets:
                self.assertIsInstance(asset, dict)
                relative = asset.get("path")
                self.assertIsInstance(relative, str)
                asset_path = ROOT / "deep-image-inspection" / relative
                self.assertTrue(asset_path.is_file(), f"Missing image: {relative}")
                self.assertEqual(asset_path.suffix.lower(), ".png")
                self.assertGreater(asset_path.stat().st_size, 50)
                self.assertIn("role", asset)
                bound_assets.append(relative)
        self.assertGreaterEqual(len(set(bound_assets)), 3, "Need small but genuine visual regression fixtures")


class ValidatorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.validator = load_validator()

    def write_skill(self, parent: Path, text: str | None = None, evals: bool = True) -> Path:
        skill = parent / "example-skill"
        (skill / "evals").mkdir(parents=True)
        if text is None:
            text = """---
name: example-skill
description: Example utility for testing. Do NOT use for direct execution.
---

# Example skill

Observe the input contract and return the requested result.
"""
        (skill / "SKILL.md").write_text(text, encoding="utf-8")
        if evals:
            trigger = {
                "skill": "example-skill",
                "evaluation_status": "unexecuted_draft",
                "cases": [
                    {"id": "positive", "prompt": "Use this utility.", "expected_trigger": True},
                    {"id": "negative-1", "prompt": "Run the underlying task.", "expected_trigger": False},
                    {"id": "negative-2", "prompt": "Draft a prompt.", "expected_trigger": False},
                    {"id": "negative-3", "prompt": "Explain this concept.", "expected_trigger": False},
                ],
            }
            task = {
                "skill": "example-skill",
                "evaluation_status": "unexecuted_draft",
                "cases": [{
                    "id": "task-1",
                    "prompt": "Use the example on supplied data.",
                    "expectations": ["Returns the requested result."],
                    "critical_assertions": ["Preserves the supplied contract."],
                    "critical_failures": ["Fabricates missing input."],
                }],
            }
            (skill / "evals" / "trigger-evals.json").write_text(json.dumps(trigger), encoding="utf-8")
            (skill / "evals" / "task-evals.json").write_text(json.dumps(task), encoding="utf-8")
        return skill

    def validate(self, skill: Path, tier: str = "standard"):
        return self.validator.validate_skill(skill, tier=tier)

    def test_current_skills_have_honest_structural_status(self):
        for skill in SKILLS:
            with self.subTest(skill=skill):
                result = self.validate(ROOT / skill)
                self.assertTrue(result.get("structural_ok"), result)
                self.assertTrue(result.get("ok"), "Backward-compatible structural result missing")
                self.assertIsNone(result.get("release_ready"), "Structure must not imply release readiness")
                self.assertEqual(result.get("evaluation_status"), "unexecuted_draft")
                self.assertEqual(result.get("errors"), [])

    def test_light_does_not_require_persistent_eval_files(self):
        with fixture_directory() as directory:
            result = self.validate(self.write_skill(Path(directory), evals=False), tier="light")
            self.assertTrue(result["structural_ok"], result)
            self.assertIsNone(result["release_ready"])

    def test_null_and_scalar_json_never_crashes_the_validator(self):
        for invalid in (None, [], "text", 42):
            with self.subTest(invalid=invalid), fixture_directory() as directory:
                skill = self.write_skill(Path(directory))
                (skill / "evals" / "trigger-evals.json").write_text(json.dumps(invalid), encoding="utf-8")
                result = self.validate(skill)
                self.assertFalse(result["structural_ok"])
                self.assertTrue(result["errors"])

    def test_scalar_cases_and_bad_types_are_reported(self):
        bad_cases = [
            ["text"],
            [{"id": "x", "prompt": None, "expected_trigger": "yes"}],
            [{"id": "same", "prompt": "A", "expected_trigger": True},
             {"id": "same", "prompt": "B", "expected_trigger": True}],
        ]
        for cases in bad_cases:
            with self.subTest(cases=cases), fixture_directory() as directory:
                skill = self.write_skill(Path(directory))
                path = skill / "evals" / "trigger-evals.json"
                data = json.loads(path.read_text(encoding="utf-8"))
                data["cases"] = cases
                path.write_text(json.dumps(data), encoding="utf-8")
                result = self.validate(skill)
                self.assertFalse(result["structural_ok"])
                self.assertTrue(result["errors"])

    def test_duplicate_frontmatter_keys_are_rejected(self):
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory), """---
name: example-skill
name: another-name
description: Utility. Do NOT use directly.
---

Body.
""")
            result = self.validate(skill)
            self.assertFalse(result["structural_ok"])
            self.assertTrue(any("duplicate" in message.lower() for message in result["errors"]), result)

    def test_missing_pointer_and_escape_are_not_accepted(self):
        for pointer in ("`references/missing.md`", "[outside](../outside.md)"):
            with self.subTest(pointer=pointer), fixture_directory() as directory:
                skill = self.write_skill(Path(directory), """---
name: example-skill
description: Utility. Do NOT use directly.
---

Read POINTER.
""".replace("POINTER", pointer))
                result = self.validate(skill)
                self.assertFalse(result["structural_ok"], result)
                self.assertTrue(any("pointer" in message.lower() or "contain" in message.lower() or "directory" in message.lower() for message in result["errors"]), result)

    def test_line_count_is_a_budget_warning_not_correctness(self):
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory))
            (skill / "SKILL.md").write_text(
                (skill / "SKILL.md").read_text(encoding="utf-8") + "\n".join(f"Example policy {i}." for i in range(170)),
                encoding="utf-8",
            )
            result = self.validate(skill)
            self.assertTrue(result["structural_ok"], result)
            self.assertTrue(result["warnings"])

    def test_legacy_and_canonical_task_oracles_are_both_accepted(self):
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory))
            path = skill / "evals" / "task-evals.json"
            data = json.loads(path.read_text(encoding="utf-8"))
            data["cases"] = [
                {
                    "id": "legacy",
                    "prompt": "Legacy case.",
                    "expectations": ["Preserves the contract."],
                },
                {
                    "id": "canonical",
                    "prompt": "Canonical case.",
                    "critical_assertions": ["Preserves the contract."],
                    "critical_failures": ["Fabricates evidence."],
                },
            ]
            path.write_text(json.dumps(data), encoding="utf-8")
            result = self.validate(skill)
            self.assertTrue(result["structural_ok"], result)

    def test_cli_does_not_print_unqualified_pass(self):
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory))
            output = io.StringIO()
            argv = ["validate_skill.py", str(skill), "--tier", "standard"]
            with mock.patch.object(self.validator.sys, "argv", argv), redirect_stdout(output):
                exit_code = self.validator.main()
            self.assertEqual(exit_code, 0)
            self.assertIn("STRUCTURE", output.getvalue().upper())
            self.assertNotIn("[PASS]", output.getvalue())


if __name__ == "__main__":
    unittest.main()
