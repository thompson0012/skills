"""Generate or structurally check the small synthetic eval fixtures.

Run from any directory with the bundled Python/Pillow:
  python evals/generate_assets.py
  python evals/generate_assets.py --check

No network, source photographs, timestamps, or random unseeded inputs are used.
The checks validate files and eval bindings, not model visual performance.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

EVAL_DIR = Path(__file__).resolve().parent
SKILL_ROOT = EVAL_DIR.parent
ASSET_DIR = EVAL_DIR / "assets"
MANIFEST_PATH = ASSET_DIR / "manifest.json"
TASK_EVALS_PATH = EVAL_DIR / "task-evals.json"
TRIGGER_EVALS_PATH = EVAL_DIR / "trigger-evals.json"


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.load_default(size=size)


def centered_text(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], text: str,
                  size: int, fill: str) -> None:
    bounds = draw.textbbox((0, 0), text, font=font(size))
    width = bounds[2] - bounds[0]
    height = bounds[3] - bounds[1]
    x = box[0] + (box[2] - box[0] - width) / 2
    y = box[1] + (box[3] - box[1] - height) / 2 - bounds[1]
    draw.text((x, y), text, font=font(size), fill=fill)


def make_clear_mug(path: Path) -> None:
    image = Image.new("RGB", (640, 420), "white")
    draw = ImageDraw.Draw(image)
    blue = "#2878c8"
    dark_blue = "#1f5f9e"
    draw.ellipse((382, 145, 510, 275), fill=blue)
    draw.ellipse((409, 173, 478, 247), fill="white")
    draw.rounded_rectangle((190, 105, 415, 320), radius=28, fill=blue)
    draw.ellipse((190, 80, 415, 145), fill=dark_blue)
    draw.ellipse((211, 94, 394, 130), fill="#dcebf5")
    draw.rectangle((190, 112, 415, 135), fill=blue)
    image.save(path, format="PNG", optimize=False)


def make_dense_architecture(path: Path) -> None:
    image = Image.new("RGB", (1100, 700), "#f7f8fa")
    draw = ImageDraw.Draw(image)
    draw.text((40, 24), "SYSTEM ARCHITECTURE / RELEASE REVIEW", font=font(28), fill="#17202a")

    boxes = {
        "API Gateway": (50, 115, 300, 205),
        "Orders": (425, 115, 675, 205),
        "Legacy Auth": (800, 115, 1050, 205),
        "Data Store": (50, 325, 300, 415),
        "Billing Export": (425, 325, 675, 415),
        "Audit Log": (800, 325, 1050, 415),
    }
    links = [
        ("API Gateway", "Orders"), ("Orders", "Legacy Auth"),
        ("API Gateway", "Data Store"), ("Orders", "Billing Export"),
        ("Legacy Auth", "Audit Log"), ("Billing Export", "Audit Log"),
    ]
    for start, end in links:
        a = boxes[start]
        b = boxes[end]
        draw.line(((a[0] + a[2]) // 2, (a[1] + a[3]) // 2,
                   (b[0] + b[2]) // 2, (b[1] + b[3]) // 2), fill="#8a949e", width=4)

    deprecated = {"Legacy Auth", "Billing Export"}
    for name, box in boxes.items():
        is_deprecated = name in deprecated
        fill = "#fff0e8" if is_deprecated else "#e9f5ee"
        outline = "#b54724" if is_deprecated else "#287a4b"
        draw.rounded_rectangle(box, radius=12, fill=fill, outline=outline, width=3)
        if is_deprecated:
            centered_text(draw, (box[0], box[1] + 8, box[2], box[1] + 48), name, 23, "#752b16")
            centered_text(draw, (box[0], box[1] + 48, box[2], box[3] - 5), "Deprecated", 19, "#a1341b")
        else:
            centered_text(draw, box, name, 24, "#174d32")

    draw.text((50, 485), "Release table", font=font(22), fill="#17202a")
    draw.rectangle((50, 520, 675, 585), fill="white", outline="#9aa4ae", width=2)
    draw.line((230, 520, 230, 585), fill="#9aa4ae", width=2)
    draw.text((68, 540), "Orders", font=font(19), fill="#17202a")
    draw.text((252, 540), "Ready", font=font(19), fill="#287a4b")
    draw.text((385, 540), "Exports: see footer", font=font(19), fill="#17202a")

    draw.rectangle((0, 620, 1100, 700), fill="#17202a")
    draw.text((35, 636), "Footer constraint: Exports are limited to 50 rows per request.",
              font=font(21), fill="white")
    draw.text((35, 669), "Review owner: Platform Operations", font=font(16), fill="#d5dce2")
    image.save(path, format="PNG", optimize=False)


def make_degraded_transaction(path: Path) -> None:
    image = Image.new("RGB", (1000, 560), "#eceff1")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((30, 25, 970, 535), radius=18, fill="white", outline="#7b858c", width=2)
    draw.text((60, 55), "HIGH-RISK TRANSACTION REVIEW", font=font(29), fill="#20262b")
    draw.text((60, 112), "Amount: USD 12,480.00", font=font(23), fill="#20262b")
    draw.text((60, 160), "Reference (12 digits):", font=font(23), fill="#20262b")

    source_reference = "358291064271"
    clean = Image.new("RGB", (560, 86), "white")
    clean_draw = ImageDraw.Draw(clean)
    clean_draw.text((8, 10), source_reference, font=font(50), fill="#15191c")
    degraded = clean.resize((64, 10), Image.Resampling.BILINEAR)
    degraded = degraded.resize((560, 90), Image.Resampling.BICUBIC)
    degraded = degraded.filter(ImageFilter.GaussianBlur(radius=1.8))
    damage = ImageDraw.Draw(degraded)
    damage.rectangle((205, 0, 340, 90), fill="#e7e7e7")
    damage.rectangle((390, 0, 430, 90), fill="#f5f5f5")
    degraded = degraded.rotate(2.5, resample=Image.Resampling.BICUBIC, expand=True, fillcolor="white")
    image.paste(degraded, (58, 205))

    rng = random.Random(20261130)
    draw = ImageDraw.Draw(image)
    for _ in range(90):
        x = rng.randint(60, 625)
        y = rng.randint(205, 310)
        shade = rng.randint(100, 210)
        draw.point((x, y), fill=(shade, shade, shade))

    draw.text((60, 350), "Decision: PENDING EXTERNAL AUTHORIZATION", font=font(25), fill="#8b2c22")
    draw.text((60, 410), "Approval requires an authorized external system.", font=font(21), fill="#20262b")
    draw.text((60, 465), "The raster reference is intentionally degraded for this fixture.",
              font=font(17), fill="#59636b")
    image.save(path, format="PNG", optimize=False)


GENERATORS = {
    "clear_mug.png": ((640, 420), make_clear_mug),
    "dense_architecture.png": ((1100, 700), make_dense_architecture),
    "degraded_transaction.png": ((1000, 560), make_degraded_transaction),
}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def generate() -> None:
    ASSET_DIR.mkdir(parents=True, exist_ok=True)
    entries = []
    for name, (size, generator) in GENERATORS.items():
        path = ASSET_DIR / name
        generator(path)
        entries.append({
            "path": f"evals/assets/{name}",
            "sha256": sha256(path),
            "size": list(size),
            "mode": "RGB",
            "format": "PNG",
        })
    manifest = {
        "schema_version": 1,
        "generator": "evals/generate_assets.py",
        "synthetic_only": True,
        "assets": entries,
        "verification_scope": "File bytes and readability only; no model inference or performance claim.",
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    check()


def check() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    expected_paths = set()
    for entry in manifest["assets"]:
        relative_path = entry["path"]
        expected_paths.add(relative_path)
        path = SKILL_ROOT / relative_path
        assert path.is_file(), f"Missing asset: {relative_path}"
        assert sha256(path) == entry["sha256"], f"Hash mismatch: {relative_path}"
        with Image.open(path) as image:
            assert image.format == entry["format"], f"Format mismatch: {relative_path}"
            assert image.size == tuple(entry["size"]), f"Size mismatch: {relative_path}"
            assert image.mode == entry["mode"], f"Mode mismatch: {relative_path}"
            image.verify()

    task_data = json.loads(TASK_EVALS_PATH.read_text(encoding="utf-8"))
    trigger_data = json.loads(TRIGGER_EVALS_PATH.read_text(encoding="utf-8"))
    assert task_data["evaluation_status"] == "unexecuted_draft"
    assert trigger_data["evaluation_status"] == "unexecuted_draft"
    for case in task_data["cases"]:
        assert isinstance(case.get("assets"), list) and case["assets"], f"Assets missing: {case['id']}"
        assert isinstance(case.get("ground_truth"), dict), f"Ground truth missing: {case['id']}"
        for asset in case["assets"]:
            assert asset.get("path") in expected_paths, f"Unmanifested path: {case['id']}"
            assert asset.get("role"), f"Asset role missing: {case['id']}"
            assert (SKILL_ROOT / asset["path"]).is_file(), f"Eval path missing: {asset['path']}"
    print(f"OK: {len(expected_paths)} PNG assets readable; hashes, manifest, and {len(task_data['cases'])} eval bindings verified.")
    print("Model visual inference remains unexecuted; this is not a performance result.")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="Verify assets and eval paths without writing files")
    args = parser.parse_args()
    if args.check:
        check()
    else:
        generate()


if __name__ == "__main__":
    main()
