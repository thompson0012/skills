"""Deterministic checks for deep-image-inspection/evals/tools/image_tools.py.

These tests measure the eval-time tool against synthetic fixtures with known ground
truth. They say nothing about how well a model inspects images.
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import unittest
import uuid
from contextlib import contextmanager
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover - environment without Pillow
    Image = None

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "deep-image-inspection"
TOOL = SKILL / "evals" / "tools" / "image_tools.py"
ASSETS = SKILL / "evals" / "assets"
BEFORE = ASSETS / "dashboard_before.png"
AFTER = ASSETS / "dashboard_after.png"


@contextmanager
def scratch_directory():
    """Non-secret outputs under tests/.tmp-<uuid>/, removed afterwards."""
    path = ROOT / "tests" / f".tmp-{uuid.uuid4().hex}"
    path.mkdir()
    try:
        yield path
    finally:
        shutil.rmtree(path, ignore_errors=True)


def run_tool(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, "-B", str(TOOL), *map(str, args)],
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )


def run_json(test: unittest.TestCase, *args: str) -> dict:
    result = run_tool(*args)
    test.assertEqual(result.returncode, 0, result.stderr)
    return json.loads(result.stdout)


def contains(outer: list[int], inner: list[int]) -> bool:
    return outer[0] <= inner[0] and outer[1] <= inner[1] and inner[2] <= outer[2] and inner[3] <= outer[3]


def ground_truth_boxes() -> dict[str, list[int]]:
    data = json.loads((SKILL / "evals" / "task-evals.json").read_text(encoding="utf-8"))
    case = next(case for case in data["cases"] if case["category"] == "capability_delta_visual_diff")
    return {item["id"]: item["box"] for item in case["ground_truth"]["differences"]}


@unittest.skipIf(Image is None, "Pillow is not installed")
class DiffTests(unittest.TestCase):
    def test_dashboard_pair_yields_exactly_the_three_ground_truth_regions(self):
        result = run_json(self, "diff", BEFORE, AFTER)
        truth = ground_truth_boxes()
        self.assertEqual(result["region_count"], 3, result["regions"])
        self.assertEqual(len(truth), 3)
        unmatched = dict(truth)
        for region in result["regions"]:
            matches = [name for name, box in unmatched.items() if contains(box, region["box"])]
            self.assertEqual(len(matches), 1, f"region {region} matches {matches}")
            del unmatched[matches[0]]
        self.assertEqual(unmatched, {})
        self.assertEqual(sum(region["pixels"] for region in result["regions"]), result["changed_pixels"])

    def test_diff_output_is_deterministic(self):
        first = run_tool("diff", BEFORE, AFTER)
        second = run_tool("diff", BEFORE, AFTER)
        self.assertEqual(first.stdout, second.stdout)

    def test_identical_images_report_no_changes(self):
        result = run_json(self, "diff", BEFORE, BEFORE)
        self.assertEqual(result["changed_pixels"], 0)
        self.assertEqual(result["region_count"], 0)
        self.assertEqual(result["regions"], [])

    def test_threshold_above_peak_delta_hides_the_colour_shift(self):
        # The icon shift peaks at 48; the scope note must matter, not decorate.
        result = run_json(self, "diff", BEFORE, AFTER, "--threshold", "49")
        self.assertEqual(result["region_count"], 2)
        self.assertIn("threshold", result["scope"])

    def test_size_mismatch_exits_2_with_a_clear_message(self):
        with scratch_directory() as directory:
            other = directory / "smaller.png"
            Image.new("RGB", (100, 80), "white").save(other)
            result = run_tool("diff", BEFORE, other)
        self.assertEqual(result.returncode, 2)
        self.assertIn("size mismatch", result.stderr)
        self.assertEqual(result.stdout, "")

    def test_mask_and_overlay_are_written_only_where_asked(self):
        with scratch_directory() as directory:
            result = run_json(
                self, "diff", BEFORE, AFTER,
                "--mask", directory / "mask.png", "--overlay", directory / "overlay.png",
            )
            self.assertEqual(sorted(p.name for p in directory.iterdir()), ["mask.png", "overlay.png"])
            with Image.open(directory / "mask.png") as mask:
                self.assertEqual(mask.size, (960, 600))
                self.assertEqual(mask.histogram()[255], result["changed_pixels"])

    def test_output_may_not_overwrite_a_source(self):
        with scratch_directory() as directory:
            source = directory / "a.png"
            shutil.copy(BEFORE, source)
            original = source.read_bytes()
            result = run_tool("diff", source, AFTER, "--overlay", source)
            self.assertEqual(result.returncode, 2)
            self.assertEqual(source.read_bytes(), original)


@unittest.skipIf(Image is None, "Pillow is not installed")
class CropGridInfoTests(unittest.TestCase):
    def test_crop_writes_native_pixels_and_reports_the_source_box(self):
        with scratch_directory() as directory:
            out = directory / "kpi.png"
            result = run_json(self, "crop", BEFORE, "--box", "40,70,247,151", "-o", out)
            self.assertEqual(result["box"], [40, 70, 247, 151])
            self.assertEqual(result["output_size"], [207, 81])
            self.assertIn("adds no source detail", result["note"])
            with Image.open(out) as crop, Image.open(BEFORE) as source:
                self.assertEqual(crop.tobytes(), source.crop((40, 70, 247, 151)).tobytes())

    def test_crop_accepts_fractions_and_scale(self):
        with scratch_directory() as directory:
            out = directory / "half.png"
            result = run_json(self, "crop", BEFORE, "--box", "0.0,0.5,0.5,1.0", "--scale", "2", "-o", out)
            self.assertEqual(result["box"], [0, 300, 480, 600])
            self.assertEqual(result["output_size"], [960, 600])
            self.assertTrue(out.is_file())

    def test_crop_rejects_an_empty_box(self):
        with scratch_directory() as directory:
            result = run_tool("crop", BEFORE, "--box", "50,50,50,90", "-o", directory / "x.png")
            self.assertEqual(result.returncode, 2)
            self.assertEqual(list(directory.iterdir()), [])

    def test_grid_writes_labelled_cells(self):
        with scratch_directory() as directory:
            out = directory / "grid.png"
            result = run_json(self, "grid", BEFORE, "--rows", "3", "--cols", "4", "-o", out)
            self.assertTrue(out.is_file())
            labels = [cell["label"] for cell in result["cells"]]
            self.assertEqual(labels[:5], ["A1", "A2", "A3", "A4", "B1"])
            self.assertEqual(labels[-1], "C4")
            self.assertEqual(result["cells"][0]["box"], [0, 0, 240, 200])
            self.assertEqual(result["cells"][-1]["box"], [720, 400, 960, 600])
            with Image.open(out) as grid:
                self.assertEqual(grid.size, (960, 600))

    def test_info_reports_size_and_hash(self):
        result = run_json(self, "info", BEFORE)
        manifest = json.loads((ASSETS / "manifest.json").read_text(encoding="utf-8"))
        entry = next(item for item in manifest["assets"] if item["path"].endswith("dashboard_before.png"))
        self.assertEqual(result["size"], entry["size"])
        self.assertEqual(result["sha256"], entry["sha256"])
        self.assertEqual(result["format"], "PNG")

    def test_missing_image_exits_2(self):
        result = run_tool("info", ROOT / "tests" / "no-such-image.png")
        self.assertEqual(result.returncode, 2)
        self.assertIn("not found", result.stderr)


if __name__ == "__main__":
    unittest.main()
