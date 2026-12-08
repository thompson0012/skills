"""Tests for harness/run_evals.py using a scripted fake model.

The fake adapter is deterministic, so these tests check the runner's plumbing
(variants, ablation, grading, records), not any model's behaviour.
"""
from __future__ import annotations

import importlib.util
import io
import json
import shutil
import sys
import textwrap
import unittest
import uuid
from contextlib import contextmanager, redirect_stderr, redirect_stdout
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RUNNER_PATH = ROOT / "harness" / "run_evals.py"

SKILL_MD = """---
name: demo-skill
description: Demo skill for runner tests. For prompts, use prompt-translator.
---

# Demo

Intro line.

## Contracts

MARKER_CONTRACT

```text
## Fenced heading stays inside Contracts
```

## Style

MARKER_STYLE
"""

# Answers "GOOD" only when the contract section is loaded; the judge passes GOOD.
FAKE_ADAPTER = textwrap.dedent('''
    import json, sys
    req = json.load(sys.stdin)
    if req["purpose"] == "trigger":
        prompt = req["messages"][-1]["content"]
        skill = "demo-skill" if "demo" in prompt else None
        print(json.dumps({"text": json.dumps({"skill": skill}), "model": "fake-1"}))
    elif req["purpose"] == "judge":
        payload = json.loads(req["messages"][-1]["content"])
        ok = "GOOD" in payload["response"]
        print(json.dumps({"text": json.dumps({
            "assertions": [{"index": a["index"], "pass": ok, "reason": "r"} for a in payload["critical_assertions"]],
            "failures": [{"index": f["index"], "occurred": not ok, "reason": "r"} for f in payload["critical_failures"]],
        })}))
    else:
        system = req["system"] or ""
        print(json.dumps({"text": "GOOD 25" if "MARKER_CONTRACT" in system else "bad 3",
                          "model": "fake-1", "usage": {"total_tokens": 1}}))
''')

CHECK_SCRIPT = "import sys\nsys.exit(0 if '25' in sys.stdin.read() else 1)\n"


def load_runner():
    spec = importlib.util.spec_from_file_location("run_evals", RUNNER_PATH)
    module = importlib.util.module_from_spec(spec)
    sys.modules["run_evals"] = module
    spec.loader.exec_module(module)
    return module


@contextmanager
def workspace():
    path = ROOT / "tests" / f".tmp-{uuid.uuid4().hex}"
    path.mkdir()
    try:
        yield path
    finally:
        shutil.rmtree(path, ignore_errors=True)


def make_skill(root: Path) -> Path:
    skill = root / "demo-skill"
    (skill / "evals" / "checks").mkdir(parents=True)
    (skill / "SKILL.md").write_text(SKILL_MD, encoding="utf-8")
    (skill / "evals" / "checks" / "check.py").write_text(CHECK_SCRIPT, encoding="utf-8")
    task = {"skill": "demo-skill", "evaluation_status": "unexecuted_draft", "cases": [
        {"id": "t1", "prompt": "Do it.", "critical_assertions": ["Says GOOD."], "critical_failures": ["Says bad."],
         "fixtures": {"files": [{"path": "in.txt", "content": "FIXTURE_BODY"}], "note": "extra"}},
        {"id": "t2", "prompt": "Count.", "critical_assertions": ["Says GOOD."], "critical_failures": ["Says bad."],
         "deterministic_checks": [{"script": "evals/checks/check.py", "args": []}]},
    ]}
    trigger = {"skill": "demo-skill", "evaluation_status": "unexecuted_draft", "cases": [
        {"id": "g1", "prompt": "please demo this", "expected_trigger": True},
        {"id": "g2", "prompt": "unrelated", "expected_trigger": False, "expected_route": "direct_execution"},
    ]}
    (skill / "evals" / "task-evals.json").write_text(json.dumps(task), encoding="utf-8")
    (skill / "evals" / "trigger-evals.json").write_text(json.dumps(trigger), encoding="utf-8")
    (skill / "evals" / "provenance.json").write_text(json.dumps({"skill": "demo-skill", "sections": [
        {"heading": "Contracts", "class": "SPEC"}, {"heading": "Style", "class": "DEFAULT"}]}), encoding="utf-8")
    (root / "fake.py").write_text(FAKE_ADAPTER, encoding="utf-8")
    return skill


class RunnerUnitTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.runner = load_runner()

    def test_sections_respect_fences_and_ablation_removes_one(self):
        _, preamble, sections = self.runner.split_skill(SKILL_MD)
        self.assertIn("Intro line.", preamble)
        self.assertEqual([h for h, _ in sections], ["Contracts", "Style"])
        self.assertIn("Fenced heading", sections[0][1])
        body = self.runner.skill_body(SKILL_MD, drop="Contracts")
        self.assertNotIn("MARKER_CONTRACT", body)
        self.assertIn("MARKER_STYLE", body)
        self.assertIn("Intro line.", body)
        with self.assertRaises(self.runner.RunError):
            self.runner.skill_body(SKILL_MD, drop="Nope")

    def test_fixtures_reach_the_model(self):
        case = {"prompt": "Do it.", "history": [{"role": "assistant", "content": "earlier"}],
                "fixtures": {"files": [{"path": "a.md", "content": "BODY"}], "summary": {"x": 1}}}
        messages = self.runner.messages_for(case)
        self.assertEqual(messages[0], {"role": "assistant", "content": "earlier"})
        self.assertIn('<file path="a.md">\nBODY\n</file>', messages[-1]["content"])
        self.assertIn('"summary"', messages[-1]["content"])

    def test_redact_and_extract_json(self):
        redacted = self.runner.redact(["tool", "--api-key", "abc", "--token=xyz", "sk-123", "--model", "m"])
        self.assertEqual(redacted, ["tool", "--api-key", "<redacted>", "--token=<redacted>", "<redacted>", "--model", "m"])
        self.assertEqual(self.runner.extract_json('Sure: {"skill": null} done'), {"skill": None})
        self.assertIsNone(self.runner.extract_json("no json"))

    def test_judgement_must_cover_every_index(self):
        good = {"assertions": [{"index": 0, "pass": True}], "failures": [{"index": 0, "occurred": False}]}
        self.assertNotIn("error", self.runner.parse_judgement(good, 1, 1))
        self.assertIn("error", self.runner.parse_judgement({"assertions": [], "failures": []}, 1, 1))
        self.assertIn("error", self.runner.parse_judgement("text", 1, 1))


class RunnerEndToEndTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.runner = load_runner()

    def run_main(self, argv):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = self.runner.main(argv)
        return code, out.getvalue(), err.getvalue()

    def test_dry_run_plans_without_calling(self):
        with workspace() as root:
            skill = make_skill(root)
            code, out, _ = self.run_main([str(skill), "--dry-run", "--judge", "x"])
            self.assertEqual(code, 0)
            plan = json.loads(out)
            self.assertEqual(plan["variants"], ["none", "full", "minus:Contracts", "minus:Style"])
            self.assertEqual(plan["adapter_calls"], 2 * 4 + 2)
            self.assertEqual(plan["judge_calls"], 8)
            self.assertFalse((skill / "evals" / "runs").exists())

    def test_bad_variant_and_missing_adapter_exit_2(self):
        with workspace() as root:
            skill = make_skill(root)
            self.assertEqual(self.run_main([str(skill), "--variants", "minus:Nope", "--dry-run"])[0], 2)
            self.assertEqual(self.run_main([str(skill)])[0], 2)

    def test_full_run_measures_sections_and_records_status(self):
        with workspace() as root:
            skill = make_skill(root)
            adapter = f'"{sys.executable}" "{root / "fake.py"}"'
            code, out, _ = self.run_main([str(skill), "--adapter", adapter, "--judge", adapter,
                                          "--jobs", "3", "--record-status"])
            self.assertEqual(code, 0)
            record = json.loads(Path(json.loads(out)["run_record"]).read_text(encoding="utf-8"))
            summary = record["summary"]
            self.assertEqual(summary["variants"]["full"]["pass_rate"], 1.0)
            self.assertEqual(summary["variants"]["none"]["pass_rate"], 0.0)
            self.assertEqual(summary["skill_effect"]["cases_helped"], ["t1", "t2"])
            contracts = summary["section_contribution"]["Contracts"]
            style = summary["section_contribution"]["Style"]
            self.assertEqual((contracts["class"], contracts["no_measured_contribution"]), ("SPEC", False))
            self.assertEqual((style["class"], style["no_measured_contribution"]), ("DEFAULT", True))
            self.assertEqual(summary["trigger"]["passed"], 2)

            t1_full = next(s for s in record["task_samples"] if s["case_id"] == "t1" and s["variant"] == "full")
            self.assertEqual(t1_full["verdict"], "pass")
            t2_none = next(s for s in record["task_samples"] if s["case_id"] == "t2" and s["variant"] == "none")
            self.assertFalse(t2_none["deterministic_checks"][0]["passed"])
            self.assertEqual(t2_none["verdict"], "fail")
            self.assertEqual(record["models_reported"], ["fake-1"])

            for name in ("task-evals.json", "trigger-evals.json"):
                data = json.loads((skill / "evals" / name).read_text(encoding="utf-8"))
                self.assertEqual(data["evaluation_status"], "executed")
                self.assertTrue((skill / data["latest_run"]).is_file())

    def test_ungraded_runs_leave_status_unchanged(self):
        with workspace() as root:
            skill = make_skill(root)
            adapter = f'"{sys.executable}" "{root / "fake.py"}"'
            code, _, err = self.run_main([str(skill), "--adapter", adapter, "--evals", "task",
                                          "--variants", "full", "--record-status"])
            self.assertEqual(code, 0)
            self.assertIn("unchanged", err)
            data = json.loads((skill / "evals" / "task-evals.json").read_text(encoding="utf-8"))
            self.assertEqual(data["evaluation_status"], "unexecuted_draft")

    def test_adapter_failure_is_recorded_as_error(self):
        with workspace() as root:
            skill = make_skill(root)
            failing = f'"{sys.executable}" -c "import sys; sys.exit(3)"'
            code, out, _ = self.run_main([str(skill), "--adapter", failing, "--evals", "task", "--variants", "full"])
            self.assertEqual(code, 1)
            record = json.loads(Path(json.loads(out)["run_record"]).read_text(encoding="utf-8"))
            self.assertTrue(all(s["verdict"] == "error" for s in record["task_samples"]))

    def test_guarded_ablation_scope_runs_only_guards_plus_regression_sample(self):
        with workspace() as root:
            skill = make_skill(root)
            task = json.loads((skill / "evals" / "task-evals.json").read_text(encoding="utf-8"))
            task["regression_sample"] = ["t2"]
            task["cases"].append({
                "id": "t3", "prompt": "Third.", "critical_assertions": ["Says GOOD."], "critical_failures": ["Says bad."],
            })
            (skill / "evals" / "task-evals.json").write_text(json.dumps(task), encoding="utf-8")
            prov = {
                "skill": "demo-skill",
                "sections": [
                    {"heading": "Contracts", "class": "SPEC", "guards": ["t1"], "retire_when": "owner revokes"},
                    {"heading": "Style", "class": "DEFAULT", "guards": ["t1"], "retire_when": "ablation passes"},
                ],
            }
            (skill / "evals" / "provenance.json").write_text(json.dumps(prov), encoding="utf-8")

            code, out, _ = self.run_main([
                str(skill), "--evals", "task", "--ablation-scope", "guarded", "--dry-run", "--judge", "x"
            ])
            self.assertEqual(code, 0)
            plan = json.loads(out)
            # none (3) + full (3) + minus:Contracts (t1+t2 = 2) + minus:Style (t1+t2 = 2) = 10
            self.assertEqual(plan["ablation_scope"], "guarded")
            self.assertEqual(plan["adapter_calls"], 10)
            self.assertEqual(plan["judge_calls"], 10)

            adapter = f'"{sys.executable}" "{root / "fake.py"}"'
            code, out, _ = self.run_main([
                str(skill), "--evals", "task", "--ablation-scope", "guarded",
                "--adapter", adapter, "--judge", adapter,
            ])
            self.assertEqual(code, 0)
            record = json.loads(Path(json.loads(out)["run_record"]).read_text(encoding="utf-8"))
            style = record["summary"]["section_contribution"]["Style"]
            self.assertEqual(style["compared_cases"], 2)
            self.assertEqual(style["guards"], ["t1"])
            self.assertEqual(style["retire_when"], "ablation passes")


if __name__ == "__main__":
    unittest.main()
