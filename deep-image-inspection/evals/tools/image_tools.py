#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow"]
# ///
"""Deterministic image measurements for deep-image-inspection evals and offline verification.

Commands:
  info  IMAGE                                   size, mode, format, hash, EXIF orientation
  crop  IMAGE --box x0,y0,x1,y1 [--scale N] -o OUT   native-resolution crop
  grid  IMAGE --rows R --cols C -o OUT          labelled cell overlay (A1, A2, ... B1, ...)
  diff  A B [--threshold T] [--merge PX] [--min-area N] [--mask OUT] [--overlay OUT]
        changed pixels (largest channel delta >= T) grouped into 8-connected
        regions; regions whose boxes overlap are merged, so boxes never nest

Every command prints one JSON object on stdout. Files are written only to the
paths given with -o, --mask, or --overlay. Boxes are half-open pixel boxes
[x0, y0, x1, y1) in the stored image orientation, the same convention as crop.

Crops, upscales, grids, and overlays are views of the same source pixels:
upscaling interpolates existing pixels and adds no source detail, so derived
images are never independent evidence.

Exit codes: 0 success; 2 usage or input error (message on stderr).
Requires Python 3 and Pillow. No network access.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from collections import deque
from pathlib import Path
from typing import Any

try:
    from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, UnidentifiedImageError
except ImportError:  # pragma: no cover - exercised only without Pillow
    sys.stderr.write("error: image_tools.py needs Pillow (pip install Pillow); inspect the image directly instead.\n")
    sys.exit(2)

UPSCALE_NOTE = (
    "A crop is a view of the source pixels. Upscaling interpolates existing pixels "
    "and adds no source detail; the result is not independent evidence."
)
GRID_NOTE = (
    "Grid lines and labels cover some pixels. Use the labels to name locations and "
    "read content from the source image or a crop."
)
DIFF_SCOPE = (
    "Pixel-aligned comparison of the full frame at native resolution. Changes below "
    "the threshold, smaller than min-area, or that leave pixels unchanged are not reported."
)
MAX_SCALE = 16.0
MAX_GRID = 100
MAX_MERGE = 25
MAX_LABEL_PIXELS = 2_000_000
MAX_MERGE_BOXES = 3_000
NONZERO = re.compile(rb"[^\x00]")


class ToolError(Exception):
    """An input or usage problem reported on stderr with exit code 2."""


def _open(path_text: str) -> Image.Image:
    path = Path(path_text)
    if not path.is_file():
        raise ToolError(f"image not found: {path_text}")
    try:
        image = Image.open(path)
        image.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise ToolError(f"cannot read {path_text} as an image: {exc}") from exc
    return image


def _output_path(path_text: str, sources: list[str]) -> Path:
    out = Path(path_text)
    if not out.parent.is_dir():
        raise ToolError(f"output directory does not exist: {out.parent}")
    for source in sources:
        if Path(source).resolve() == out.resolve():
            raise ToolError(f"output {path_text} would overwrite a source image; choose another path")
    if out.suffix.lower() not in Image.registered_extensions():
        raise ToolError(f"unknown image extension for output: {path_text} (use .png)")
    return out


def _save(image: Image.Image, out: Path) -> None:
    if out.suffix.lower() in (".jpg", ".jpeg") and image.mode not in ("RGB", "L"):
        image = image.convert("RGB")
    image.save(out)


def _flatten(image: Image.Image) -> Image.Image:
    """RGB copy; transparent areas are composited on white."""
    if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
        rgba = image.convert("RGBA")
        canvas = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        return Image.alpha_composite(canvas, rgba).convert("RGB")
    return image.convert("RGB")


def _font(size: int) -> ImageFont.ImageFont:
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # Pillow < 10.1 has only the fixed bitmap font
        return ImageFont.load_default()


def _emit(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, ensure_ascii=False, indent=2))


def parse_box(text: str, size: tuple[int, int]) -> tuple[list[int], bool]:
    """Return a pixel box and whether it was given as fractions of the image size."""
    parts = [part.strip() for part in text.split(",")]
    if len(parts) != 4 or not all(parts):
        raise ToolError("--box needs four comma-separated values: x0,y0,x1,y1")
    width, height = size
    if all("." in part for part in parts):
        try:
            values = [float(part) for part in parts]
        except ValueError as exc:
            raise ToolError(f"--box has a non-numeric value: {text}") from exc
        if all(0.0 <= value <= 1.0 for value in values):
            scale = (width, height, width, height)
            return [round(value * axis) for value, axis in zip(values, scale)], True
        raise ToolError("fractional --box values must all be between 0 and 1")
    try:
        return [int(part) for part in parts], False
    except ValueError as exc:
        raise ToolError(
            "--box takes integer pixels, or fractions with a decimal point in all four values "
            "(for example 0.0,0.5,1.0,1.0)"
        ) from exc


def cmd_info(args: argparse.Namespace) -> dict[str, Any]:
    image = _open(args.image)
    path = Path(args.image)
    payload: dict[str, Any] = {
        "command": "info",
        "path": str(path),
        "format": image.format,
        "mode": image.mode,
        "size": list(image.size),
        "frames": getattr(image, "n_frames", 1),
        "has_alpha": image.mode in ("RGBA", "LA", "PA") or "transparency" in image.info,
        "file_bytes": path.stat().st_size,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
    }
    dpi = image.info.get("dpi")
    if dpi:
        payload["dpi"] = [round(float(value), 2) for value in dpi]
    orientation = image.getexif().get(0x0112)
    if orientation and orientation != 1:
        payload["exif_orientation"] = orientation
        payload["note"] = (
            "EXIF orientation is set: viewers may show this image rotated or mirrored. "
            "Coordinates from these tools use the stored orientation."
        )
    return payload


def cmd_crop(args: argparse.Namespace) -> dict[str, Any]:
    image = _open(args.image)
    out = _output_path(args.output, [args.image])
    width, height = image.size
    requested, fractional = parse_box(args.box, image.size)
    x0, y0, x1, y1 = requested
    box = [max(0, x0), max(0, y0), min(width, x1), min(height, y1)]
    if box[2] <= box[0] or box[3] <= box[1]:
        raise ToolError(f"--box {requested} selects no pixels inside the {width}x{height} image")
    if not 1.0 <= args.scale <= MAX_SCALE:
        raise ToolError(f"--scale must be between 1 and {MAX_SCALE:g}")

    view = image.crop(tuple(box))
    if args.scale != 1.0:
        target = (max(1, round(view.width * args.scale)), max(1, round(view.height * args.scale)))
        if view.mode not in ("RGB", "RGBA", "L", "LA"):
            view = view.convert("RGBA")
        view = view.resize(target, Image.Resampling.LANCZOS)
    _save(view, out)

    payload: dict[str, Any] = {
        "command": "crop",
        "source": args.image,
        "source_size": [width, height],
        "box": box,
        "scale": args.scale,
        "output": str(out),
        "output_size": list(view.size),
        "note": UPSCALE_NOTE,
    }
    if fractional:
        payload["box_from_fractions"] = args.box
    if box != requested:
        payload["requested_box"] = requested
        payload["clamped_to_image"] = True
    return payload


def row_label(index: int) -> str:
    """0 -> A, 25 -> Z, 26 -> AA (spreadsheet-style row letters)."""
    label = ""
    index += 1
    while index:
        index, remainder = divmod(index - 1, 26)
        label = chr(ord("A") + remainder) + label
    return label


def cmd_grid(args: argparse.Namespace) -> dict[str, Any]:
    image = _open(args.image)
    out = _output_path(args.output, [args.image])
    for name, value in (("--rows", args.rows), ("--cols", args.cols)):
        if not 1 <= value <= MAX_GRID:
            raise ToolError(f"{name} must be between 1 and {MAX_GRID}")
    width, height = image.size
    if args.rows > height or args.cols > width:
        raise ToolError(f"a {args.rows}x{args.cols} grid has cells smaller than one pixel on a {width}x{height} image")

    xs = [round(col * width / args.cols) for col in range(args.cols + 1)]
    ys = [round(row * height / args.rows) for row in range(args.rows + 1)]
    canvas = _flatten(image)
    draw = ImageDraw.Draw(canvas)
    line_width = max(1, round(min(width, height) / 400))
    for x in xs[1:-1]:
        draw.line((x, 0, x, height - 1), fill=(255, 0, 255), width=line_width)
    for y in ys[1:-1]:
        draw.line((0, y, width - 1, y), fill=(255, 0, 255), width=line_width)

    cell_min = min(width / args.cols, height / args.rows)
    font = _font(int(max(9, min(28, cell_min / 6))))
    cells = []
    for row in range(args.rows):
        for col in range(args.cols):
            label = f"{row_label(row)}{col + 1}"
            box = [xs[col], ys[row], xs[col + 1], ys[row + 1]]
            cells.append({"label": label, "row": row_label(row), "col": col + 1, "box": box})
            left, top, right, bottom = draw.textbbox((box[0] + 3, box[1] + 2), label, font=font)
            draw.rectangle((left - 2, top - 1, right + 2, bottom + 1), fill=(20, 20, 20))
            draw.text((box[0] + 3, box[1] + 2), label, font=font, fill=(255, 255, 255))
    _save(canvas, out)
    return {
        "command": "grid",
        "source": args.image,
        "size": [width, height],
        "rows": args.rows,
        "cols": args.cols,
        "output": str(out),
        "cells": cells,
        "note": GRID_NOTE,
    }


def _comparable(image: Image.Image, with_alpha: bool) -> Image.Image:
    return image.convert("RGBA") if with_alpha else _flatten(image)


def max_channel_delta(a: Image.Image, b: Image.Image) -> Image.Image:
    """Per-pixel largest absolute channel difference as an 'L' image."""
    with_alpha = "A" in a.getbands() or "A" in b.getbands()
    bands = ImageChops.difference(_comparable(a, with_alpha), _comparable(b, with_alpha)).split()
    delta = bands[0]
    for band in bands[1:]:
        delta = ImageChops.lighter(delta, band)
    return delta


def label_regions(mask: Image.Image, merge: int, min_area: int) -> tuple[list[dict[str, Any]] | None, int]:
    """Group changed pixels into 8-connected regions.

    With merge > 0, changed pixels up to `merge` pixels apart join one region
    (the mask is dilated before labelling); boxes and counts still use only the
    changed pixels themselves. Returns None for regions when the joined change
    area is too large to label (usually misaligned or unrelated images).
    """
    width, height = mask.size
    joined = mask.filter(ImageFilter.MaxFilter(2 * merge + 1)) if merge else mask
    if joined.histogram()[255] > MAX_LABEL_PIXELS:
        return None, 0
    joined_data = joined.tobytes()
    labels: dict[int, int] = {}
    next_label = 0
    for match in NONZERO.finditer(joined_data):
        start = match.start()
        if start in labels:
            continue
        next_label += 1
        labels[start] = next_label
        queue = deque([start])
        while queue:
            index = queue.popleft()
            cy, cx = divmod(index, width)
            for ny in (cy - 1, cy, cy + 1):
                if ny < 0 or ny >= height:
                    continue
                base = ny * width
                for nx in (cx - 1, cx, cx + 1):
                    if nx < 0 or nx >= width:
                        continue
                    neighbour = base + nx
                    if joined_data[neighbour] and neighbour not in labels:
                        labels[neighbour] = next_label
                        queue.append(neighbour)

    stats: dict[int, list[int]] = {}
    for match in NONZERO.finditer(mask.tobytes()):
        y, x = divmod(match.start(), width)
        label = labels[match.start()]
        entry = stats.get(label)
        if entry is None:
            stats[label] = [x, y, x, y, 1]
        else:
            entry[0] = min(entry[0], x)
            entry[1] = min(entry[1], y)
            entry[2] = max(entry[2], x)
            entry[3] = max(entry[3], y)
            entry[4] += 1

    boxes = [[x0, y0, x1 + 1, y1 + 1, count] for x0, y0, x1, y1, count in stats.values()]
    boxes = merge_overlapping(boxes, merge)
    regions = []
    ignored = 0
    for x0, y0, x1, y1, count in boxes:
        if count < min_area:
            ignored += 1
            continue
        regions.append({"box": [x0, y0, x1, y1], "pixels": count})
    regions.sort(key=lambda region: (region["box"][1], region["box"][0], region["box"][3], region["box"][2]))
    return regions, ignored


def merge_overlapping(boxes: list[list[int]], gap: int) -> list[list[int]]:
    """Merge boxes that overlap or lie within `gap` px, so no reported box nests in another.

    A removed table row, for example, yields its frame lines and its text as
    separate blobs; merging reports them as one region. Large component counts
    (noisy, unaligned images) skip merging to stay fast.
    """
    if len(boxes) > MAX_MERGE_BOXES:
        return boxes
    merged = [list(box) for box in boxes]
    changed = True
    while changed:
        changed = False
        result: list[list[int]] = []
        for box in sorted(merged):
            for other in result:
                if (box[0] < other[2] + gap and other[0] < box[2] + gap
                        and box[1] < other[3] + gap and other[1] < box[3] + gap):
                    other[0] = min(other[0], box[0])
                    other[1] = min(other[1], box[1])
                    other[2] = max(other[2], box[2])
                    other[3] = max(other[3], box[3])
                    other[4] += box[4]
                    changed = True
                    break
            else:
                result.append(box)
        merged = result
    return merged


def cmd_diff(args: argparse.Namespace) -> dict[str, Any]:
    if not 1 <= args.threshold <= 255:
        raise ToolError("--threshold must be between 1 and 255")
    if not 0 <= args.merge <= MAX_MERGE:
        raise ToolError(f"--merge must be between 0 and {MAX_MERGE}")
    if args.min_area < 1:
        raise ToolError("--min-area must be at least 1")
    a = _open(args.a)
    b = _open(args.b)
    if a.size != b.size:
        raise ToolError(
            f"size mismatch: {args.a} is {a.size[0]}x{a.size[1]}, {args.b} is {b.size[0]}x{b.size[1]}. "
            "diff compares pixel-aligned images; crop or resize both to one frame first and report that step."
        )
    mask_out = _output_path(args.mask, [args.a, args.b]) if args.mask else None
    overlay_out = _output_path(args.overlay, [args.a, args.b]) if args.overlay else None

    delta = max_channel_delta(a, b)
    threshold = args.threshold
    mask = delta.point(lambda value: 255 if value >= threshold else 0)
    changed = mask.histogram()[255]
    labelled, ignored = label_regions(mask, args.merge, args.min_area)
    regions = labelled or []
    for number, region in enumerate(regions, start=1):
        region["id"] = number
        region["peak_delta"] = delta.crop(tuple(region["box"])).getextrema()[1]

    width, height = a.size
    payload: dict[str, Any] = {
        "command": "diff",
        "a": args.a,
        "b": args.b,
        "size": [width, height],
        "threshold": threshold,
        "merge": args.merge,
        "min_area": args.min_area,
        "max_delta": delta.getextrema()[1],
        "changed_pixels": changed,
        "changed_fraction": round(changed / (width * height), 6),
        "changed_bbox": list(mask.getbbox() or []) or None,
        "region_count": len(regions) if labelled is not None else None,
        "regions": [
            {"id": r["id"], "box": r["box"], "pixels": r["pixels"], "peak_delta": r["peak_delta"]}
            for r in regions
        ],
        "ignored_small_regions": ignored,
        "scope": DIFF_SCOPE,
    }
    if labelled is None:
        payload["regions_note"] = (
            "Changed area is too large to split into regions; the images are probably misaligned "
            "or show different scenes. Align them or compare crops."
        )
    if mask_out:
        _save(mask, mask_out)
        payload["mask"] = str(mask_out)
    if overlay_out:
        overlay = _flatten(b)
        draw = ImageDraw.Draw(overlay)
        font = _font(14)
        for region in regions:
            x0, y0, x1, y1 = region["box"]
            draw.rectangle((x0 - 3, y0 - 3, x1 + 2, y1 + 2), outline=(230, 0, 0), width=2)
            draw.text((x0 - 3, max(0, y0 - 19)), str(region["id"]), font=font, fill=(230, 0, 0))
        _save(overlay, overlay_out)
        payload["overlay"] = str(overlay_out)
        payload["overlay_note"] = "Overlay is image B with numbered region boxes; read content from A and B."
    return payload


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="image_tools.py",
        description="Deterministic image measurements. Prints JSON; writes files only where -o/--mask/--overlay say.",
        epilog=UPSCALE_NOTE,
    )
    commands = parser.add_subparsers(dest="command", required=True)

    info = commands.add_parser("info", help="size, mode, format, hash, and EXIF orientation")
    info.add_argument("image")
    info.set_defaults(handler=cmd_info)

    crop = commands.add_parser(
        "crop",
        help="crop at native resolution, optionally upscaled",
        description="Crop a box from IMAGE. " + UPSCALE_NOTE,
    )
    crop.add_argument("image")
    crop.add_argument(
        "--box", required=True,
        help="x0,y0,x1,y1 in pixels (half-open), or fractions of width/height when all four contain '.' and are <= 1",
    )
    crop.add_argument("--scale", type=float, default=1.0, help="LANCZOS upscale factor, 1-16 (adds no source detail)")
    crop.add_argument("-o", "--output", required=True, help="output image path (.png recommended)")
    crop.set_defaults(handler=cmd_crop)

    grid = commands.add_parser(
        "grid",
        help="overlay labelled cells (rows A, B, ...; columns 1, 2, ...)",
        description="Draw a labelled grid for counting and naming locations. " + GRID_NOTE,
    )
    grid.add_argument("image")
    grid.add_argument("--rows", type=int, required=True)
    grid.add_argument("--cols", type=int, required=True)
    grid.add_argument("-o", "--output", required=True, help="output image path (.png recommended)")
    grid.set_defaults(handler=cmd_grid)

    diff = commands.add_parser(
        "diff",
        help="find changed regions between two same-size images",
        description="Compare two pixel-aligned images. " + DIFF_SCOPE,
    )
    diff.add_argument("a", help="first image (before)")
    diff.add_argument("b", help="second image (after)")
    diff.add_argument("--threshold", type=int, default=24, help="changed when the largest channel difference is >= this (1-255)")
    diff.add_argument(
        "--merge", type=int, default=2,
        help="join changed pixels up to this many px apart (0 = plain 8-neighbour); overlapping region boxes always merge",
    )
    diff.add_argument("--min-area", type=int, default=4, help="drop regions with fewer changed pixels than this")
    diff.add_argument("--mask", help="write the changed-pixel mask (white = changed) to this path")
    diff.add_argument("--overlay", help="write image B with numbered region boxes to this path")
    diff.set_defaults(handler=cmd_diff)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        _emit(args.handler(args))
    except ToolError as exc:
        sys.stderr.write(f"error: {exc}\n")
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
