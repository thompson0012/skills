"""Structural and fixture-contract checks for the public Agent Skills.

These tests deliberately do not claim to evaluate model quality, trigger
recall, visual accuracy, or learning outcomes.  Those require a model runner
and a paired no-skill/skill-enabled protocol outside this static test suite.
"""
from __future__ import annotations

import importlib.util
import io
import json
import re
import shutil
import unittest
import uuid
from contextlib import contextmanager, redirect_stdout
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
SKILLS = (
    "adversarial-verifier",
    "design-architect",
    "skill-architect",
    "prompt-auditor",
    "prompt-translator",
    "pipeline-architect",
    "workflow-orchestrator",
    "knowledge-navigator",
    "plain-explainer",
    "deep-image-inspection",
    "taste-calibrator",
    "vibe-eval",
)
VALIDATOR_PATH = ROOT / "harness" / "validate_skill.py"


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

    def test_eval_json_is_atomic_and_status_is_backed_by_a_run(self):
        for skill in SKILLS:
            for name in ("trigger-evals.json", "task-evals.json"):
                with self.subTest(skill=skill, eval=name):
                    path = ROOT / skill / "evals" / name
                    data = json.loads(path.read_text(encoding="utf-8"))
                    self.assertIsInstance(data, dict)
                    self.assertEqual(data.get("skill"), skill)
                    status = data.get("evaluation_status")
                    self.assertIn(status, ("unexecuted_draft", "executed"))
                    if status == "executed":
                        run = data.get("latest_run")
                        self.assertIsInstance(run, str)
                        self.assertTrue(run.startswith("evals/runs/"), run)
                        self.assertTrue((ROOT / skill / run).is_file(), f"Missing run record {run}")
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
                            self.assertNotIn("consulting_route", case, "Use the 'consult' list")
                            if "consult" in case:
                                self.assertTrue(set(case["consult"]) <= set(SKILLS), case["consult"])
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

    def test_lifecycle_states_use_one_spelling(self):
        canonical = {"unexecuted_candidate", "inconclusive+next_probe", "executed_retain_or_repair", "approved_removal"}
        variant = re.compile(r"executed-retain-or-repair|inconclusive_next_probe|unexecuted-candidate|approved-removal")
        for path in sorted(ROOT.glob("*/**/*")):
            if path.suffix in (".md", ".json") and ".git" not in path.parts and "runs" not in path.parts:
                with self.subTest(path=path.relative_to(ROOT).as_posix()):
                    # Category ids are identifiers, not lifecycle tokens.
                    text = re.sub(r'"category":\s*"[^"]*"', "", path.read_text(encoding="utf-8"))
                    self.assertIsNone(variant.search(text))
        standard_path = ROOT / "standards" / "lifecycle-states.md"
        standard_text = standard_path.read_text(encoding="utf-8")
        for token in canonical:
            self.assertIn(token, standard_text, "standards/lifecycle-states.md is the canonical source of lifecycle states")

    def test_embedded_standards_match_canonical_verbatim(self):
        block_re = re.compile(
            r"(<!-- standard:([a-z0-9-]+) v\d+ -->\n.*?\n<!-- /standard:\2 -->)",
            re.DOTALL,
        )
        canonical_blocks: dict[str, str] = {}
        for std_file in sorted((ROOT / "standards").glob("*.md")):
            matches = block_re.findall(std_file.read_text(encoding="utf-8"))
            self.assertEqual(len(matches), 1, f"{std_file} must define exactly one standard block")
            full_block, name = matches[0]
            canonical_blocks[name] = full_block
        self.assertIn("lifecycle-states", canonical_blocks)

        embedded_sites: dict[str, list[str]] = {name: [] for name in canonical_blocks}
        for skill in SKILLS:
            for doc in [ROOT / skill / "SKILL.md"] + sorted((ROOT / skill / "references").glob("*.md")):
                text = doc.read_text(encoding="utf-8")
                rel = doc.relative_to(ROOT).as_posix()
                for full_block, name in block_re.findall(text):
                    self.assertIn(name, canonical_blocks, f"{rel} embeds unknown standard '{name}'")
                    self.assertEqual(
                        full_block,
                        canonical_blocks[name],
                        f"{rel} embedded standard '{name}' drifted from standards/{name}.md",
                    )
                    embedded_sites[name].append(rel)
        self.assertEqual(
            sorted(embedded_sites["lifecycle-states"]),
            [
                "prompt-auditor/references/audit-rubric.md",
                "skill-architect/references/eval-and-compression.md",
            ],
        )
        self.assertEqual(
            sorted(embedded_sites["risk-tiers"]),
            [
                "prompt-translator/references/lifecycle-architecture.md",
                "skill-architect/references/design-and-risk.md",
            ],
        )

    def test_capability_delta_cases_exist_for_every_skill(self):
        for skill in SKILLS:
            with self.subTest(skill=skill):
                data = json.loads((ROOT / skill / "evals" / "task-evals.json").read_text(encoding="utf-8"))
                categories = [case.get("category", "") for case in data["cases"]]
                self.assertTrue(any(c.startswith("capability_delta_") for c in categories), categories)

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

    def test_skills_are_shell_free_and_standalone(self):
        forbidden_runtime_tokens = (
            "run_evals.py",
            "validate_skill.py",
            "image_tools.py",
            "check_overview.py",
            "scripts/",
            "python3 ",
            "python ",
            "pip install",
            "README.md",
        )
        for skill in SKILLS:
            skill_dir = ROOT / skill
            with self.subTest(skill=skill):
                self.assertFalse(
                    (skill_dir / "scripts").exists(),
                    f"{skill} must not ship a runtime scripts/ directory; put eval tooling under evals/ or harness/.",
                )
                doc_paths = [skill_dir / "SKILL.md"] + sorted((skill_dir / "references").glob("*.md"))
                siblings = [other for other in SKILLS if other != skill]
                for path in doc_paths:
                    text = path.read_text(encoding="utf-8")
                    rel = path.relative_to(ROOT).as_posix()
                    for sibling in siblings:
                        self.assertNotIn(
                            sibling,
                            text,
                            f"{rel} has a cross-skill dependency on sibling '{sibling}'.",
                        )
                    for token in forbidden_runtime_tokens:
                        self.assertNotIn(
                            token,
                            text,
                            f"{rel} must stay shell-free and harness-independent (found {token!r}).",
                        )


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
            self.write_provenance(skill)
        return skill

    def write_provenance(self, skill: Path, sections: list[dict] | None = None) -> None:
        if sections is None:
            text = (skill / "SKILL.md").read_text(encoding="utf-8")
            sections = [
                {"heading": heading, "class": "DEFAULT", "basis": "Test fixture.",
                 "tuned_on_model": "unknown", "evidence": "none executed"}
                for heading in self.validator.section_headings(text)
            ]
        data = {"skill": skill.name, "classified_on": "2026-12-01", "classified_by": "test", "sections": sections}
        (skill / "evals" / "provenance.json").write_text(json.dumps(data), encoding="utf-8")

    def edit_json(self, path: Path, **changes) -> None:
        data = json.loads(path.read_text(encoding="utf-8"))
        data.update(changes)
        path.write_text(json.dumps(data), encoding="utf-8")

    def validate(self, skill: Path, tier: str = "standard"):
        return self.validator.validate_skill(skill, tier=tier)

    def test_current_skills_have_honest_structural_status(self):
        for skill in SKILLS:
            with self.subTest(skill=skill):
                result = self.validate(ROOT / skill)
                self.assertTrue(result.get("structural_ok"), result)
                self.assertTrue(result.get("ok"), "Backward-compatible structural result missing")
                self.assertIsNone(result.get("release_ready"), "Structure must not imply release readiness")
                self.assertIn(result.get("evaluation_status"), ("unexecuted_draft", "executed"))
                self.assertEqual(result.get("errors"), [])

    def test_status_is_reported_from_the_eval_files(self):
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory))
            for name in ("trigger-evals.json", "task-evals.json"):
                self.edit_json(skill / "evals" / name, evaluation_status="executed")
            result = self.validate(skill)
            self.assertFalse(result["structural_ok"], "executed needs a latest_run record")

            (skill / "evals" / "runs").mkdir()
            (skill / "evals" / "runs" / "r1.json").write_text("{}", encoding="utf-8")
            for name in ("trigger-evals.json", "task-evals.json"):
                self.edit_json(skill / "evals" / name, latest_run="evals/runs/r1.json")
            result = self.validate(skill)
            self.assertTrue(result["structural_ok"], result)
            self.assertEqual(result["evaluation_status"], "executed")
            self.assertIsNone(result["release_ready"])

            self.edit_json(skill / "evals" / "task-evals.json", evaluation_status="unexecuted_draft")
            self.assertEqual(self.validate(skill)["evaluation_status"], "mixed")

            self.edit_json(skill / "evals" / "task-evals.json", evaluation_status="looks_good")
            self.assertFalse(self.validate(skill)["structural_ok"])

    def test_latest_run_cannot_escape_the_runs_folder(self):
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory))
            self.edit_json(skill / "evals" / "task-evals.json", evaluation_status="executed",
                           latest_run="evals/runs/../../SKILL.md")
            self.assertFalse(self.validate(skill)["structural_ok"])

    def test_provenance_must_match_sections(self):
        text = """---
name: example-skill
description: Utility. For prompts, use prompt-translator.
---

# Example

## Contracts

Keep the contract.

```text
## Not a heading inside a fence
```

## Defaults

Do the work.
"""
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory), text)
            self.assertTrue(self.validate(skill)["structural_ok"])
            self.assertEqual(self.validator.section_headings(text), ["Contracts", "Defaults"])

            entry = {"basis": "x", "tuned_on_model": "unknown", "evidence": "none executed"}
            cases = {
                "missing section": [{"heading": "Contracts", "class": "SPEC", **entry}],
                "extra section": [{"heading": h, "class": "SPEC", **entry} for h in ("Contracts", "Defaults", "Gone")],
                "bad class": [{"heading": "Contracts", "class": "HYPOTHESIS", **entry},
                              {"heading": "Defaults", "class": "DEFAULT", **entry}],
                "COMP without model": [{"heading": "Contracts", "class": "SPEC", **entry},
                                       {"heading": "Defaults", "class": "COMP", **entry}],
            }
            for label, sections in cases.items():
                with self.subTest(label):
                    self.write_provenance(skill, sections)
                    self.assertFalse(self.validate(skill)["structural_ok"], label)

            (skill / "evals" / "provenance.json").unlink()
            self.assertFalse(self.validate(skill)["structural_ok"], "standard tier requires provenance")
            self.assertTrue(self.validate(skill, tier="light")["structural_ok"])

    def test_description_boundary_accepts_redirects_and_rejects_none(self):
        template = "---\nname: example-skill\ndescription: DESC\n---\n\nBody.\n"
        accepted = (
            "Drafts prompts. For an existing prompt, use prompt-auditor.",
            "Inspects images. Not for text-only tasks.",
        )
        rejected = ("Drafts prompts for any purpose.", "Drafts prompts. " + "x" * 1100 + " Not for code.")
        for desc in accepted + rejected:
            with self.subTest(desc=desc[:40]), fixture_directory() as directory:
                skill = self.write_skill(Path(directory), template.replace("DESC", desc))
                self.assertEqual(self.validate(skill)["structural_ok"], desc in accepted)

    def test_deterministic_check_scripts_must_exist_inside_allowed_dirs(self):
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory))
            path = skill / "evals" / "task-evals.json"
            data = json.loads(path.read_text(encoding="utf-8"))
            for script, ok in (
                ("evals/checks/check.py", False),
                ("../check.py", False),
                ("evals/checks/check.py", True),
                ("scripts/legacy.py", True),
            ):
                with self.subTest(script=script, ok=ok):
                    if ok:
                        target = skill / script
                        target.parent.mkdir(parents=True, exist_ok=True)
                        target.write_text("", encoding="utf-8")
                    data["cases"][0]["deterministic_checks"] = [{"script": script, "args": ["--x"]}]
                    path.write_text(json.dumps(data), encoding="utf-8")
                    self.assertEqual(self.validate(skill)["structural_ok"], ok)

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

    def test_open_standard_frontmatter_fields_and_host_extension_warning(self):
        text = """---
name: example-skill
description: Utility for testing. Not for direct execution.
license: Apache-2.0
compatibility: Requires network access
allowed-tools: Read Grep
metadata:
  author: example-org
  version: "3.0"
---

# Example

## Rules

Keep the contract.
"""
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory), text)
            fm = self.validator.parse_frontmatter(text)
            self.assertEqual(fm["license"], "Apache-2.0")
            self.assertEqual(fm["metadata"], {"author": "example-org", "version": "3.0"})
            result = self.validate(skill)
            self.assertTrue(result["structural_ok"], result)

        host_text = """---
name: example-skill
description: Human-only utility summary.
disable-model-invocation: true
---

# Example

## Rules

Keep the contract.
"""
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory), host_text)
            result = self.validate(skill)
            self.assertTrue(result["structural_ok"], result)
            self.assertTrue(any("host extension" in w.lower() for w in result["warnings"]), result)

        bad_meta = """---
name: example-skill
description: Utility. Not for direct execution.
metadata:
  version: 3.0
---

Body.
"""
        with self.assertRaises(self.validator.FrontmatterError):
            self.validator.parse_frontmatter(bad_meta)

        bad_compat = "---\nname: example-skill\ndescription: Utility. Not for direct execution.\ncompatibility: " + ("x" * 501) + "\n---\n\nBody.\n"
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory), bad_compat)
            self.assertFalse(self.validate(skill)["structural_ok"])

    def test_provenance_guards_and_retire_when_validation(self):
        text = """---
name: example-skill
description: Utility. Not for direct execution.
---

# Example

## Contracts

Keep the contract.

## Defaults

Do the work.
"""
        with fixture_directory() as directory:
            skill = self.write_skill(Path(directory), text)
            base = {"basis": "x", "tuned_on_model": "unknown", "evidence": "none executed"}
            good = [
                {"heading": "Contracts", "class": "SPEC", **base, "guards": ["task-1"], "retire_when": "owner revokes"},
                {"heading": "Defaults", "class": "DEFAULT", **base, "guards": ["task-1"], "retire_when": "ablation passes"},
            ]
            self.write_provenance(skill, good)
            result = self.validate(skill)
            self.assertTrue(result["structural_ok"], result)

            bad_cases = {
                "unknown guard id": [
                    {"heading": "Contracts", "class": "SPEC", **base, "guards": ["task-1"], "retire_when": "owner revokes"},
                    {"heading": "Defaults", "class": "DEFAULT", **base, "guards": ["task-999"], "retire_when": "ablation passes"},
                ],
                "empty DEFAULT guards": [
                    {"heading": "Contracts", "class": "SPEC", **base, "guards": ["task-1"], "retire_when": "owner revokes"},
                    {"heading": "Defaults", "class": "DEFAULT", **base, "guards": [], "retire_when": "ablation passes"},
                ],
                "blank retire_when": [
                    {"heading": "Contracts", "class": "SPEC", **base, "guards": ["task-1"], "retire_when": ""},
                    {"heading": "Defaults", "class": "DEFAULT", **base, "guards": ["task-1"], "retire_when": "ablation passes"},
                ],
            }
            for label, sections in bad_cases.items():
                with self.subTest(label):
                    self.write_provenance(skill, sections)
                    self.assertFalse(self.validate(skill)["structural_ok"], label)


if __name__ == "__main__":
    unittest.main()
