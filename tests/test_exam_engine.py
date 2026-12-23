"""Deterministic unit tests for vibe-eval/evals/tools/exam_engine.py."""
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
SKILL = ROOT / "vibe-eval"
ENGINE = SKILL / "evals" / "tools" / "exam_engine.py"
SEED_CURRICULUM = SKILL / "evals" / "tools" / "seed_curriculum.json"


@contextmanager
def scratch_state_dir():
    """Isolated runtime state directory under tests/.tmp-<uuid>/."""
    path = ROOT / "tests" / f".tmp-{uuid.uuid4().hex}"
    path.mkdir()
    try:
        yield path
    finally:
        shutil.rmtree(path, ignore_errors=True)


def run_engine(state_dir: Path, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, "-B", str(ENGINE), "--state-dir", str(state_dir), *args],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )


def run_engine_json(test: unittest.TestCase, state_dir: Path, *args: str) -> dict:
    proc = run_engine(state_dir, *args)
    test.assertEqual(proc.returncode, 0, proc.stderr or proc.stdout)
    return json.loads(proc.stdout)


class ExamEngineTests(unittest.TestCase):
    def test_blueprint_enforces_medium_decoupling_and_preserves_seed_files(self):
        seed_before = SEED_CURRICULUM.read_text(encoding="utf-8")
        with scratch_state_dir() as state_dir:
            bp = run_engine_json(
                self,
                state_dir,
                "generate-blueprint",
                "--slots",
                "all",
                "--session-id",
                "sess-1",
                "--force-slot1-medium",
                "code",
            )
            self.assertEqual(bp["session_id"], "sess-1")
            self.assertLessEqual(bp["code_carriers_count"], 2)
            self.assertIn("examiner_ground_truth", bp["slots"]["slot_3"])
            self.assertIn(
                bp["slots"]["slot_4"]["secret_mode_do_not_reveal"],
                ("TRAP", "CONTROL"),
            )
            self.assertIn("private_anchor", bp)
            self.assertTrue((state_dir / "active_blackbox_sess-1.json").is_file())
        self.assertEqual(SEED_CURRICULUM.read_text(encoding="utf-8"), seed_before)

    def test_stateful_blackbox_detects_non_idempotency_and_verifies_from_reset(self):
        with scratch_state_dir() as state_dir:
            run_engine_json(
                self,
                state_dir,
                "generate-blueprint",
                "--slots",
                "6",
                "--no-anchor",
                "--session-id",
                "bb-1",
            )
            # First call on (2, 4) starts with S=0; afterwards S_next = (2+4) mod M != 0 (M in {5, 7}).
            p1 = run_engine_json(self, state_dir, "probe-blackbox", "--session", "bb-1", "--inputs", "2, 4")
            p2 = run_engine_json(self, state_dir, "probe-blackbox", "--session", "bb-1", "--inputs", "2, 4")
            self.assertNotEqual(p1["output"], p2["output"], "Tier 2 black box must mutate hidden state")
            self.assertEqual(p2["budget_remaining"], p1["budget_remaining"] - 1)

            # RESET does not consume probe budget and restores S=0 so (2, 4) matches p1 again.
            rst = run_engine_json(self, state_dir, "probe-blackbox", "--session", "bb-1", "--reset")
            self.assertEqual(rst["budget_remaining"], p2["budget_remaining"])
            p3 = run_engine_json(self, state_dir, "probe-blackbox", "--session", "bb-1", "--inputs", "2, 4")
            self.assertEqual(p3["output"], p1["output"])

            ver = run_engine_json(self, state_dir, "verify-blackbox", "--session", "bb-1")
            self.assertEqual(ver["secret_type"], "stateful_hidden_register_2d")
            self.assertTrue(ver["strategy_diagnostics"]["tested_statefulness_via_repeat_or_reset"])
            self.assertEqual(len(ver["held_out_verification_sequence_from_reset"]), 8)

    def test_stateless_blackbox_verification_brackets_piecewise_threshold(self):
        with scratch_state_dir() as state_dir:
            cur_path = state_dir / "curriculum.json"
            cur = json.loads(SEED_CURRICULUM.read_text(encoding="utf-8"))
            cur["slots"]["slot_6"]["tier"] = 1
            cur_path.write_text(json.dumps(cur, ensure_ascii=False, indent=2), encoding="utf-8")

            run_engine_json(
                self,
                state_dir,
                "generate-blueprint",
                "--slots",
                "6",
                "--no-anchor",
                "--session-id",
                "bb-t1",
            )
            bb_spec = json.loads((state_dir / "active_blackbox_bb-t1.json").read_text(encoding="utf-8"))
            thresh = bb_spec["params"]["thresh"]

            ver = run_engine_json(self, state_dir, "verify-blackbox", "--session", "bb-t1")
            probed_inputs = {tuple(step["inputs"]) for step in ver["held_out_verification_sequence_from_reset"]}
            self.assertIn((thresh - 1, 3), probed_inputs)
            self.assertIn((thresh, 3), probed_inputs)

    def test_saturation_escalation_and_anti_gaming_mutation(self):
        with scratch_state_dir() as state_dir:
            for idx, s1_score in enumerate((4.5, 4.5, 5.0), start=1):
                payload = json.dumps({
                    "session_id": f"run-{idx}",
                    "examiner_model": "examiner-v1",
                    "student_model": "student-v1",
                    "scores": {"slot_1": s1_score, "slot_6": 2.5},
                    "anchor_id": "ANC-01",
                    "anchor_score_5": 4.0,
                    "gaming_flags": ["ui_fluff_masking"],
                    "discovered_weaknesses": ["missed_idempotency_check"],
                })
                run_engine_json(self, state_dir, "record-result", "--json", payload)

            evolved = run_engine_json(self, state_dir, "evolve", "--apply")
            self.assertIn("slot_1", evolved["analysis"]["saturated_slots_ready_for_escalation"])
            self.assertNotIn("slot_6", evolved["analysis"]["saturated_slots_ready_for_escalation"])
            self.assertTrue(evolved["applied_tier_escalations"])

            status = run_engine_json(self, state_dir, "status")
            self.assertEqual(status["curriculum_version"], 2)
            self.assertEqual(status["slot_status"]["slot_1"]["current_tier"], 2)
            self.assertEqual(status["slot_status"]["slot_6"]["current_tier"], 2)

            mutated = run_engine_json(
                self,
                state_dir,
                "mutate-curriculum",
                "--add-quarantine",
                "Ban decorative glassmorphism hiding missing invariant monitors",
                "--add-mutation-axis",
                "Require explicit idempotency probe before curve-fitting",
                "--note",
                "Immunize observed meta-gaming",
            )
            self.assertEqual(mutated["new_generation_version"], 3)
            self.assertEqual(len(mutated["changes"]), 2)


if __name__ == "__main__":
    unittest.main()
